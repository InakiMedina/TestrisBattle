
import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { DecimalPipe } from '@angular/common';

import { AuthService } from '../../../../core/auth/auth.service';
import {
  RankingService,
  RankingPlayer
} from '../../../../services/ranking.service';

interface RankedPlayer extends RankingPlayer {
  ranking: string;
  posicion: number;
  esJugadorActual: boolean;
}

@Component({
  selector: 'app-ranking',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './ranking.html',
  styleUrl: './ranking.scss'
})
export class Ranking implements OnInit {
  
  private readonly rankingService = inject(RankingService);
  private readonly auth = inject(AuthService);

  // para detectar cambios
  private readonly cdr = inject(ChangeDetectorRef);

  // Jugadores obtenidos del backend
  jugadores: RankedPlayer[] = [];

  // Top 5 mundial
  topMundial: RankedPlayer[] = [];

  // Posición del jugador actual
  posicionJugador: RankedPlayer[] = [];

  // Estado de carga y errores
  cargando = true;
  error = '';

  // Paginación
  readonly jugadoresPorPagina = 10;
  paginaActual = 1;

  ngOnInit(): void {
    this.cargarRanking();
  }

  cargarRanking(): void {
    const usuarioActual = this.auth.currentUser();
    
    this.rankingService.getRanking().subscribe({
      next: (datos: RankingPlayer[]) => {

        // Ordenar por Elo, mejor puntuación e ID
        this.jugadores = [...datos]
          .sort((a, b) =>
            b.elo - a.elo ||
            b.bestScore - a.bestScore ||
            a.id.localeCompare(b.id)
          )
          .map((jugador, index) => ({
            ...jugador,
            ranking: jugador.league,
            posicion: index + 1,
            esJugadorActual: jugador.id === usuarioActual?.id
          }));

          
          this.actualizarTopMundial();
          this.posicionJugador = this.obtenerPosicionJugador();
      

        this.cargando = false;
        this.error = '';

        // Notificar a Angular que debe actualizar la vista
        this.cdr.markForCheck();
      },

      error: (error) => {
        console.error('Error al obtener el ranking:', error);
        this.error = 'No se pudo cargar el ranking.';
        this.cargando = false;

        // Notificar a Angular que debe actualizar la vista
        this.cdr.markForCheck();
      }
    });
  }

  // TOP 5 MUNDIAL
  actualizarTopMundial(): void {
    const ordenVisual = [4, 2, 1, 3, 5];

    this.topMundial = this.jugadores
      .filter(jugador => jugador.posicion <= 5)
      .sort((a, b) =>
        ordenVisual.indexOf(a.posicion) -
        ordenVisual.indexOf(b.posicion)
      );
  }

  // POSICIÓN GLOBAL DEL JUGADOR
  obtenerPosicionJugador(): RankedPlayer[] {
    const indiceJugador = this.jugadores.findIndex(
      jugador => jugador.esJugadorActual
    );

    if (indiceJugador === -1) {
      return [];
    }

    const inicio = Math.max(0, indiceJugador - 2);
    const fin = Math.min(
      this.jugadores.length,
      indiceJugador + 3
    );

    return this.jugadores.slice(inicio, fin);
  }

  // LEADERBOARD
  get totalPaginas(): number {
    return Math.ceil(
      this.jugadores.length / this.jugadoresPorPagina
    );
  }

  get paginas(): number[] {
    return Array.from(
      { length: this.totalPaginas },
      (_, index) => index + 1
    );
  }

  get leaderboard(): RankedPlayer[] {
    const inicio =
      (this.paginaActual - 1) * this.jugadoresPorPagina;

    const fin = inicio + this.jugadoresPorPagina;

    return this.jugadores.slice(inicio, fin);
  }

  cambiarPagina(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas) {
      return;
    }

    this.paginaActual = pagina;
  }

  // IMAGEN DE LA COPA
  obtenerCopa(): string {
    return '/elements/copa.png';
  }

  get posicionActual(): number {
  return this.jugadores.find(
    jugador => jugador.esJugadorActual
  )?.posicion ?? 0;
}
}
