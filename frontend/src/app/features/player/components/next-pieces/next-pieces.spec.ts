import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NextPieces } from './next-pieces';

describe('NextPieces', () => {
  let fixture: ComponentFixture<NextPieces>;
  const root = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [NextPieces] }).compileComponents();
    fixture = TestBed.createComponent(NextPieces);
  });

  it('muestra las 5 próximas piezas del jugador', () => {
    fixture.componentRef.setInput('pieces', ['I', 'O', 'T', 'S', 'Z', 'J']);
    fixture.componentRef.setInput('showPieces', true);
    fixture.detectChanges();

    expect(root().querySelector('h3')?.textContent).toContain('Next');
    expect(root().querySelectorAll('.piece')).toHaveLength(5);
  });

  it('muestra las próximas piezas del rival durante la partida', () => {
    fixture.componentRef.setInput('opponent', true);
    fixture.componentRef.setInput('opponentName', 'Rival_1');
    fixture.componentRef.setInput('pieces', ['S', 'Z']);
    fixture.componentRef.setInput('showPieces', true);
    fixture.detectChanges();

    expect(root().querySelector('h3')?.textContent).toContain('Rival');
    expect(root().querySelectorAll('.piece')).toHaveLength(2);
  });

  it('muestra el nombre del rival si todavía no hay piezas', () => {
    fixture.componentRef.setInput('opponent', true);
    fixture.componentRef.setInput('opponentName', 'Rival_1');
    fixture.detectChanges();

    expect(root().querySelector('.piece')).toBeNull();
    expect(root().textContent).toContain('Rival_1');
  });
});
