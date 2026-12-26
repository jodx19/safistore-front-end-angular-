import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { Subject, forkJoin, of, takeUntil, catchError, map } from 'rxjs';
import { AdminLayoutComponent } from '../admin-layout/admin-layout';
import { AdminClient, OrderClient, OrderDto, UserDto, getUserRoles } from '../../api-client/api-client';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';

interface CustomerRow {
  id: number;
  name: string;
  email: string;
  roles: string[];
  joinDate?: string;
  orders: number;
  totalSpent: number;
  avatar: string;
}

@Component({
  selector: 'app-manage-customers',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, AdminLayoutComponent],
  templateUrl: './manage-customers.html',
  styleUrls: ['./manage-customers.css'],
})
export class ManageCustomersComponent implements OnInit, OnDestroy {
  customers: CustomerRow[] = [];
  selectedCustomer: CustomerRow | null = null;
  searchQuery = '';
  loading = true;
  error = '';
  removingId: number | null = null;

  private destroy$ = new Subject<void>();

  constructor(
    private adminClient: AdminClient,
    private orderClient: OrderClient,
    private authService: AuthService,
    private notificationService: NotificationService
  ) {}

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  load(): void {
    this.loading = true;
    this.error = '';

    const users$ = this.adminClient.getUsers(1, 100);
    const orders$ = this.orderClient.getAllOrders(1, 100).pipe(
      map(res => res?.data?.orders ?? []),
      catchError(() => of<OrderDto[]>([]))
    );

    forkJoin({ users: users$, orders: orders$ })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ({ users, orders }) => {
          const list: UserDto[] = users?.data?.users ?? [];
          this.customers = list
            .map(u => ({ ...u, roles: getUserRoles(u) }))
            .filter(u => (u.roles ?? []).some(r => r.toLowerCase() === 'customer'))
            .map(u => this.toRow(u, orders ?? []));
          this.loading = false;
        },
        error: err => {
          this.loading = false;
          this.error =
            err?.error?.error?.message || err?.error?.message || 'Failed to load customers.';
        },
      });
  }

  private toRow(user: UserDto, orders: OrderDto[]): CustomerRow {
    const own = orders.filter(o => o.userId === user.id);
    const billable = own.filter(o => (o.status || '').toLowerCase() !== 'cancelled');
    const name = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email;
    return {
      id: user.id,
      name,
      email: user.email,
      roles: user.roles ?? [],
      joinDate: user.createdAt,
      orders: billable.length,
      totalSpent: billable.reduce((sum, o) => sum + Number(o.totalAmount ?? 0), 0),
      avatar: (user.firstName?.charAt(0) || user.email.charAt(0) || '?').toUpperCase(),
    };
  }

  get filteredCustomers(): CustomerRow[] {
    const q = this.searchQuery.trim().toLowerCase();
    if (!q) return this.customers;
    return this.customers.filter(
      c => c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q)
    );
  }

  get activeCount(): number {
    return this.customers.length;
  }

  get totalRevenue(): number {
    return this.customers.reduce((sum, c) => sum + c.totalSpent, 0);
  }

  get totalOrders(): number {
    return this.customers.reduce((sum, c) => sum + c.orders, 0);
  }

  openProfile(customer: CustomerRow): void {
    this.selectedCustomer = customer;
  }

  closeProfile(): void {
    this.selectedCustomer = null;
  }

  /** Account removal uses the admin delete-user endpoint. There is no separate ban/unban API. */
  removeCustomer(customer: CustomerRow): void {
    if (this.removingId !== null) return;
    if (customer.email.toLowerCase() === (this.authService.currentUser?.email ?? '').toLowerCase()) {
      this.notificationService.showWarning('You cannot remove your own account here.');
      return;
    }
    const ok = window.confirm(
      `Permanently remove ${customer.name} (${customer.email})? Their account will no longer be able to sign in.`
    );
    if (!ok) return;

    this.removingId = customer.id;
    this.adminClient
      .deleteUser(customer.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.removingId = null;
          this.customers = this.customers.filter(c => c.id !== customer.id);
          if (this.selectedCustomer?.id === customer.id) this.selectedCustomer = null;
          this.notificationService.showSuccess('Customer account removed.');
        },
        error: err => {
          this.removingId = null;
          this.notificationService.showError(
            err?.error?.error?.message || err?.error?.message || 'Could not remove this customer.'
          );
        },
      });
  }

  formatDate(date?: string): string {
    if (!date) return '—';
    return new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }
}
