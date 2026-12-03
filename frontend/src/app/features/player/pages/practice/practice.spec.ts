import { Component, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { PlayerStats } from '@shared/types/realtime.types';
import type { PowerResolution } from '../../../../../game/constants';
import { of } from 'rxjs';
import type { PieceType } from '../../../../../game/logic/piece-data';
import { AuthService } from '../../../../core/auth/auth.service';
import { UserProfileService } from '../../../../services/user-profile.service';
import { createAuthServiceMock, createTestUser } from '../../../../../testing/auth-service.mock';
import type { Practice as PracticeComponent } from './practice';

@Component({ selector: 'phaser-game', standalone: true, template: '' })
class PhaserGameStub {
  readonly statsChange = output<PlayerStats>();
  readonly nextChange = output<PieceType[]>();
  readonly gameOver = output<PlayerStats>();
  readonly powerResolved = output<PowerResolution>();
}

function stubCanvasContext(): void {
  const context = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, prop) =>
      prop in target
        ? target[prop]
        : prop === 'getImageData'
          ? () => ({ data: new Uint8ClampedArray(4) })
          : () => undefined,
    set: (target, prop, value) => {
      target[prop] = value;
      return true;
    },
  });
  HTMLCanvasElement.prototype.getContext = (() => context) as unknown as HTMLCanvasElement['getContext'];
}

describe('Practice', () => {
  let component: PracticeComponent;
  let fixture: ComponentFixture<PracticeComponent>;
  const auth = createAuthServiceMock(createTestUser());
  const userProfile = {
    getPracticeHighScore: vi.fn(() => of(4321)),
    updatePracticeHighScore: vi.fn((score: number) => of(Math.max(4321, score))),
  };

  beforeEach(async () => {
    userProfile.getPracticeHighScore.mockClear();
    userProfile.updatePracticeHighScore.mockClear();
    stubCanvasContext();
    const { Practice } = await import('./practice');
    const { PhaserGame } = await import('../../../../phaser-game.component');

    await TestBed.configureTestingModule({
      imports: [Practice],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: UserProfileService, useValue: userProfile },
      ],
    })
      .overrideComponent(Practice, { remove: { imports: [PhaserGame] }, add: { imports: [PhaserGameStub] } })
      .compileComponents();

    fixture = TestBed.createComponent(Practice);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads the saved practice high score for the game data panel', () => {
    expect(userProfile.getPracticeHighScore).toHaveBeenCalledOnce();
    expect(component.stats().highScore).toBe(4321);
  });

  it('submits each completed game and keeps the best score in game data', () => {
    component.completeGame({ score: 5000, level: 2, lines: 12 });
    expect(userProfile.updatePracticeHighScore).toHaveBeenCalledWith(5000);
    expect(component.stats().highScore).toBe(5000);

    component.completeGame({ score: 3000, level: 1, lines: 6 });
    expect(userProfile.updatePracticeHighScore).toHaveBeenCalledWith(3000);
    expect(component.stats().highScore).toBe(5000);
  });

  it('updates the high score and clears the active power when the game ends', () => {
    component.activePowerId.set('push');

    component.reportGameOver({ score: 5000, level: 2, lines: 12 });

    expect(userProfile.updatePracticeHighScore).toHaveBeenCalledWith(5000);
    expect(component.stats().highScore).toBe(5000);
    expect(component.activePowerId()).toBeNull();
    expect(component.gameOverVisible()).toBe(true);
  });
});
