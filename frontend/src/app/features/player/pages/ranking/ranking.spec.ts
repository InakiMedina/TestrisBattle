
import { TestBed } from '@angular/core/testing';
import {
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  provideHttpClientTesting,
  HttpTestingController,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { Ranking } from './ranking';
import { AuthService } from '../../../../core/auth/auth.service';
import { authInterceptor } from '../../../../core/auth/auth.interceptor';
import { errorInterceptor } from '../../../../core/auth/error.interceptor';
import {
  RankingPlayer,
  RankingPage,
} from '../../../../services/ranking.service';

declare const process: {
  env: Record<string, string | undefined>;
};

const crearJugador = (
  id: string,
  username: string,
  elo: number,
  league = 'Gold',
): RankingPlayer => ({
  id,
  username,
  elo,
  league,
  bestScore: 1000,
});

const jugadoresIniciales = [
  crearJugador('1', 'JugadorUno', 1500, 'Gold'),
  crearJugador('2', 'JugadorDos', 1300, 'Silver'),
  crearJugador('3', 'JugadorTres', 1100, 'Bronze'),
];

const crearPagina = (
  players: RankingPlayer[],
  total = players.length,
  offset = 0,
): RankingPage => ({
  players,
  topPlayers: players.slice(0, 5),
  playersAroundCurrent: players.slice(0, 5),
  currentPosition: players.length > 0 ? 1 : 0,
  total,
  offset,
  limit: 10,
});

const esperarBusqueda = () =>
  new Promise((resolve) => setTimeout(resolve, 550));

/* =====================================================
   RAN-01: INTEGRACIÓN CON BACKEND REAL
===================================================== */

describe('Ranking - Leaderboard (Backend real)', () => {
  afterEach(() => {
    localStorage.removeItem('tetris_token');
  });

  it('RAN-01: carga y muestra los jugadores obtenidos del backend', async () => {
    const email = process.env['E2E_RANKING_EMAIL'];
    const password = process.env['E2E_RANKING_PASSWORD'];

    if (!email || !password) {
      throw new Error('Faltan las credenciales E2E en el archivo .env');
    }

    // Login real desde Node, sin restricciones CORS.
    const loginResponse = await fetch(
      'http://localhost:8000/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      },
    );

    expect(loginResponse.ok).toBe(true);

    const loginData = await loginResponse.json() as {
      token: string;
    };

    expect(loginData.token).toBeTruthy();

    // Obtener ranking real del backend.
    const rankingResponse = await fetch(
      'http://localhost:8000/api/users/ranking?offset=0&limit=10',
      {
        headers: {
          Authorization: `Bearer ${loginData.token}`,
        },
      },
    );

    expect(rankingResponse.ok).toBe(true);

    const datos = await rankingResponse.json() as RankingPage;

    expect(datos.players.length).toBeGreaterThan(0);

    // Crear componente con HTTP controlado.
    await TestBed.configureTestingModule({
      imports: [Ranking],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            currentUser: () => ({ id: '1' }),
          },
        },
      ],
    }).compileComponents();

    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Ranking);

    fixture.detectChanges();

    const request = http.expectOne(
      (req) =>
        req.url.endsWith('/users/ranking') &&
        req.params.get('offset') === '0',
    );

    request.flush(datos);

    fixture.detectChanges();

    const component = fixture.componentInstance;

    expect(component.cargando).toBe(false);
    expect(component.error).toBe('');
    expect(component.jugadores.length).toBe(datos.players.length);

    const rows = fixture.nativeElement.querySelectorAll(
      '.leaderboard-table tbody tr',
    );

    expect(rows.length).toBe(datos.players.length);

    component.jugadores.forEach((jugador, index) => {
      const cells = rows[index].querySelectorAll('td');

      expect(cells[0].textContent.trim()).toBe(String(jugador.seed));
      expect(cells[1].textContent.trim()).toBe(jugador.username);
      expect(cells[2].textContent.trim()).toBe(jugador.ranking);
      expect(cells[3].textContent.trim().replace(/,/g, '')).toBe(
        String(jugador.elo),
      );
    });

    http.verify();
    fixture.destroy();
  }, 30000);

});

/* =====================================================
   PRUEBAS DEL COMPONENTE
   RAN-02 A RAN-12
===================================================== */

