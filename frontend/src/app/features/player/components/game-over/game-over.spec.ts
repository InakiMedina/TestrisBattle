import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GameOver, type VersusGameOverResult } from './game-over';

describe('GameOver', () => {
  let fixture: ComponentFixture<GameOver>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GameOver],
    }).compileComponents();

    fixture = TestBed.createComponent(GameOver);
  });

  afterEach(() => fixture.destroy());

  it('practice shows its score without opponent or elo and emits close', () => {
    const closed = vi.fn();
    fixture.componentRef.setInput('score', 4321);
    fixture.componentInstance.closed.subscribe(closed);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Game Over');
    expect(root.textContent).toContain('Score: 4321');
    expect(root.querySelector('.result-elo')).toBeNull();
    expect(root.textContent).not.toContain('Opponent');

    root.querySelector<HTMLButtonElement>('.action-button')!.click();
    expect(closed).toHaveBeenCalledOnce();
  });

  it('versus shows the match result, elo, and opponent score', () => {
    const result: VersusGameOverResult = {
      reason: 'topped-out',
      outcome: 'won',
      youElo: { before: 1000, change: 12, after: 1012 },
      opponentElo: { before: 1000, change: -12, after: 988 },
    };
    fixture.componentRef.setInput('mode', 'versus');
    fixture.componentRef.setInput('score', 900);
    fixture.componentRef.setInput('playerName', 'You');
    fixture.componentRef.setInput('opponentName', 'Rival');
    fixture.componentRef.setInput('opponentScore', 700);
    fixture.componentRef.setInput('result', result);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('¡Ganaste!');
    expect(root.textContent).toContain('You 1012');
    expect(root.textContent).toContain('Rival 988');
    expect(root.textContent).toContain('Tú 900 — 700 Rival');
  });
});
