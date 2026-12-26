import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { Order, OrderService } from '../../services/order.service';
import { NotificationService } from '../../services/notification.service';

const TIMELINE = ['Pending', 'Processing', 'Shipped', 'Delivered'] as const;

@Component({
  selector: 'app-track-order',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './track-order.html',
  styleUrls: ['./track-order.css'],
})
export class TrackOrderComponent implements OnInit, OnDestroy {
  orderIdInput: string | number = '';
  order: Order | null = null;
  loading = false;
  error = '';
  copied = false;
  cancelling = false;

  readonly timeline = TIMELINE;

  private destroy$ = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private orderService: OrderService,
    private notificationService: NotificationService
  ) {}

  ngOnInit(): void {
    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(params => {
      const raw = params['orderId'];
      if (raw != null && `${raw}`.trim() !== '') {
        this.orderIdInput = `${raw}`;
        this.loadOrder(Number(raw));
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  trackOrder(): void {
    // `<input type="number">` makes Angular's NumberValueAccessor write a number
    // into the model (not a string), so coerce before validating/trimming.
    const raw = `${this.orderIdInput ?? ''}`.trim();
    const id = Number(raw);
    if (!raw || !Number.isFinite(id) || id <= 0) {
      this.error = 'Enter a valid numeric order ID (for example 12).';
      return;
    }
    this.orderIdInput = raw;
    this.loadOrder(id);
  }

  private loadOrder(id: number): void {
    if (!Number.isFinite(id) || id <= 0) {
      this.error = 'Enter a valid numeric order ID.';
      return;
    }
    this.loading = true;
    this.error = '';
    this.order = null;

    this.orderService
      .getOrderById(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: order => {
          this.loading = false;
          this.order = order;
          this.orderIdInput = `${order.id}`;
        },
        error: err => {
          this.loading = false;
          this.error = err?.message || 'We could not find an order with that ID.';
        },
      });
  }

  get isCancelled(): boolean {
    return (this.order?.status || '').toLowerCase() === 'cancelled';
  }

  get currentIndex(): number {
    const status = (this.order?.status || '').toLowerCase();
    return TIMELINE.findIndex(s => s.toLowerCase() === status);
  }

  isReached(status: string): boolean {
    if (this.isCancelled) return false;
    const index = TIMELINE.findIndex(s => s === status);
    return index >= 0 && index <= this.currentIndex;
  }

  isCurrent(status: string): boolean {
    return (this.order?.status || '').toLowerCase() === status.toLowerCase();
  }

  stepTimestamp(status: string): string | null {
    const order = this.order;
    if (!order) return null;
    switch (status) {
      case 'Pending':
        return order.createdAt;
      case 'Shipped':
        return order.shippedAt ?? null;
      case 'Delivered':
        return order.deliveredAt ?? null;
      case 'Processing':
        return order.shippedAt ? null : order.updatedAt ?? null;
      default:
        return null;
    }
  }

  formatDateTime(value?: string | null): string {
    if (!value) return '';
    return new Date(value).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  canCancel(): boolean {
    const status = (this.order?.status || '').toLowerCase();
    return status === 'pending' || status === 'processing';
  }

  cancelOrder(): void {
    if (!this.order || !this.canCancel() || this.cancelling) return;
    if (!window.confirm(`Cancel order #${this.order.id}? This cannot be undone.`)) return;

    this.cancelling = true;
    this.orderService
      .cancelOrder(this.order.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: updated => {
          this.cancelling = false;
          this.order = updated;
          this.notificationService.showSuccess(`Order #${updated.id} has been cancelled.`);
        },
        error: err => {
          this.cancelling = false;
          this.notificationService.showError(err?.message || 'Could not cancel this order.');
        },
      });
  }

  copyNumber(): void {
    if (!this.order) return;
    const value = this.order.trackingNumber || `ORD-${String(this.order.id).padStart(6, '0')}`;
    navigator.clipboard?.writeText(value).then(() => {
      this.copied = true;
      setTimeout(() => (this.copied = false), 1600);
    }).catch(() => {
      this.copied = false;
    });
  }

  goToOrders(): void {
    this.router.navigate(['/orders']);
  }

  itemCount(order: Order): number {
    return (order.items ?? []).reduce((sum, item) => sum + (item.quantity || 0), 0);
  }
}
