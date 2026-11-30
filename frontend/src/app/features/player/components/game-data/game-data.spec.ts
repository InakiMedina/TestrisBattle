import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GameData } from './game-data';
import { EMPTY_GAME_DATA_STATS } from './game-data.model';

describe('GameData', () => {
  let fixture: ComponentFixture<GameData>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GameData],
    }).compileComponents();

    fixture = TestBed.createComponent(GameData);
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('uses zeroed defaults with the default elo and power threshold', () => {
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h3')?.textContent?.trim()).toBe('—');
    expect(root.querySelector('.score-value')?.textContent?.trim()).toBe('0');
    expect(root.textContent).toContain('1000');
  });

  it('shows the provided username, elo, and high score', () => {
    fixture.componentRef.setInput('stats', {
      ...EMPTY_GAME_DATA_STATS,
      username: 'Player One',
      elo: 1250,
      highScore: 4000,
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h3')?.textContent?.trim()).toBe('Player One');
    expect(root.textContent).toContain('1250');
    expect(root.textContent).toContain('4000');
  });

  it('disables the roll button until 1500 unspent points are available', () => {
    fixture.componentRef.setInput('stats', { ...EMPTY_GAME_DATA_STATS, score: 1499 });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector<HTMLButtonElement>('.dice-button');
    expect(button?.disabled).toBe(true);
    expect(root.querySelector('.next-power-value')?.textContent?.trim()).toBe('1');

    fixture.componentRef.setInput('stats', { ...EMPTY_GAME_DATA_STATS, score: 1500 });
    fixture.detectChanges();
    expect(button?.disabled).toBe(false);
  });

  it('resets power points on roll without changing the game score', () => {
    fixture.componentRef.setInput('stats', { ...EMPTY_GAME_DATA_STATS, score: 1750 });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector<HTMLButtonElement>('.dice-button');
    expect(root.querySelector('.unknown-power')?.textContent?.trim()).toBe('?');
    button?.click();
    fixture.detectChanges();

    expect(root.querySelector('.next-power-value')?.textContent?.trim()).toBe('1500');
    expect(root.querySelector('.score-value')?.textContent?.trim()).toBe('1750');
    expect(button?.disabled).toBe(true);
    expect(root.querySelector('.unknown-power')?.textContent?.trim()).toBe('?');
  });

  it('actualiza las líneas cuando cambian las estadísticas', () => {
    fixture.componentRef.setInput('stats', { ...EMPTY_GAME_DATA_STATS, lines: 0 });
    fixture.detectChanges();
    fixture.componentRef.setInput('stats', { ...EMPTY_GAME_DATA_STATS, score: 140, lines: 1 });
    fixture.detectChanges();

    const lines = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.score-stat')]
      .find((stat) => stat.textContent?.includes('Lines'));
    expect(lines?.querySelector('strong')?.textContent?.trim()).toBe('1');
  });
});
