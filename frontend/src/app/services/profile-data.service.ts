import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay, throwError } from 'rxjs';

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
  private matchesUserId?: string;

  loadAll(): Observable<ProfileMatch[]> {
    const user = this.auth.currentUser();

    if (!user) {
      return throwError(
        () => new Error('No hay una sesión iniciada'),
      );
    }

    // Reutiliza la carga solo si corresponde al usuario actual.
    if (
      !this.matchesRequest ||
      this.matchesUserId !== user.id
    ) {
      this.matchesUserId = user.id;

      this.matchesRequest = this.fetchMatches(user.id).pipe(
        shareReplay({
          bufferSize: 1,
          refCount: false,
        }),
      );
    }

    return this.matchesRequest;
  }

  getMatches(): Observable<ProfileMatch[]> {
    return this.matchesRequest ?? this.loadAll();
  }

  clearCache(): void {
    this.matchesRequest = undefined;
    this.matchesUserId = undefined;
  }

  private fetchMatches(
    userId: string,
  ): Observable<ProfileMatch[]> {
    return this.http
      .get<MatchHistoryResponse>(
        `${environment.apiUrl}/users/${userId}/matches`,
      )
      .pipe(
        map((response) => response.matches),
      );
  }
}