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
