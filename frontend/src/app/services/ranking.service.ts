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

@Injectable({
  providedIn: 'root'
})
export class RankingService {
  private readonly http = inject(HttpClient);

  getRanking(): Observable<RankingPlayer[]> {
    return this.http.get<RankingPlayer[]>(
      `${environment.apiUrl}/users/ranking`
    );
  }
}