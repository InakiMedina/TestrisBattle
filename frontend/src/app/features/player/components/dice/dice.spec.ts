import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ALL_POWERS } from '../../data/player-powers';
import { Dice } from './dice';

describe('Dice', () => {
  let fixture: ComponentFixture<Dice>;
  const root = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Dice] }).compileComponents();
    fixture = TestBed.createComponent(Dice);
    fixture.componentRef.setInput('powers', ALL_POWERS);
  });

  afterEach(() => fixture.destroy());

  it('muestra el resultado del servidor y el poder de esa cara', () => {
    fixture.componentRef.setInput('roll', { face: 6, powerId: 'chaos' });
    fixture.detectChanges();

    expect(root().querySelectorAll('.pip.active')).toHaveLength(6);
    expect(root().querySelector('.random-power img')?.getAttribute('alt')).toBe('Chaos');
  });

  it('no muestra el poder mientras gira', () => {
    fixture.componentRef.setInput('roll', { face: 2, powerId: 'shuffle' });
    fixture.componentRef.setInput('rolling', true);
    fixture.detectChanges();

    expect(root().querySelector('.random-power img')).toBeNull();
    expect(root().querySelector('.dice-button')?.textContent).toContain('Lanzando');
  });

  it('solo pide el lanzamiento si se puede lanzar', () => {
    const requested = vi.fn();
    fixture.componentRef.instance.rollRequested.subscribe(requested);
    fixture.detectChanges();

    fixture.componentRef.instance.requestRoll();
    expect(requested).not.toHaveBeenCalled();

    fixture.componentRef.setInput('canRoll', true);
    fixture.componentRef.instance.requestRoll();
    expect(requested).toHaveBeenCalledTimes(1);
  });

  it('el dado del rival muestra su resultado y su poder, sin botón', () => {
    fixture.componentRef.setInput('opponent', true);
    fixture.componentRef.setInput('roll', { face: 3, powerId: 'block' });
    fixture.detectChanges();

    expect(root().querySelectorAll('.pip.active')).toHaveLength(3);
    expect(root().querySelector('.dice-face')?.getAttribute('aria-label')).toBe(
      'Resultado del dado del rival: 3',
    );
    expect(root().querySelector('.random-power img')?.getAttribute('src')).toBe('/power/block.png');
    expect(root().querySelector('button')).toBeNull();
  });

  it('keeps the power placeholder empty before either player uses a power', () => {
    fixture.detectChanges();
    expect(root().querySelector('.random-power')).not.toBeNull();
    expect(root().querySelector('.unknown-power')).toBeNull();
    expect(root().querySelector('.unknown-die')?.textContent?.trim()).toBe('?');

    fixture.componentRef.setInput('opponent', true);
    fixture.detectChanges();
    expect(root().querySelector('.random-power')).not.toBeNull();
    expect(root().querySelector('.unknown-power')).toBeNull();
    expect(root().querySelector('.unknown-die')?.textContent?.trim()).toBe('?');
  });

  it('resets the dice and power display when the match ends', () => {
    fixture.componentRef.setInput('roll', { face: 4, powerId: 'chaos' });
    fixture.componentRef.setInput('gameOver', true);
    fixture.detectChanges();

    expect(root().querySelector('.unknown-die')?.textContent?.trim()).toBe('?');
    expect(root().querySelectorAll('.pip.active')).toHaveLength(0);
    expect(root().querySelector('.random-power')).not.toBeNull();
    expect(root().querySelector('.unknown-power')).toBeNull();
    expect(root().querySelector('.random-power img')).toBeNull();
    expect(root().querySelector('.dice-button')).toBeNull();
  });
});
