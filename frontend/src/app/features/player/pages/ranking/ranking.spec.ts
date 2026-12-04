import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { of } from 'rxjs';

import { Ranking } from './ranking';
import { AuthService } from '../../../../core/auth/auth.service';
import {
  RankingPage,
  RankingPlayer,
  RankingService,
} from '../../../../services/ranking.service';

describe('Ranking', () => {
  let component: Ranking;
  let fixture: ComponentFixture<Ranking>;
  let getRanking: ReturnType<typeof vi.fn>;
  let getUserMatch: ReturnType<typeof vi.fn>;

  const emptyPage: RankingPage = {
    players: [],
    topPlayers: [],
    playersAroundCurrent: [],
    currentPosition: 0,
    total: 30,
    offset: 0,
    limit: 10,
  };
  const searchResults: RankingPlayer[] = [
    {
      id: 'santiago',
      username: 'Santiago',
      elo: 2500,
      league: 'Diamond',
      bestScore: 0,
    },
    {
      id: 'pau',
      username: 'Pau',
      elo: 2350,
      league: 'Gold',
      bestScore: 0,
    },
  ];

  beforeEach(async () => {
    getRanking = vi.fn((offset: number, limit: number) =>
      of({ ...emptyPage, offset, limit })
    );
    getUserMatch = vi.fn(() => of(searchResults));
    await TestBed.configureTestingModule({
      imports: [Ranking],
      providers: [
        { provide: RankingService, useValue: { getRanking, getUserMatch } },
        { provide: AuthService, useValue: { currentUser: () => null } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Ranking);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('requests the selected page using a zero-based record offset', () => {
    component.cambiarPagina(3);

    expect(getRanking).toHaveBeenLastCalledWith(20, 10);
  });

  it('resets the 500ms search timer and fetches only the latest input', () => {
    vi.useFakeTimers();
    const fetchUserMatchs = vi.spyOn(component, 'fetchUserMatchs');

    component.onSearchChange('pla');
    vi.advanceTimersByTime(300);
    component.onSearchChange('player');

    vi.advanceTimersByTime(499);
    expect(fetchUserMatchs).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(fetchUserMatchs).toHaveBeenCalledOnce();
    expect(fetchUserMatchs).toHaveBeenCalledWith('player');
  });

  it('assigns sequential seeds to API results in backend order', () => {
    vi.useFakeTimers();

    component.onSearchChange('not-a-match');
    vi.advanceTimersByTime(500);

    expect(getUserMatch).toHaveBeenCalledWith('not-a-match');
    expect(component.leaderboard.map(({ username, seed }) => ({
      username,
      seed,
    }))).toEqual([
      { username: 'Santiago', seed: 1 },
      { username: 'Pau', seed: 2 },
    ]);
  });
});