describe('Ranking - Leaderboard (Pruebas de componente)', () => {
  let http: HttpTestingController;

  async function crearComponente() {
    await TestBed.configureTestingModule({
      imports: [Ranking],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            currentUser: () => ({ id: '1' }),
          },
        },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);

    const fixture = TestBed.createComponent(Ranking);
    fixture.detectChanges();

    return {
      fixture,
      component: fixture.componentInstance,
    };
  }

  function obtenerPeticionRanking(offset = 0) {
    return http.expectOne(
      (req) =>
        req.url.endsWith('/users/ranking') &&
        req.params.get('offset') === String(offset) &&
        req.params.get('limit') === '10',
    );
  }

  function obtenerPeticionBusqueda(query: string) {
    return http.expectOne(
      (req) =>
        req.url.endsWith('/users/ranking/search') &&
        req.params.get('q') === query,
    );
  }

  /* RAN-02 */

  it('RAN-02: muestra posición, usuario, liga y Elo correctamente', async () => {
    const { fixture, component } = await crearComponente();

    obtenerPeticionRanking().flush(
      crearPagina([jugadoresIniciales[0]]),
    );

    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector(
      '.leaderboard-table tbody tr',
    );
    const cells = row.querySelectorAll('td');

    expect(cells[0].textContent.trim()).toBe('1');
    expect(cells[1].textContent.trim()).toBe('JugadorUno');
    expect(cells[2].textContent.trim()).toBe('Gold');
    expect(cells[3].textContent.trim().replace(/,/g, '')).toBe('1500');

    expect(component.cargando).toBe(false);
  });

  /* RAN-03 */

  it('RAN-03: muestra mensaje cuando no existen jugadores', async () => {
    const { fixture, component } = await crearComponente();

    obtenerPeticionRanking().flush(crearPagina([], 0));

    fixture.detectChanges();

    const emptyCell = fixture.nativeElement.querySelector(
      '.leaderboard-table tbody td[colspan="4"]',
    );

    expect(component.jugadores.length).toBe(0);
    expect(emptyCell).toBeTruthy();
    expect(emptyCell.textContent).toContain(
      'No hay jugadores registrados.',
    );
  });

  /* RAN-04 */

  it('RAN-04: muestra error cuando falla la carga del backend', async () => {
    const { fixture, component } = await crearComponente();

    obtenerPeticionRanking().flush(
      { message: 'Error del servidor' },
      { status: 500, statusText: 'Internal Server Error' },
    );

    fixture.detectChanges();

    expect(component.cargando).toBe(false);
    expect(component.error).toBe('No se pudo cargar el ranking.');
  });

  /* RAN-05 */

  it('RAN-05: deshabilita el botón anterior en la primera página', async () => {
    const { fixture } = await crearComponente();

    obtenerPeticionRanking().flush(
      crearPagina(jugadoresIniciales, 15),
    );

    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll(
      '.pagination button',
    );

    expect(buttons[0].disabled).toBe(true);
  });

  /* RAN-06 */

  it('RAN-06: cambia de página y solicita los datos con offset correcto', async () => {
    const { fixture, component } = await crearComponente();

    obtenerPeticionRanking().flush(
      crearPagina(jugadoresIniciales, 15),
    );

    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll(
      '.pagination button',
    );

    // Botón de la página 2.
    buttons[2].click();

    fixture.detectChanges();

    expect(component.paginaActual).toBe(2);

    const request = obtenerPeticionRanking(10);

    expect(request.request.params.get('offset')).toBe('10');
    expect(request.request.params.get('limit')).toBe('10');

    request.flush(
      crearPagina(
        [crearJugador('4', 'JugadorCuatro', 1000)],
        15,
        10,
      ),
    );

    fixture.detectChanges();

    expect(component.jugadores[0].username).toBe('JugadorCuatro');
    expect(component.jugadores[0].seed).toBe(11);
  });

  /* RAN-07 */

  it('RAN-07: deshabilita el botón siguiente en la última página', async () => {
    const { fixture } = await crearComponente();

    obtenerPeticionRanking().flush(
      crearPagina(jugadoresIniciales, 3),
    );

    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll(
      '.pagination button',
    );

    const nextButton = buttons[buttons.length - 1];

    expect(nextButton.disabled).toBe(true);
  });

  /* RAN-08 */

  it('RAN-08: encuentra y muestra un jugador mediante búsqueda', async () => {
    const { fixture, component } = await crearComponente();

    obtenerPeticionRanking().flush(
      crearPagina(jugadoresIniciales),
    );

    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector(
      'input[placeholder="Buscar jugador..."]',
    );

    input.value = 'JugadorUno';
    input.dispatchEvent(new Event('input'));

    await esperarBusqueda();

    obtenerPeticionBusqueda('JugadorUno').flush([
      jugadoresIniciales[0],
    ]);

    fixture.detectChanges();

    expect(component.resultadosBusqueda).not.toBeNull();
    expect(component.leaderboard.length).toBe(1);
    expect(component.leaderboard[0].username).toBe('JugadorUno');
  });

  /* RAN-09 */

  it('RAN-09: muestra mensaje cuando la búsqueda no encuentra resultados', async () => {
    const { fixture, component } = await crearComponente();

    obtenerPeticionRanking().flush(
      crearPagina(jugadoresIniciales),
    );

    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector(
      'input[placeholder="Buscar jugador..."]',
    );

    input.value = 'JugadorInexistente';
    input.dispatchEvent(new Event('input'));

    await esperarBusqueda();

    obtenerPeticionBusqueda('JugadorInexistente').flush([]);

    fixture.detectChanges();

    const emptyCell = fixture.nativeElement.querySelector(
      '.leaderboard-table tbody td[colspan="4"]',
    );

    expect(component.leaderboard.length).toBe(0);
    expect(emptyCell).toBeTruthy();
    expect(emptyCell.textContent).toContain(
      'No hay jugadores registrados.',
    );
  });

  /* RAN-10 */

  it('RAN-10: restaura el leaderboard al limpiar la búsqueda', async () => {
    const { fixture, component } = await crearComponente();

    obtenerPeticionRanking().flush(
      crearPagina(jugadoresIniciales),
    );

    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector(
      'input[placeholder="Buscar jugador..."]',
    );

    input.value = 'JugadorUno';
    input.dispatchEvent(new Event('input'));

    await esperarBusqueda();

    obtenerPeticionBusqueda('JugadorUno').flush([
      jugadoresIniciales[0],
    ]);

    fixture.detectChanges();

    expect(component.leaderboard.length).toBe(1);

    input.value = '';
    input.dispatchEvent(new Event('input'));

    await esperarBusqueda();

    fixture.detectChanges();

    expect(component.resultadosBusqueda).toBeNull();
    expect(component.leaderboard.length).toBe(3);
    expect(component.leaderboard[0].username).toBe('JugadorUno');
    expect(component.leaderboard[1].username).toBe('JugadorDos');
    expect(component.leaderboard[2].username).toBe('JugadorTres');
  });

  /* RAN-11 */

  it('RAN-11: muestra error cuando falla la búsqueda de jugadores', async () => {
    const { fixture, component } = await crearComponente();

    obtenerPeticionRanking().flush(
      crearPagina(jugadoresIniciales),
    );

    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector(
      'input[placeholder="Buscar jugador..."]',
    );

    input.value = 'JugadorUno';
    input.dispatchEvent(new Event('input'));

    await esperarBusqueda();

    obtenerPeticionBusqueda('JugadorUno').flush(
      { message: 'Error en búsqueda' },
      { status: 500, statusText: 'Internal Server Error' },
    );

    fixture.detectChanges();

    expect(component.error).toBe(
      'No se pudieron buscar jugadores.',
    );
  });

  /* RAN-12 */

  it('RAN-12: conserva el orden y la correspondencia de los datos recibidos', async () => {
    const { fixture, component } = await crearComponente();

    obtenerPeticionRanking().flush(
      crearPagina(jugadoresIniciales),
    );

    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll(
      '.leaderboard-table tbody tr',
    );

    expect(component.jugadores.length).toBe(3);
    expect(rows.length).toBe(3);

    const nombresEsperados = [
      'JugadorUno',
      'JugadorDos',
      'JugadorTres',
    ];

    const elosEsperados = ['1500', '1300', '1100'];

    rows.forEach((row: HTMLTableRowElement, index: number) => {
      const cells = row.querySelectorAll('td');

      expect(cells[0].textContent.trim()).toBe(String(index + 1));
      expect(cells[1].textContent.trim()).toBe(
        nombresEsperados[index],
      );
      expect(cells[3].textContent.trim().replace(/,/g, '')).toBe(
        elosEsperados[index],
      );
    });
  });
});
