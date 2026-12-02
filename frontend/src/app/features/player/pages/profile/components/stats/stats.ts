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

  ngOnInit(): void {
    this.profileData.loadAll().subscribe({
      next: (matches) => {
        this.partidas = matches.map((partida) => ({
          nombreEnemigo: partida.opponentUsername,
          resultado:
            partida.result === 'victoria' ? 'Victoria' : 'Derrota',
          score: partida.score,
          fecha: new Date(partida.startedAt).toLocaleDateString(),
          duracion: partida.durationText,
        }));

        // notificar a angular que debe actualizar
        this.cdr.markForCheck();
      },
      error: (error) => {
        console.error('No se pudieron cargar las partidas', error);
      },
    });

    // notificar a angular que debe actualizar
        this.cdr.markForCheck();
  }
}