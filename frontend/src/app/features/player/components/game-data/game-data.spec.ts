import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ALL_POWERS } from '../../data/player-powers';
import { GameData } from './game-data';
import { EMPTY_GAME_DATA_STATS, POINTS_REQUIRED_FOR_POWER } from './game-data.model';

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
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('uses zeroed defaults with the default elo and power threshold', () => {
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h3')?.textContent?.trim()).toBe('—');
    expect(root.querySelector('.score-value')?.textContent?.trim()).toBe('0');
    expect(root.textContent).toContain('1000');
  });

  it('shows the provided username, level, elo, and high score', () => {
    fixture.componentRef.setInput('stats', {
      ...EMPTY_GAME_DATA_STATS,
      username: 'Player One',
      level: 3,
      elo: 1250,
      highScore: 4000,
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h3')?.textContent?.trim()).toBe('Player One');
    const level = [...root.querySelectorAll('.score-stat')]
      .find((stat) => stat.textContent?.includes('Level'));
    expect(level?.querySelector('strong')?.textContent?.trim()).toBe('3');
    expect(root.textContent).toContain('1250');
    expect(root.textContent).toContain('4000');
  });

  it('muestra los puntos que faltan para lanzar el dado', () => {
    fixture.componentRef.setInput('stats', { ...EMPTY_GAME_DATA_STATS, pointsToNextPower: 320 });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.next-power-value')?.textContent?.trim()).toBe('320');
  });

  it('el botón del dado se habilita solo cuando se puede lanzar y avisa al presionarlo', () => {
    const requested = vi.fn();
    fixture.componentRef.instance.rollRequested.subscribe(requested);
    fixture.componentRef.setInput('stats', { ...EMPTY_GAME_DATA_STATS, pointsToNextPower: 0 });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector<HTMLButtonElement>('.dice-button')!;
    expect(button.disabled).toBe(true);

    fixture.componentRef.setInput('canRoll', true);
    fixture.detectChanges();
    expect(button.disabled).toBe(false);

    button.click();
    expect(requested).toHaveBeenCalledTimes(1);
  });

  it('el dado del rival no se puede lanzar', () => {
    fixture.componentRef.setInput('mode', 'opponent');
    fixture.componentRef.setInput('canRoll', true);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.dice-button')).toBeNull();
  });

  it('practice auto-rolls a random power when its points reach zero without a button', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    fixture.componentRef.setInput('mode', 'practice');
    fixture.componentRef.setInput('powers', ALL_POWERS);
    fixture.componentRef.setInput('stats', { ...EMPTY_GAME_DATA_STATS, pointsToNextPower: 1 });
    const powerRolled = vi.fn();
    fixture.componentInstance.powerRolled.subscribe(powerRolled);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.dice-face')).not.toBeNull();
    expect(root.querySelector('.random-power')).not.toBeNull();
    expect(root.querySelector('.unknown-power')).toBeNull();
    expect(root.querySelector('.dice-button')).toBeNull();

    fixture.componentRef.setInput('stats', { ...EMPTY_GAME_DATA_STATS, pointsToNextPower: 0 });
    fixture.detectChanges();
    expect(root.querySelector('.dice-face.rolling')).not.toBeNull();
    expect(root.querySelector('.random-power img')).toBeNull();

    await vi.advanceTimersByTimeAsync(900);
    fixture.detectChanges();
    expect(root.querySelector('.dice-face.rolling')).toBeNull();
    expect(root.querySelector('.random-power img')?.getAttribute('src')).toBe(ALL_POWERS[0].image);
    expect(root.querySelector('.unknown-power')).toBeNull();
    expect(powerRolled).toHaveBeenCalledWith(ALL_POWERS[0].id);

    fixture.componentRef.setInput('stats', {
      ...EMPTY_GAME_DATA_STATS,
      pointsToNextPower: 0,
      score: 1600,
    });
    fixture.detectChanges();
    expect(root.querySelector('.random-power img')).not.toBeNull();
    expect(root.querySelector('.dice-face.rolling')).toBeNull();
  });

  it('cancels a Practice roll when the game ends during its animation', async () => {
    vi.useFakeTimers();
    fixture.componentRef.setInput('mode', 'practice');
    fixture.componentRef.setInput('powers', ALL_POWERS);
    fixture.componentRef.setInput('stats', { ...EMPTY_GAME_DATA_STATS, pointsToNextPower: 0 });
    const powerRolled = vi.fn();
    fixture.componentInstance.powerRolled.subscribe(powerRolled);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.dice-face.rolling')).not.toBeNull();

    fixture.componentRef.setInput('gameOver', true);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(900);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.dice-face.rolling')).toBeNull();
    expect(powerRolled).not.toHaveBeenCalled();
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

  it('actualiza el nivel cuando cambian las estadísticas', () => {
    fixture.componentRef.setInput('stats', { ...EMPTY_GAME_DATA_STATS, level: 1 });
    fixture.detectChanges();
    fixture.componentRef.setInput('stats', { ...EMPTY_GAME_DATA_STATS, level: 2 });
    fixture.detectChanges();

    const level = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.score-stat')]
      .find((stat) => stat.textContent?.includes('Level'));
    expect(level?.querySelector('strong')?.textContent?.trim()).toBe('2');
  });

  it('la constante de puntos para el dado es 1500', () => {
    expect(POINTS_REQUIRED_FOR_POWER).toBe(1500);
  });
});
