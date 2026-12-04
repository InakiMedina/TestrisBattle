import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MatchHistoryRow, ResultType } from './match-history-row';

describe('MatchHistoryRow', () => {
  let component: MatchHistoryRow;
  let fixture: ComponentFixture<MatchHistoryRow>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MatchHistoryRow],
    }).compileComponents();

    fixture = TestBed.createComponent(MatchHistoryRow);
    component = fixture.componentInstance;
    // Todos los inputs son requeridos: hay que asignarlos antes del primer render.
    fixture.componentRef.setInput('opponent', 'rival');
    fixture.componentRef.setInput('result', ResultType.WON);
    fixture.componentRef.setInput('duration', '02:15');
    fixture.componentRef.setInput('dateTime', '04/12/2026 18:00');
    fixture.componentRef.setInput('score', 4321);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
