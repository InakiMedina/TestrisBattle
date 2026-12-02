import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { getFormErrorMessage } from '../../../../core/http/http-error.util';
import { NotificationService } from '../../../../core/notifications/notification.service';

// Igual que en el backend: entre 8 y 72 caracteres.
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 72;

// Valida a nivel de grupo que ambas contraseñas coincidan.
function passwordsMatchValidator(group: AbstractControl): ValidationErrors | null {
  const newPassword = group.get('newPassword')?.value;
  const confirmPassword = group.get('confirmPassword')?.value;
  return newPassword === confirmPassword ? null : { passwordsMismatch: true };
}

type Step = 'email' | 'code' | 'change-password';

@Component({
  selector: 'app-forgot-password',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.scss',
})
export class ForgotPassword {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  protected readonly emailForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
  });

  protected readonly codeForm = this.fb.group({
    code: ['', Validators.required],
  });

  protected readonly passwordForm = this.fb.group(
    {
      newPassword: [
        '',
        [
          Validators.required,
          Validators.minLength(MIN_PASSWORD_LENGTH),
          Validators.maxLength(MAX_PASSWORD_LENGTH),
        ],
      ],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatchValidator },
  );

  protected readonly step = signal<Step>('email');
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly infoMessage = signal<string | null>(null);

  protected showEmailError(): boolean {
    const control = this.emailForm.controls.email;
    return control.invalid && (control.touched || control.dirty);
  }

  protected showCodeError(): boolean {
    const control = this.codeForm.controls.code;
    return control.invalid && (control.touched || control.dirty);
  }

  protected showNewPasswordError(): boolean {
    const control = this.passwordForm.controls.newPassword;
    return control.invalid && (control.touched || control.dirty);
  }

  // Solo se avisa cuando el usuario ya escribió en el campo de confirmación.
  protected showMismatchError(): boolean {
    const confirm = this.passwordForm.controls.confirmPassword;
    return this.passwordForm.hasError('passwordsMismatch') && (confirm.touched || confirm.dirty);
  }

  protected newPasswordErrorMessage(): string {
    const control = this.passwordForm.controls.newPassword;
    if (control.hasError('required')) return 'Este campo es requerido';
    if (control.hasError('maxlength')) return `La contraseña debe tener máximo ${MAX_PASSWORD_LENGTH} caracteres`;
    return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`;
  }

  // Paso 1: revisa que el correo exista y "envía" el código (simulado).
  protected sendCode(): void {
    if (this.loading()) return;
    if (this.emailForm.invalid) {
      this.emailForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    this.auth.requestPasswordReset(this.email()).subscribe({
      next: ({ message }) => {
        this.loading.set(false);
        this.infoMessage.set(`${message}: ${this.email()}`);
        this.step.set('code');
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(getFormErrorMessage(error));
      },
    });
  }

  // Paso 2: si el código es correcto se solicita cambiar la contraseña.
  protected verifyCode(): void {
    if (this.loading()) return;
    if (this.codeForm.invalid) {
      this.codeForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    const code = this.codeForm.controls.code.value.trim();
    this.auth.verifyPasswordResetCode(this.email(), code).subscribe({
      next: () => {
        // Sin esto "loading" se queda en true y changePassword() sale de inmediato.
        this.loading.set(false);
        this.infoMessage.set('Código correcto. Escribe tu nueva contraseña.');
        this.step.set('change-password');
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(getFormErrorMessage(error));
      },
    });
  }

  // Paso 3: guarda la nueva contraseña, inicia sesión y lleva a práctica.
  protected changePassword(): void {
    if (this.loading()) return;
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    // La contraseña no se recorta: los espacios son caracteres válidos.
    const { newPassword } = this.passwordForm.getRawValue();
    const code = this.codeForm.controls.code.value.trim();

    this.auth.changePassword(this.email(), code, newPassword).subscribe({
      next: () => {
        this.notifications.info('Contraseña actualizada.');
        void this.router.navigateByUrl('/practice');
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(getFormErrorMessage(error));
      },
    });
  }

  // Permite corregir el correo y volver a empezar.
  protected changeEmail(): void {
    this.step.set('email');
    this.codeForm.reset();
    this.passwordForm.reset();
    this.errorMessage.set(null);
    this.infoMessage.set(null);
  }

  private email(): string {
    return this.emailForm.controls.email.value.trim();
  }
}
