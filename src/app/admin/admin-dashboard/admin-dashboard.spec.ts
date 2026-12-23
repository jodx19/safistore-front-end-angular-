import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdminDashboardComponent } from './admin-dashboard';
import { AuthService } from '../../services/auth.service';
import { AdminClient, AdminDashboardSummaryDto } from '../../api-client/api-client';

const summary: AdminDashboardSummaryDto = {
  totalRevenue: 1250.5,
  totalOrders: 14,
  totalProducts: 9,
  totalCustomers: 6,
  pendingOrders: 3,
  lowStockCount: 2,
  averageOrderValue: 89.32,
  ordersByStatus: [{ status: 'Pending', count: 3 }],
  lowStockProducts: [],
  topProducts: [],
  revenueByDay: [],
  revenueByMonth: [],
  recentOrders: [
    {
      id: 7,
      userId: 2,
      customerName: 'Mona Ali',
      customerEmail: 'mona@example.com',
      shippingAddress: '12 Nile Street',
      city: 'Cairo',
      country: 'Egypt',
      postalCode: '11511',
      status: 'Pending',
      createdAt: '2026-01-01T10:00:00Z',
      subtotalAmount: 100,
      discountAmount: 0,
      taxAmount: 10,
      shippingAmount: 10,
      totalAmount: 120,
      items: [],
    },
  ],
  generatedAt: '2026-01-01T10:00:00Z',
};

describe('AdminDashboardComponent', () => {
  let component: AdminDashboardComponent;
  let fixture: ComponentFixture<AdminDashboardComponent>;
  let authService: jasmine.SpyObj<AuthService>;
  let adminClient: jasmine.SpyObj<AdminClient>;
  let router: Router;

  beforeEach(async () => {
    authService = jasmine.createSpyObj('AuthService', ['isAdmin', 'logout'], { currentUser$: of(null) });
    authService.isAdmin.and.returnValue(true);
    adminClient = jasmine.createSpyObj('AdminClient', ['getSummary']);
    adminClient.getSummary.and.returnValue(of({ success: true, data: summary }));

    await TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authService },
        { provide: AdminClient, useValue: adminClient },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(AdminDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads the real dashboard summary', () => {
    expect(component).toBeTruthy();
    expect(adminClient.getSummary).toHaveBeenCalled();
    expect(component.loading).toBeFalse();
    expect(component.stats.totalOrders).toBe(14);
    expect(component.stats.totalRevenue).toBe(1250.5);
    expect(component.stats.pendingOrders).toBe(3);
    expect(component.stats.lowStockCount).toBe(2);
    expect(component.recentOrders.length).toBe(1);
  });

  it('formats order numbers and customer labels', () => {
    expect(component.orderNumber(7)).toBe('ORD-000007');
    expect(component.customerLabel(summary.recentOrders[0])).toBe('Mona Ali');
    expect(component.customerLabel({ ...summary.recentOrders[0], customerName: null })).toBe('mona@example.com');
  });

  it('maps statuses to colours, including the backend lifecycle', () => {
    expect(component.getStatusColor('Pending')).toBe('#F59E0B');
    expect(component.getStatusColor('Processing')).toBe('#3B82F6');
    expect(component.getStatusColor('Shipped')).toBe('#22D3EE');
    expect(component.getStatusColor('Delivered')).toBe('#10B981');
    expect(component.getStatusColor('Cancelled')).toBe('#EF4444');
  });

  it('redirects non-admins to the storefront without loading data', () => {
    authService.isAdmin.and.returnValue(false);
    const fresh = TestBed.createComponent(AdminDashboardComponent);
    fresh.detectChanges();
    expect(router.navigate).toHaveBeenCalledWith(['/products']);
    expect(adminClient.getSummary).toHaveBeenCalledTimes(1); // only from the first instance
  });

  it('shows an error state when the summary fails', () => {
    adminClient.getSummary.and.returnValue(throwError(() => new Error('down')));
    const fresh = TestBed.createComponent(AdminDashboardComponent);
    fresh.detectChanges();
    expect(fresh.componentInstance.loading).toBeFalse();
    expect(fresh.componentInstance.error).toBe('Could not load dashboard summary.');
  });
});
