import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { UpperCasePipe } from '@angular/common';

import { Match } from '../../../../../../shared/interfaces/match-interface';
import { ProfileDataService } from '../../../../../../services/profile-data.service';


@Component({
  selector: 'app-stats',
  standalone: true,
  imports: [UpperCasePipe],
  templateUrl: './stats.html',
  styleUrl: './stats.scss',
})
export class Stats implements OnInit {
  private readonly profileData = inject(ProfileDataService);
  private readonly cdr = inject(ChangeDetectorRef);

  partidas: Match[] = [];

  // Paginación
  readonly partidasPorPagina = 6;
  readonly maxPartidas = 30;
  paginaActual = 1;

  private cargarPartidas(): void {
    this.profileData.loadAll().subscribe({
      next: (matches) => {
        this.partidas = [...matches]
          .sort(
            (a, b) =>
              new Date(b.startedAt).getTime() -
              new Date(a.startedAt).getTime()
          )
          .slice(0, this.maxPartidas)
          .map((partida) => ({
            nombreEnemigo: partida.opponentUsername,
            resultado:
              partida.result === 'victoria' ? 'Victoria' : 'Derrota',
            score: partida.score,
            fecha: new Date(partida.startedAt).toLocaleDateString(),
            duracion: partida.durationText,
          }));

        this.paginaActual = 1;
        this.cdr.markForCheck();
      },
      error: (error) => {
        console.error('No se pudieron cargar las partidas', error);
        this.cdr.markForCheck();
      },
    });
  }

  ngOnInit(): void {
    this.cargarPartidas();

    this.profileData.matchesUpdated$.subscribe(() => {
      this.cargarPartidas();
    });
  }



  get partidasPaginadas(): Match[] {
    const inicio = (this.paginaActual - 1) * this.partidasPorPagina;

    return this.partidas.slice(inicio, inicio + this.partidasPorPagina);
  }

  get totalPaginas(): number {
    return Math.ceil(this.partidas.length / this.partidasPorPagina);
  }

  get paginas(): number[] {
    return Array.from(
      { length: this.totalPaginas },
      (_, index) => index + 1
    );
  }

  cambiarPagina(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas) {
      return;
    }

    this.paginaActual = pagina;
  }
}