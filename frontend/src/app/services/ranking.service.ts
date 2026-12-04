import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface RankingPlayer {
  id: string;
  username: string;
  elo: number;
  league: string;
  bestScore: number;
}

export interface RankingPage {
  players: RankingPlayer[];
  topPlayers: RankingPlayer[];
  playersAroundCurrent: RankingPlayer[];
  currentPosition: number;
  total: number;
  offset: number;
  limit: number;
}

@Injectable({
  providedIn: 'root'
})
export class RankingService {
  private readonly http = inject(HttpClient);

  getRanking(offset: number, limit: number): Observable<RankingPage> {
    return this.http.get<RankingPage>(
      `${environment.apiUrl}/users/ranking`,
      { params: { offset, limit } }
    );
  }

  getUserMatch(query: string): Observable<RankingPlayer[]> {
    return this.http.get<RankingPlayer[]>(
      `${environment.apiUrl}/users/ranking/search`,
      { params: { q: query } }
    );
  }
}