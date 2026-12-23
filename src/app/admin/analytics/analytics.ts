import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { AdminLayoutComponent } from '../admin-layout/admin-layout';
import { AdminClient, AdminDashboardSummaryDto, RevenuePointDto } from '../../api-client/api-client';

type RangeValue = '7d' | '30d' | '90d' | '1y';

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [CommonModule, RouterModule, AdminLayoutComponent],
  templateUrl: './analytics.html',
  styleUrls: ['./analytics.css'],
})
export class AnalyticsComponent implements OnInit, OnDestroy {
  selectedRange: RangeValue = '30d';
  readonly ranges: { label: string; value: RangeValue }[] = [
    { label: '7 Days', value: '7d' },
    { label: '30 Days', value: '30d' },
    { label: '90 Days', value: '90d' },
    { label: '12 Months', value: '1y' },
  ];

  summary: AdminDashboardSummaryDto | null = null;
  loading = true;
  error = '';
  private destroy$ = new Subject<void>();

  constructor(private adminClient: AdminClient) {}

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
    this.adminClient
      .getSummary()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.summary = res?.data ?? null;
          this.loading = false;
        },
        error: () => {
          this.loading = false;
          this.error = 'Could not load analytics data.';
        },
      });
  }

  selectRange(range: RangeValue): void {
    this.selectedRange = range;
  }

  /** Chart series for the selected range, sourced from real orders. */
  get revenueData(): RevenuePointDto[] {
    const s = this.summary;
    if (!s) return [];
    if (this.selectedRange === '1y') {
      return s.revenueByMonth ?? [];
    }
    const days = this.selectedRange === '7d' ? 7 : this.selectedRange === '30d' ? 30 : 90;
    const series = s.revenueByDay ?? [];
    return series.length > days ? series.slice(series.length - days) : series;
  }

  get chartSubtitle(): string {
    switch (this.selectedRange) {
      case '7d': return 'Revenue for the last 7 days';
      case '30d': return 'Revenue for the last 30 days';
      case '90d': return 'Revenue for the last 90 days';
      default: return 'Revenue for the last 12 months';
    }
  }

  get maxRevenue(): number {
    return Math.max(1, ...this.revenueData.map(d => d.revenue));
  }

  getBarHeight(value: number): number {
    if (value <= 0) return 0;
    return Math.max(3, (value / this.maxRevenue) * 100);
  }

  get kpis(): { label: string; value: string; icon: string }[] {
    const s = this.summary;
    return [
      { label: 'Total Revenue', value: `$${(s?.totalRevenue ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, icon: 'revenue' },
      { label: 'Total Orders', value: (s?.totalOrders ?? 0).toLocaleString(), icon: 'orders' },
      { label: 'Customers', value: (s?.totalCustomers ?? 0).toLocaleString(), icon: 'customers' },
      { label: 'Avg Order Value', value: `$${(s?.averageOrderValue ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, icon: 'average' },
    ];
  }

  get statusBreakdown(): { status: string; count: number; percent: number; color: string }[] {
    const list = this.summary?.ordersByStatus ?? [];
    const total = list.reduce((sum, s) => sum + s.count, 0) || 1;
    return list.map(s => ({
      status: s.status,
      count: s.count,
      percent: Math.round((s.count / total) * 100),
      color: this.statusColor(s.status),
    }));
  }

  statusColor(status: string): string {
    switch ((status || '').toLowerCase()) {
      case 'pending': return '#F59E0B';
      case 'processing': return '#3B82F6';
      case 'shipped': return '#22D3EE';
      case 'delivered': return '#10B981';
      case 'cancelled': return '#EF4444';
      default: return '#6C4FF6';
    }
  }

  get topProducts(): { title: string; unitsSold: number; revenue: number }[] {
    return this.summary?.topProducts ?? [];
  }
}
