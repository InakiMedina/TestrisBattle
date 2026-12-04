import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { RankingPage, RankingPlayer, RankingService } from './ranking.service';
import { environment } from '../../environments/environment';

describe('RankingService', () => {
  let service: RankingService;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RankingService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('requests a ranking page using its record offset and limit', () => {
    const response: RankingPage = {
      players: [],
      topPlayers: [],
      playersAroundCurrent: [],
      currentPosition: 0,
      total: 0,
      offset: 20,
      limit: 10,
    };

    service.getRanking(20, 10).subscribe((page) => {
      expect(page).toEqual(response);
    });

    const request = httpTestingController.expectOne(
      (req) => req.url === `${environment.apiUrl}/users/ranking`
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('offset')).toBe('20');
    expect(request.request.params.get('limit')).toBe('10');
    request.flush(response);
  });

  it('searches ranking users with the supplied query', () => {
    const response: RankingPlayer[] = [
      {
        id: 'santiago',
        username: 'Santiago',
        elo: 2500,
        league: 'Diamond',
        bestScore: 0,
      },
    ];

    service.getUserMatch('san').subscribe((users) => {
      expect(users).toEqual(response);
    });

    const request = httpTestingController.expectOne(
      (req) => req.url === `${environment.apiUrl}/users/ranking/search`
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('q')).toBe('san');
    request.flush(response);
  });
});
