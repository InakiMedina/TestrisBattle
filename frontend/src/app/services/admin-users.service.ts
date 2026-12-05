import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { IAuthUser } from '../core/auth/auth.models';

/** Página de usuarios que responde GET /users (solo admin). */
export interface AdminUsersPage {
  users: IAuthUser[];
  total: number;
  page: number;
  limit: number;
}

/** Campos que un admin puede cambiar de un usuario (PATCH /users/:id). */
export interface AdminUserUpdate {
  username?: string;
  email?: string;
}

// Gestión de usuarios para el perfil de admin: listar, editar y eliminar.
@Injectable({ providedIn: 'root' })
export class AdminUsersService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/users`;

  getUsers(page: number, limit: number): Observable<AdminUsersPage> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<AdminUsersPage>(this.baseUrl, { params });
  }

  // El backend responde 409 si el nombre o el correo ya existen.
  updateUser(id: string, changes: AdminUserUpdate): Observable<IAuthUser> {
    return this.http.patch<IAuthUser>(`${this.baseUrl}/${id}`, changes);
  }

  // El backend no permite que un admin se elimine a sí mismo.
  deleteUser(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
