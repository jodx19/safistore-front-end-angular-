import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { AdminLayoutComponent } from '../admin-layout/admin-layout';
import { AdminClient, AdminDashboardSummaryDto, OrderDto, StatusCountDto, normalizeOrderStatus } from '../../api-client/api-client';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, AdminLayoutComponent],
  templateUrl: './admin-dashboard.html',
  styleUrls: ['./admin-dashboard.css'],
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
  summary: AdminDashboardSummaryDto | null = null;
  recentOrders: OrderDto[] = [];
  loading = true;
  error = '';

  stats = {
    totalOrders: 0,
    totalRevenue: 0,
    totalProducts: 0,
    pendingOrders: 0,
    totalCustomers: 0,
    lowStockCount: 0,
    averageOrderValue: 0,
  };

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private router: Router,
    private adminClient: AdminClient
  ) {}

  ngOnInit(): void {
    if (!this.authService.isAdmin()) {
      this.router.navigate(['/products']);
      return;
    }
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadData(): void {
    this.loading = true;
    this.error = '';
    this.adminClient
      .getSummary()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          const s = res?.data;
          this.loading = false;
          if (!s) {
            this.error = 'No summary data returned.';
            return;
          }
          // Defensive normalisation: merge any legacy `confirmed` orders into Pending.
          const counts = new Map<string, number>();
          for (const item of s.ordersByStatus ?? []) {
            const status = normalizeOrderStatus(item.status) || item.status;
            counts.set(status, (counts.get(status) ?? 0) + item.count);
          }
          const ordersByStatus: StatusCountDto[] = Array.from(counts, ([status, count]) => ({ status, count }))
            .sort((a, b) => b.count - a.count);
          const recentOrders = (s.recentOrders ?? []).map(o => ({
            ...o,
            status: normalizeOrderStatus(o.status),
          }));

          this.summary = { ...s, ordersByStatus, recentOrders };
          this.stats = {
            totalOrders: s.totalOrders,
            totalRevenue: s.totalRevenue,
            totalProducts: s.totalProducts,
            pendingOrders: ordersByStatus.find(x => x.status === 'Pending')?.count ?? s.pendingOrders,
            totalCustomers: s.totalCustomers,
            lowStockCount: s.lowStockCount,
            averageOrderValue: s.averageOrderValue,
          };
          this.recentOrders = recentOrders;
        },
        error: () => {
          this.loading = false;
          this.error = 'Could not load dashboard summary.';
        },
      });
  }

  orderNumber(id: number): string {
    return `ORD-${String(id).padStart(6, '0')}`;
  }

  customerLabel(order: OrderDto): string {
    return order.customerName || order.customerEmail || `User #${order.userId}`;
  }

  logout(): void {
    this.authService.logout();
  }

  getStatusColor(status: string): string {
    switch ((status || '').toLowerCase()) {
      case 'pending': return '#F59E0B';
      case 'processing': return '#3B82F6';
      case 'shipped': return '#22D3EE';
      case 'delivered': return '#10B981';
      case 'cancelled': return '#EF4444';
      default: return '#6C4FF6';
    }
  }

  trackOrderId(_index: number, order: OrderDto): number {
    return order.id;
  }
}
