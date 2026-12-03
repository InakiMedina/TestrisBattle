import { Component, OnDestroy, OnInit, Renderer2, computed, inject, signal } from '@angular/core';
import { DOCUMENT, DecimalPipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { AuthService } from '../../../../core/auth/auth.service';
import type { IAuthUser } from '../../../../core/auth/auth.models';
import { getErrorMessage } from '../../../../core/http/http-error.util';
import { NotificationService } from '../../../../core/notifications/notification.service';
import { AdminUsersService, AdminUserUpdate } from '../../../../services/admin-users.service';
import { getUsernameErrorMessage, usernameValidators } from '../../../../shared/validators/username';

@Component({
  selector: 'app-users-list',
  imports: [DecimalPipe, ReactiveFormsModule],
  templateUrl: './users-list.html',
  styleUrl: './users-list.scss',
})
export class UsersList implements OnInit, OnDestroy {
  private readonly usersService = inject(AdminUsersService);
  private readonly renderer = inject(Renderer2);
  private readonly document = inject(DOCUMENT);
  private readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationService);

  readonly pageSize = 10;

  readonly users = signal<IAuthUser[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly loading = signal(true);
  readonly loadError = signal('');

  // Fila en edición y fila esperando confirmación de borrado.
  readonly editingId = signal<string | null>(null);
  readonly confirmDeleteId = signal<string | null>(null);
  // Fila con una petición en curso (guardar o eliminar).
  readonly busyId = signal<string | null>(null);
  readonly formError = signal('');

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  readonly currentUserId = computed(() => this.auth.currentUser()?.id ?? null);

  readonly editForm = new FormGroup({
    username: new FormControl('', { nonNullable: true, validators: usernameValidators }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
  });

  ngOnInit(): void {
    // El fondo se pinta en <body> para que cubra toda la pantalla, también detrás del navbar
    // (el navbar y esta vista son hermanos dentro de .app-shell).
    this.renderer.setStyle(this.document.body, 'background-color', 'var(--app-deep-background)');
    this.loadUsers();
  }

  ngOnDestroy(): void {
    this.renderer.removeStyle(this.document.body, 'background-color');
  }

  loadUsers(page = this.page()): void {
    this.loading.set(true);
    this.loadError.set('');

    this.usersService.getUsers(page, this.pageSize).subscribe({
      next: (result) => {
        // Si se borró el último usuario de la última página, se retrocede una página.
        if (result.users.length === 0 && result.total > 0 && page > 1) {
          this.loadUsers(page - 1);
          return;
        }
        this.users.set(result.users);
        this.total.set(result.total);
        this.page.set(result.page);
        this.loading.set(false);
      },
      error: (error) => {
        this.loadError.set(getErrorMessage(error, 'No se pudo cargar la lista de usuarios.'));
        this.loading.set(false);
      },
    });
  }

  changePage(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.page()) return;
    this.cancelEdit();
    this.confirmDeleteId.set(null);
    this.loadUsers(page);
  }

  // Edición de usuarios
  startEdit(user: IAuthUser): void {
    this.confirmDeleteId.set(null);
    this.formError.set('');
    this.editForm.reset({ username: user.username, email: user.email });
    this.editingId.set(user.id);
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.formError.set('');
  }

  saveEdit(user: IAuthUser): void {
    if (this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }

    const { username, email } = this.editForm.getRawValue();
    const changes: AdminUserUpdate = {};
    if (username.trim() !== user.username) changes.username = username.trim();
    if (email.trim().toLowerCase() !== user.email) changes.email = email.trim();

    if (Object.keys(changes).length === 0) {
      this.cancelEdit();
      return;
    }

    this.busyId.set(user.id);
    this.formError.set('');

    this.usersService.updateUser(user.id, changes).subscribe({
      next: (updated) => {
        this.users.update((list) => list.map((u) => (u.id === updated.id ? updated : u)));
        // Si el admin se editó a sí mismo, se actualiza la sesión.
        if (updated.id === this.currentUserId()) this.auth.updateCurrentUser(updated);
        this.busyId.set(null);
        this.editingId.set(null);
        this.notifications.info(`Usuario ${updated.username} actualizado.`);
      },
      error: (error) => {
        this.busyId.set(null);
        this.formError.set(getErrorMessage(error, 'No se pudo actualizar el usuario.'));
      },
    });
  }

  usernameError(): string | null {
    const control = this.editForm.controls.username;
    return control.touched ? getUsernameErrorMessage(control.errors) : null;
  }

  emailError(): string | null {
    const control = this.editForm.controls.email;
    if (!control.touched || !control.errors) return null;
    return control.errors['required'] ? 'Este campo es requerido' : 'Correo electrónico inválido';
  }

  // Eliminar usuarios 
  askDelete(user: IAuthUser): void {
    this.cancelEdit();
    this.confirmDeleteId.set(user.id);
  }

  cancelDelete(): void {
    this.confirmDeleteId.set(null);
  }

  confirmDelete(user: IAuthUser): void {
    this.busyId.set(user.id);

    this.usersService.deleteUser(user.id).subscribe({
      next: () => {
        this.busyId.set(null);
        this.confirmDeleteId.set(null);
        this.notifications.info(`Usuario ${user.username} eliminado.`);
        this.loadUsers();
      },
      error: (error) => {
        this.busyId.set(null);
        this.confirmDeleteId.set(null);
        this.notifications.error(getErrorMessage(error, 'No se pudo eliminar el usuario.'));
      },
    });
  }
}
