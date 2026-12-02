import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { createTestUser } from '../../../testing/auth-service.mock';
import { AuthService } from './auth.service';

describe('AuthService.refreshCurrentUser', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('actualiza el usuario en sesión con el elo y la liga nuevos', () => {
    service.login({ email: 'j@t.test', password: 'x' }).subscribe();
    http
      .expectOne(`${environment.apiUrl}/auth/login`)
      .flush({ token: 'token', user: createTestUser({ elo: 1000, league: 'Ocean' }) });

    service.refreshCurrentUser().subscribe();
    http
      .expectOne(`${environment.apiUrl}/auth/me`)
      .flush({ user: createTestUser({ elo: 1016, league: 'Ocean' }) });

    expect(service.currentUser()?.elo).toBe(1016);
  });

  it('no pide nada si no hay sesión', () => {
    let completed = false;
    service.refreshCurrentUser().subscribe({ complete: () => (completed = true) });

    http.expectNone(`${environment.apiUrl}/auth/me`);
    expect(completed).toBe(true);
  });
});

describe('AuthService: recuperación de contraseña', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('pide el código con el correo', () => {
    let demoCode = '';
    service.requestPasswordReset('j@t.test').subscribe((res) => (demoCode = res.demoCode));
    const req = http.expectOne(`${environment.apiUrl}/auth/forgot-password`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'j@t.test' });
    req.flush({ message: 'ok', demoCode: '12345x' });

    expect(demoCode).toBe('12345x');
  });

  it('devuelve el permiso al verificar el código', () => {
    let resetToken = '';
    service.verifyPasswordResetCode('j@t.test', '12345x').subscribe((t) => (resetToken = t));
    const req = http.expectOne(`${environment.apiUrl}/auth/forgot-password/verify`);
    expect(req.request.body).toEqual({ email: 'j@t.test', code: '12345x' });
    req.flush({ resetToken: 'reset-token' });

    expect(resetToken).toBe('reset-token');
  });

  it('inicia sesión al cambiar la contraseña', () => {
    service.resetPassword('reset-token', 'nueva-clave').subscribe();
    const req = http.expectOne(`${environment.apiUrl}/auth/reset-password`);
    expect(req.request.body).toEqual({ resetToken: 'reset-token', password: 'nueva-clave' });
    req.flush({ token: 'session-token', user: createTestUser() });

    expect(service.isAuthenticated()).toBe(true);
    expect(service.token()).toBe('session-token');
    expect(localStorage.getItem('tetris_token')).toBe('session-token');
  });
});
