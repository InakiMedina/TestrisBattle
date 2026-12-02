import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth/auth.service';

export interface ProfileMatch {
  id: string;
  opponentId: string;
  opponentUsername: string;
  result: 'victoria' | 'derrota';
  reason: string;
  score: number;
  lines: number;
  level: number;
  elo: {
    before: number;
    change: number;
    after: number;
  };
  duration: number;
  durationText: string;
  startedAt: string;
}

interface MatchHistoryResponse {
  matches: ProfileMatch[];
  max: number;
}

@Injectable({
  providedIn: 'root',
})
export class ProfileDataService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  getMatches(): Observable<ProfileMatch[]> {
    const user = this.auth.currentUser();

    if (!user) {
      throw new Error('No hay una sesión iniciada');
    }

    return this.http
      .get<MatchHistoryResponse>(
        `${environment.apiUrl}/users/${user.id}/matches`,
      )
      .pipe(map((response) => response.matches));
  }
}