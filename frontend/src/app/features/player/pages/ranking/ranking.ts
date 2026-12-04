
import { Component, OnDestroy, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { DecimalPipe } from '@angular/common';

import { AuthService } from '../../../../core/auth/auth.service';
import {
  RankingService,
  RankingPlayer
} from '../../../../services/ranking.service';

interface RankedPlayer extends RankingPlayer {
  seed: number;
  ranking: string;
  esJugadorActual: boolean;
}

@Component({
  selector: 'app-ranking',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './ranking.html',
  styleUrl: './ranking.scss'
})
export class Ranking implements OnInit, OnDestroy {
  
  private readonly rankingService = inject(RankingService);
  private readonly auth = inject(AuthService);

  // para detectar cambios
  private readonly cdr = inject(ChangeDetectorRef);

  // Jugadores obtenidos del backend
  jugadores: RankedPlayer[] = [];
  resultadosBusqueda: RankedPlayer[] | null = null;

  // Top 5 mundial
  topMundial: RankedPlayer[] = [];

  // Posición del jugador actual
  posicionJugador: RankedPlayer[] = [];

  // Estado de carga y errores
  cargando = true;
  error = '';
  totalJugadores = 0;
  posicionActual = 0;

  // Paginación
  readonly jugadoresPorPagina = 10;
  paginaActual = 1;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchRequestId = 0;

  ngOnInit(): void {
    this.cargarRanking();
  }

  ngOnDestroy(): void {
    this.searchRequestId++;
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
    }
  }

  onSearchChange(textInput: string): void {
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
    }

    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      this.onSearchTimeout(textInput);
    }, 500);
  }

  private onSearchTimeout(textInput: string): void {
    if (textInput.trim() === '') {
      this.searchRequestId++;
      this.resultadosBusqueda = null;
      this.error = '';
      this.cdr.markForCheck();
      return;
    }

    this.fetchUserMatchs(textInput);
  }

  fetchUserMatchs(textInput: string): void {
    const requestId = ++this.searchRequestId;
    this.error = '';
    this.resultadosBusqueda = [];
    this.rankingService.getUserMatch(textInput).subscribe({
      next: (users) => {
        if (requestId !== this.searchRequestId) return;
        this.resultadosBusqueda = this.mapRankingPlayers(
          users,
          0,
          this.auth.currentUser()?.id
        );
        this.cdr.markForCheck();
      },
      error: (error) => {
        if (requestId !== this.searchRequestId) return;
        console.error('Error al buscar jugadores:', error);
        this.error = 'No se pudieron buscar jugadores.';
        this.cdr.markForCheck();
      }
    });
  }

  cargarRanking(): void {
    const usuarioActual = this.auth.currentUser();
    const offset = (this.paginaActual - 1) * this.jugadoresPorPagina;

    this.cargando = true;
    this.error = '';
    this.rankingService.getRanking(offset, this.jugadoresPorPagina).subscribe({
      next: (datos) => {
        const currentUserId = usuarioActual?.id;
        this.jugadores = this.mapRankingPlayers(
          datos.players,
          datos.offset,
          currentUserId
        );
        const ordenVisual = [4, 2, 1, 3, 5];
        this.topMundial = this.mapRankingPlayers(datos.topPlayers, 0, currentUserId)
          .sort((a, b) =>
            ordenVisual.indexOf(a.seed) - ordenVisual.indexOf(b.seed)
          );
        const neighborhoodOffset = Math.max(0, datos.currentPosition - 3);
        this.posicionJugador = this.mapRankingPlayers(
          datos.playersAroundCurrent,
          neighborhoodOffset,
          currentUserId
        );
        this.posicionActual = datos.currentPosition;
        this.totalJugadores = datos.total;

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

  private mapRankingPlayers(
    players: RankingPlayer[],
    offset: number,
    currentUserId?: string
  ): RankedPlayer[] {
    return players.map((player, index) => ({
      ...player,
      seed: offset + index + 1,
      ranking: player.league,
      esJugadorActual: player.id === currentUserId
    }));
  }

  // LEADERBOARD
  get totalPaginas(): number {
    return Math.ceil(this.totalJugadores / this.jugadoresPorPagina);
  }

  get paginas(): number[] {
    return Array.from(
      { length: this.totalPaginas },
      (_, index) => index + 1
    );
  }

  get leaderboard(): RankedPlayer[] {
    return this.resultadosBusqueda ?? this.jugadores;
  }

  cambiarPagina(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas) {
      return;
    }

    this.paginaActual = pagina;
    this.cargarRanking();
  }

  // IMAGEN DE LA COPA
  obtenerCopa(): string {
    return '/elements/copa.png';
  }
}
