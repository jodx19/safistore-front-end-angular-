import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { AdminClient, UserDto, getUserRoles } from '../../api-client/api-client';
import { AdminLayoutComponent } from '../admin-layout/admin-layout';

@Component({
  selector: 'app-manage-admins',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminLayoutComponent],
  templateUrl: './manage-admins.html',
  styleUrls: ['./manage-admins.css'],
})
export class ManageAdminsComponent implements OnInit, OnDestroy {
  admins: UserDto[] = [];
  newAdmin = { email: '', firstName: '', lastName: '', password: '' };
  showForm = false;
  loading = false;
  saving = false;
  removingId: number | null = null;
  error = '';
  success = '';

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private router: Router,
    private adminClient: AdminClient,
    private notificationService: NotificationService
  ) {}

  ngOnInit(): void {
    if (!this.authService.isAdmin()) {
      this.router.navigate(['/products']);
      return;
    }
    this.loadAdmins();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private extractError(err: any, fallback: string): string {
    const body = err?.error;
    if (body?.error?.errors && typeof body.error.errors === 'object') {
      const first = Object.values(body.error.errors)[0];
      if (Array.isArray(first) && first.length) return String(first[0]);
    }
    return body?.error?.message || body?.message || body?.detail || fallback;
  }

  loadAdmins(): void {
    this.loading = true;
    this.error = '';
    this.adminClient
      .getUsers(1, 100)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          const users: UserDto[] = res?.data?.users ?? [];
          this.admins = users
            .map(u => ({ ...u, roles: getUserRoles(u) }))
            .filter(u => (u.roles ?? []).some(r => r.toLowerCase() === 'admin'));
          this.loading = false;
        },
        error: err => {
          this.loading = false;
          this.error = this.extractError(err, 'Failed to load administrators.');
        },
      });
  }

  toggleForm(): void {
    this.showForm = !this.showForm;
    this.error = '';
    this.success = '';
  }

  addNewAdmin(): void {
    if (this.saving) return;
    const a = this.newAdmin;
    if (!a.email.trim() || !a.password || !a.firstName.trim() || !a.lastName.trim()) {
      this.error = 'Email, first name, last name and password are all required.';
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email.trim())) {
      this.error = 'Please enter a valid email address.';
      return;
    }
    if (a.password.length < 8) {
      this.error = 'Password must be at least 8 characters long.';
      return;
    }

    this.saving = true;
    this.error = '';
    this.success = '';
    this.adminClient
      .createAdmin({
        email: a.email.trim(),
        password: a.password,
        firstName: a.firstName.trim(),
        lastName: a.lastName.trim(),
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.saving = false;
          this.success = 'Administrator account created.';
          this.notificationService.showSuccess('Administrator account created.');
          this.showForm = false;
          this.newAdmin = { email: '', firstName: '', lastName: '', password: '' };
          this.loadAdmins();
        },
        error: err => {
          this.saving = false;
          this.error = this.extractError(err, 'Failed to create administrator.');
        },
      });
  }

  isSelf(admin: UserDto): boolean {
    return (admin.email || '').toLowerCase() === (this.authService.currentUser?.email ?? '').toLowerCase();
  }

  removeAdmin(admin: UserDto): void {
    if (this.removingId !== null || this.isSelf(admin)) return;
    if (!window.confirm(`Remove administrator "${admin.email}"? They will lose admin access immediately.`)) return;

    this.removingId = admin.id;
    this.error = '';
    this.adminClient
      .deleteUser(admin.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.removingId = null;
          this.admins = this.admins.filter(a => a.id !== admin.id);
          this.success = 'Administrator removed.';
          this.notificationService.showSuccess('Administrator removed.');
        },
        error: err => {
          this.removingId = null;
          this.error = this.extractError(err, 'Failed to remove administrator.');
        },
      });
  }
}
