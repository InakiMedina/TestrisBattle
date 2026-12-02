
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay, switchMap } from 'rxjs';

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

  private matchesRequest?: Observable<ProfileMatch[]>;

  loadAll(): Observable<ProfileMatch[]> {
    if (!this.matchesRequest) {
      this.matchesRequest = this.auth.refreshCurrentUser().pipe(
        switchMap(() => this.fetchMatches()),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }

    return this.matchesRequest;
  }

  getMatches(): Observable<ProfileMatch[]> {
    return this.matchesRequest ?? this.fetchMatches();
  }

  clearCache(): void {
    this.matchesRequest = undefined;
  }

  private fetchMatches(): Observable<ProfileMatch[]> {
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