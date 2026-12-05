import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { Signin } from './signin';

describe('Signin', () => {
  let fixture: ComponentFixture<Signin>;
  let element: HTMLElement;
  let authMock: { register: ReturnType<typeof vi.fn> };

  /* Escribe en un input y lo marca como tocado, igual que un usuario real */
  function type(selector: string, value: string): void {
    const input = element.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }

  async function render(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function submitButton(): HTMLButtonElement {
    return element.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  }

  function errorIn(fieldClass: string): string | null {
    return element.querySelector(`.${fieldClass} .error`)?.textContent?.trim() ?? null;
  }

  async function fillValidForm(): Promise<void> {
    type('#name', 'nuevo_jugador');
    type('#email', 'nuevo@example.com');
    type('#password', 'password123');
    type('#confirm', 'password123');
    element.querySelector<HTMLInputElement>('input[name="accept"]')!.click();
    await render();
  }

  beforeEach(async () => {
    authMock = { register: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [Signin],
      providers: [provideRouter([]), { provide: AuthService, useValue: authMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(Signin);
    element = fixture.nativeElement;
    await render();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  describe('errores por campo', () => {
    it('no muestra errores antes de que el usuario toque los campos', () => {
      expect(element.querySelectorAll('.error').length).toBe(0);
    });

    it('marca todos los campos como requeridos al enviar el formulario vacío', async () => {
      element.querySelector('form')!.dispatchEvent(new Event('submit'));
      await render();

      expect(errorIn('form-name-field')).toBe('Este campo es requerido');
      expect(errorIn('form-email-field')).toBe('Este campo es requerido');
      expect(errorIn('form-password-field')).toBe('Este campo es requerido');
      expect(errorIn('form-password-confirm-field')).toBe('Este campo es requerido');
      expect(errorIn('terms-and-conditions')).toBe(
        'Es necesario aceptar los términos y condiciones',
      );
      expect(authMock.register).not.toHaveBeenCalled();
    });

    it('valida la longitud y los caracteres del nombre de usuario', async () => {
      type('#name', 'a');
      await render();
      expect(errorIn('form-name-field')).toBe(
        'El nombre debe tener una longitud mínimo de 2 caracteres',
      );

      type('#name', 'nombre con espacios');
      await render();
      expect(errorIn('form-name-field')).toBe(
        'Solo se permiten letras, números, guiones (-) y guiones bajos (_), sin espacios',
      );

      type('#name', 'a'.repeat(21));
      await render();
      expect(errorIn('form-name-field')).toBe(
        'El nombre debe tener una longitud máxima de 20 caracteres',
      );
    });

    it('muestra error si el correo no es válido', async () => {
      type('#email', 'no-es-un-correo');
      await render();
      expect(errorIn('form-email-field')).toBe('Correo inválido');
    });

    it('muestra error si la contraseña tiene menos de 8 caracteres', async () => {
      type('#password', '1234567');
      await render();
      expect(errorIn('form-password-field')).toBe(
        'La contraseña debe tener al menos 8 caracteres',
      );
    });

    it('muestra error si las contraseñas no coinciden', async () => {
      type('#password', 'password123');
      type('#confirm', 'password456');
      await render();
      expect(errorIn('form-password-confirm-field')).toBe('Las contraseñas no coinciden');
    });
  });

  describe('botón de registro', () => {
    it('está deshabilitado mientras el formulario es inválido', async () => {
      expect(submitButton().disabled).toBe(true);

      /* Todo válido excepto aceptar los términos */
      type('#name', 'nuevo_jugador');
      type('#email', 'nuevo@example.com');
      type('#password', 'password123');
      type('#confirm', 'password123');
      await render();
      expect(submitButton().disabled).toBe(true);
    });

    it('se habilita cuando el formulario es válido', async () => {
      await fillValidForm();
      expect(submitButton().disabled).toBe(false);
      expect(submitButton().textContent?.trim()).toBe('Registrarse');
    });

    it('queda deshabilitado y muestra "Registrando..." mientras register está pendiente', async () => {
      /* Un Subject que nunca emite deja la petición pendiente indefinidamente */
      authMock.register.mockReturnValue(new Subject<never>());

      await fillValidForm();
      submitButton().click();
      await render();

      expect(authMock.register).toHaveBeenCalledWith({
        username: 'nuevo_jugador',
        email: 'nuevo@example.com',
        password: 'password123',
      });
      expect(submitButton().disabled).toBe(true);
      expect(submitButton().textContent?.trim()).toBe('Registrando...');
    });
  });
});
