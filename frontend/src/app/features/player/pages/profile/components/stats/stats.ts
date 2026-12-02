import { Component, OnInit, inject } from '@angular/core';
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

  partidas: Match[] = [];

  ngOnInit(): void {
    this.profileData.getMatches().subscribe({
      next: (matches) => {
        this.partidas = matches.map((partida) => ({
          nombreEnemigo: partida.opponentUsername,
          resultado:
            partida.result === 'victoria' ? 'Victoria' : 'Derrota',
          score: partida.score,
          fecha: new Date(partida.startedAt).toLocaleDateString(),
          duracion: partida.durationText,
        }));
      },
      error: (error) => {
        console.error('Error al obtener el historial de partidas:', error);
        this.partidas = [];
      },
    });
  }
}