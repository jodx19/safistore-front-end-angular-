import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { OrderClient, OrderDto, normalizeOrderStatus } from '../../api-client/api-client';
import { AdminLayoutComponent } from '../admin-layout/admin-layout';

/** Mirrors the backend OrderStatuses lifecycle. */
const TRANSITIONS: Record<string, string[]> = {
  pending: ['pending', 'processing', 'shipped', 'cancelled'],
  // Legacy seeded status, treated as Pending.
  confirmed: ['pending', 'processing', 'shipped', 'cancelled'],
  processing: ['processing', 'shipped', 'cancelled'],
  shipped: ['shipped', 'delivered'],
  delivered: ['delivered'],
  cancelled: ['cancelled'],
};

@Component({
  selector: 'app-manage-orders',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminLayoutComponent],
  templateUrl: './manage-orders.html',
  styleUrls: ['./manage-orders.css'],
})
export class ManageOrdersComponent implements OnInit, OnDestroy {
  orders: OrderDto[] = [];
  loading = false;
  error = '';
  updatingId: number | null = null;
  expandedId: number | null = null;

  // Filters
  searchQuery = '';
  statusFilter = 'all';
  dateFrom = '';
  dateTo = '';

  // Pagination
  page = 1;
  pageSize = 20;
  total = 0;
  totalPages = 1;

  readonly statuses = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private router: Router,
    private notificationService: NotificationService,
    private orderClient: OrderClient
  ) {}

  ngOnInit(): void {
    if (!this.authService.isAdmin()) {
      this.router.navigate(['/products']);
      return;
    }
    this.loadOrders();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadOrders(): void {
    this.loading = true;
    this.error = '';
    const status = this.statusFilter === 'all' ? undefined : this.statusFilter;
    this.orderClient
      .getAllOrders(this.page, this.pageSize, status)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: resp => {
          const payload = resp?.data;
          this.orders = (payload?.orders ?? []).map(o => ({
            ...o,
            status: normalizeOrderStatus(o.status),
          }));
          const pagination = payload?.pagination;
          this.total = pagination?.total ?? this.orders.length;
          this.totalPages = Math.max(1, pagination?.totalPages ?? 1);
          this.loading = false;
        },
        error: err => {
          this.orders = [];
          this.error = err?.error?.error?.message || err?.error?.message || 'Failed to load orders.';
          this.loading = false;
        },
      });
  }

  /** Client-side search + date refinement on the current page (status is filtered server-side). */
  get filteredOrders(): OrderDto[] {
    let list = [...this.orders];
    const q = this.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(o =>
        `${o.id}`.includes(q) ||
        (o.customerName || '').toLowerCase().includes(q) ||
        (o.customerEmail || '').toLowerCase().includes(q)
      );
    }
    if (this.dateFrom) {
      const from = new Date(this.dateFrom);
      list = list.filter(o => o.createdAt && new Date(o.createdAt) >= from);
    }
    if (this.dateTo) {
      const to = new Date(this.dateTo);
      to.setHours(23, 59, 59, 999);
      list = list.filter(o => o.createdAt && new Date(o.createdAt) <= to);
    }
    return list;
  }

  countByStatus(status: string): number {
    return this.orders.filter(o => (o.status || '').toLowerCase() === status).length;
  }

  onStatusFilterChange(): void {
    this.page = 1;
    this.loadOrders();
  }

  clearFilters(): void {
    this.searchQuery = '';
    this.statusFilter = 'all';
    this.dateFrom = '';
    this.dateTo = '';
    this.page = 1;
    this.loadOrders();
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.page) return;
    this.page = page;
    this.loadOrders();
  }

  allowedStatuses(order: OrderDto): string[] {
    return TRANSITIONS[(order.status || '').toLowerCase()] ?? [];
  }

  updateStatus(order: OrderDto, event: Event): void {
    const select = event.target as HTMLSelectElement;
    const newStatus = select.value;
    if (!newStatus || newStatus === (order.status || '').toLowerCase()) return;

    // The API expects the canonical PascalCase status names.
    const canonical = newStatus.charAt(0).toUpperCase() + newStatus.slice(1);

    this.updatingId = order.id;
    this.orderClient
      .updateStatus(order.id, canonical)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: resp => {
          this.updatingId = null;
          const updated = resp?.data
            ? { ...resp.data, status: normalizeOrderStatus(resp.data.status) }
            : undefined;
          if (updated) {
            this.orders = this.orders.map(o => (o.id === order.id ? updated : o));
          }
          this.notificationService.showSuccess(`Order #${order.id} moved to ${updated?.status ?? newStatus}.`);
          if (this.statusFilter !== 'all' && (updated?.status || '').toLowerCase() !== this.statusFilter) {
            this.loadOrders();
          }
        },
        error: err => {
          this.updatingId = null;
          select.value = (order.status || '').toLowerCase();
          const message = err?.error?.error?.message || err?.error?.message || 'Failed to update order status.';
          this.notificationService.showError(message);
          this.loadOrders();
        },
      });
  }

  toggleDetails(order: OrderDto): void {
    this.expandedId = this.expandedId === order.id ? null : order.id;
  }

  orderNumber(id: number): string {
    return `ORD-${String(id).padStart(6, '0')}`;
  }

  customerLabel(order: OrderDto): string {
    return order.customerName || order.customerEmail || `User #${order.userId}`;
  }

  paymentLabel(method?: string | null): string {
    switch ((method || 'cod').toLowerCase()) {
      case 'cod': return 'Cash on delivery';
      case 'card_on_delivery': return 'Card on delivery';
      default: return (method || 'cod').replace(/_/g, ' ');
    }
  }

  getStatusClass(status: string): string {
    switch ((status || '').toLowerCase()) {
      case 'pending': return 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30';
      case 'processing': return 'bg-[#3B82F6]/15 text-[#3B82F6] border-[#3B82F6]/30';
      case 'shipped': return 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/30';
      case 'delivered': return 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30';
      case 'cancelled': return 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30';
      default: return 'bg-[#6C4FF6]/15 text-[#6C4FF6] border-[#6C4FF6]/30';
    }
  }
}
