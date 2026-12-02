import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { getFormErrorMessage } from '../../../../core/http/http-error.util';

type Step = 'email' | 'code';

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

  protected readonly emailForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
  });

  protected readonly codeForm = this.fb.group({
    code: ['', Validators.required],
  });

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

  // Paso 2: si el código es correcto se inicia sesión y se va a práctica.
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
    this.errorMessage.set(null);
    this.infoMessage.set(null);
  }

  private email(): string {
    return this.emailForm.controls.email.value.trim();
  }
}
