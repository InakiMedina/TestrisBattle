import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../../../environments/environment';
import { ForgotPassword } from './forgot-password';

describe('ForgotPassword', () => {
  let fixture: ComponentFixture<ForgotPassword>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForgotPassword],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(ForgotPassword);
    http = TestBed.inject(HttpTestingController);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  function type(selector: string, value: string): void {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit(): void {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('primero pide el correo', () => {
    expect(el.querySelector('#email')).toBeTruthy();
    expect(el.querySelector('#code')).toBeNull();
    expect(el.querySelector('button')!.textContent).toContain('Enviar código de recuperación');
  });

  it('muestra el campo del código después de enviar el correo', async () => {
    type('#email', 'j@t.test');
    submit();
    http
      .expectOne(`${environment.apiUrl}/auth/forgot-password`)
      .flush({ message: 'Te enviamos un código a tu correo', demoCode: '12345x' });
    await fixture.whenStable();

    expect(el.querySelector('#code')).toBeTruthy();
  });

  it('muestra el error si el correo no existe', async () => {
    type('#email', 'nadie@t.test');
    submit();
    http
      .expectOne(`${environment.apiUrl}/auth/forgot-password`)
      .flush({ message: 'Ese correo no está registrado' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();

    expect(el.querySelector('#code')).toBeNull();
    expect(el.textContent).toContain('Ese correo no está registrado');
  });

  it('va a práctica cuando el código es correcto', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    type('#email', 'j@t.test');
    submit();
    http
      .expectOne(`${environment.apiUrl}/auth/forgot-password`)
      .flush({ message: 'ok', demoCode: '12345x' });
    await fixture.whenStable();

    type('#code', '12345x');
    submit();
    const req = http.expectOne(`${environment.apiUrl}/auth/forgot-password/verify`);
    expect(req.request.body).toEqual({ email: 'j@t.test', code: '12345x' });
    req.flush({
      token: 'session-token',
      user: { id: '1', username: 'j', email: 'j@t.test', role: 'usuario' },
    });

    expect(navigate).toHaveBeenCalledWith('/practice');
  });
});
