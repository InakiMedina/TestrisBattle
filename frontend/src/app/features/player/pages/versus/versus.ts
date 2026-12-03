import { Component, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { OFFLINE_MESSAGE } from '../../../../core/realtime/realtime.service';
import { PhaserGame } from '../../../../phaser-game.component';
import { ALL_POWERS } from '../../data/player-powers';
import { GameOver } from '../../components/game-over/game-over';
import { GameData } from '../../components/game-data/game-data';
import { NextPieces } from '../../components/next-pieces/next-pieces';
import { VersusStore } from './versus.store';

@Component({
  selector: 'app-versus',
  standalone: true,
  imports: [PhaserGame, GameOver, GameData, NextPieces],
  // El store vive y muere con la vista: sus listeners se limpian al salir.
  providers: [VersusStore],
  templateUrl: './versus.html',
  styleUrl: './versus.scss',
})
export class Versus {
  protected readonly store = inject(VersusStore);
  protected readonly offlineMessage = OFFLINE_MESSAGE;
  protected readonly powers = ALL_POWERS;

  /** Tablero propio (el del rival es otro PhaserGame en modo espectador). */
  private readonly myGame = viewChild<PhaserGame>('myGame');

  constructor() {
    // Los poderes que lanza el rival se aplican al tablero propio.
    this.store.incomingPower$
      .pipe(takeUntilDestroyed())
      .subscribe((power) => this.myGame()?.applyPower(power));
  }
}
