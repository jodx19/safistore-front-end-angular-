import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { OrderService, Order } from '../../services/order.service';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';

type StatusFilter = 'all' | 'Pending' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled';

@Component({
  selector: 'app-order-history',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './order-history.html',
  styleUrls: ['./order-history.css'],
})
export class OrderHistoryComponent implements OnInit, OnDestroy {
  orders: Order[] = [];
  loading = true;
  error = '';
  selectedStatus: StatusFilter = 'all';
  cancellingId: number | null = null;

  readonly statusFilters: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'Pending', label: 'Pending' },
    { value: 'Processing', label: 'Processing' },
    { value: 'Shipped', label: 'Shipped' },
    { value: 'Delivered', label: 'Delivered' },
    { value: 'Cancelled', label: 'Cancelled' },
  ];

  private destroy$ = new Subject<void>();

  constructor(
    private orderService: OrderService,
    private authService: AuthService,
    private notificationService: NotificationService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadOrders();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadOrders(): void {
    if (!this.authService.isLoggedIn()) {
      this.loading = false;
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: '/orders' } });
      return;
    }

    this.loading = true;
    this.error = '';
    this.orderService
      .getMyOrders()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: orders => {
          this.orders = orders;
          this.loading = false;
        },
        error: err => {
          this.orders = [];
          this.error = err?.message || 'Failed to load orders.';
          this.loading = false;
        },
      });
  }

  get filteredOrders(): Order[] {
    if (this.selectedStatus === 'all') return this.orders;
    const target = this.selectedStatus.toLowerCase();
    return this.orders.filter(o => (o.status || '').toLowerCase() === target);
  }

  countFor(status: StatusFilter): number {
    if (status === 'all') return this.orders.length;
    const target = status.toLowerCase();
    return this.orders.filter(o => (o.status || '').toLowerCase() === target).length;
  }

  selectStatus(status: StatusFilter): void {
    this.selectedStatus = status;
  }

  getStatusClass(status: string): string {
    const statusMap: { [key: string]: string } = {
      pending: 'bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B]',
      processing: 'bg-[#3B82F6]/15 border border-[#3B82F6]/30 text-[#3B82F6]',
      shipped: 'bg-[#6C4FF6]/15 border border-[#6C4FF6]/30 text-[#b9a6ff]',
      delivered: 'bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981]',
      cancelled: 'bg-[#EF4444]/15 border border-[#EF4444]/30 text-[#EF4444]',
    };
    return statusMap[(status || '').toLowerCase()] || 'bg-slate-500/15 border border-slate-500/30 text-slate-400';
  }

  canCancel(order: Order): boolean {
    const s = (order.status || '').toLowerCase();
    return s === 'pending' || s === 'processing';
  }

  cancelOrder(order: Order): void {
    if (!this.canCancel(order) || this.cancellingId !== null) return;
    const ok = window.confirm(`Cancel order #${order.id}? This cannot be undone.`);
    if (!ok) return;

    this.cancellingId = order.id;
    this.orderService
      .cancelOrder(order.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: updated => {
          this.orders = this.orders.map(o => (o.id === order.id ? updated : o));
          this.cancellingId = null;
          this.notificationService.showSuccess(`Order #${order.id} has been cancelled.`);
        },
        error: err => {
          this.cancellingId = null;
          this.notificationService.showError(err?.message || 'Could not cancel this order.');
          this.loadOrders();
        },
      });
  }

  viewOrder(orderId?: number): void {
    if (orderId) {
      this.router.navigate(['/track'], { queryParams: { orderId } });
    }
  }

  formatDate(date: string | Date | undefined): string {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  itemCount(order: Order): number {
    return (order.items ?? []).reduce((sum, item) => sum + (item.quantity || 0), 0);
  }

  navigateToProducts(): void {
    this.router.navigate(['/products']);
  }

  trackByOrderId(_index: number, order: Order): number {
    return order.id;
  }
}
