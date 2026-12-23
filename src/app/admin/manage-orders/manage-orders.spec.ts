import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ManageOrdersComponent } from './manage-orders';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { OrderClient, OrderDto } from '../../api-client/api-client';

function order(id: number, status: string, extra: Partial<OrderDto> = {}): OrderDto {
  return {
    id,
    userId: 2,
    customerName: 'Mona Ali',
    customerEmail: 'mona@example.com',
    shippingAddress: '12 Nile Street',
    city: 'Cairo',
    country: 'Egypt',
    postalCode: '11511',
    status,
    createdAt: '2026-01-01T10:00:00Z',
    subtotalAmount: 100,
    discountAmount: 0,
    taxAmount: 10,
    shippingAmount: 10,
    totalAmount: 120,
    paymentMethod: 'cod',
    shippingMethod: 'standard',
    items: [{ productId: 1, productName: 'Aurora Headphones', quantity: 1, unitPrice: 100, totalPrice: 100 }],
    ...extra,
  };
}

describe('ManageOrdersComponent', () => {
  let component: ManageOrdersComponent;
  let fixture: ComponentFixture<ManageOrdersComponent>;
  let authService: jasmine.SpyObj<AuthService>;
  let notification: jasmine.SpyObj<NotificationService>;
  let orderClient: jasmine.SpyObj<OrderClient>;
  let router: Router;

  beforeEach(async () => {
    authService = jasmine.createSpyObj('AuthService', ['isAdmin'], { currentUser$: of(null) });
    authService.isAdmin.and.returnValue(true);
    notification = jasmine.createSpyObj('NotificationService', ['showSuccess', 'showError']);
    orderClient = jasmine.createSpyObj('OrderClient', ['getAllOrders', 'updateStatus', 'cancelOrder']);
    orderClient.getAllOrders.and.returnValue(
      of({
        success: true,
        data: {
          orders: [order(1, 'Pending'), order(2, 'Shipped'), order(3, 'Delivered')],
          pagination: { page: 1, pageSize: 20, total: 3, totalPages: 1 },
        },
      }) as any
    );
    orderClient.updateStatus.and.returnValue(of({ success: true, data: order(1, 'Processing') }));

    await TestBed.configureTestingModule({
      imports: [ManageOrdersComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authService },
        { provide: NotificationService, useValue: notification },
        { provide: OrderClient, useValue: orderClient },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(ManageOrdersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads orders with server pagination', () => {
    expect(component).toBeTruthy();
    expect(orderClient.getAllOrders).toHaveBeenCalledWith(1, 20, undefined);
    expect(component.orders.length).toBe(3);
    expect(component.total).toBe(3);
    expect(component.totalPages).toBe(1);
    expect(component.loading).toBeFalse();
  });

  it('uses the canonical backend statuses', () => {
    expect(component.statuses).toEqual(['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled']);
  });

  it('only offers valid next statuses for each order', () => {
    const pending = order(1, 'Pending');
    const shipped = order(2, 'Shipped');
    const delivered = order(3, 'Delivered');
    const cancelled = order(4, 'Cancelled');

    expect(component.allowedStatuses(pending)).toEqual(['pending', 'processing', 'shipped', 'cancelled']);
    expect(component.allowedStatuses({ ...pending, status: 'Processing' })).toEqual(['processing', 'shipped', 'cancelled']);
    expect(component.allowedStatuses(shipped)).toEqual(['shipped', 'delivered']);
    expect(component.allowedStatuses(delivered)).toEqual(['delivered']);
    expect(component.allowedStatuses(cancelled)).toEqual(['cancelled']);
  });

  it('filters by search across id, customer name and email', () => {
    component.searchQuery = 'mona@example.com';
    expect(component.filteredOrders.length).toBe(3);
    component.searchQuery = 'ORD';
    expect(component.filteredOrders.length).toBe(0);
    component.searchQuery = '2';
    expect(component.filteredOrders.map(o => o.id)).toEqual([2]);
    component.searchQuery = '';
    expect(component.filteredOrders.length).toBe(3);
  });

  it('filters by date range', () => {
    component.dateFrom = '2026-01-02';
    expect(component.filteredOrders.length).toBe(0);
    component.dateFrom = '2026-01-01';
    component.dateTo = '2026-01-01';
    expect(component.filteredOrders.length).toBe(3);
  });

  it('reloads with the selected status filter', () => {
    component.statusFilter = 'Shipped';
    component.onStatusFilterChange();
    expect(orderClient.getAllOrders).toHaveBeenCalledWith(1, 20, 'Shipped');
  });

  it('clears filters and reloads', () => {
    component.searchQuery = 'x';
    component.statusFilter = 'Shipped';
    component.dateFrom = '2026-01-01';
    component.clearFilters();
    expect(component.searchQuery).toBe('');
    expect(component.statusFilter).toBe('all');
    expect(component.dateFrom).toBe('');
    expect(orderClient.getAllOrders).toHaveBeenCalledWith(1, 20, undefined);
  });

  it('updates order status using the canonical PascalCase name', () => {
    const pending = order(1, 'Pending');
    orderClient.updateStatus.and.returnValue(of({ success: true, data: order(1, 'Processing') }));
    const select = { value: 'processing' } as HTMLSelectElement;

    component.updateStatus(pending, { target: select } as any);

    expect(orderClient.updateStatus).toHaveBeenCalledWith(1, 'Processing');
    expect(component.orders[0].status).toBe('Processing');
    expect(notification.showSuccess).toHaveBeenCalled();
    expect(component.updatingId).toBeNull();
  });

  it('notifies and reloads when a status update is rejected', () => {
    const pending = order(1, 'Pending');
    // Simulate an HTTP error
    orderClient.updateStatus.and.returnValue(
      throwError(() => ({ error: { error: { code: 'INVALID_TRANSITION', message: 'Cannot move from Pending to Delivered.' } } }))
    );
    const select = { value: 'delivered' } as HTMLSelectElement;

    component.updateStatus(pending, { target: select } as any);

    expect(notification.showError).toHaveBeenCalledWith('Cannot move from Pending to Delivered.');
    expect(component.updatingId).toBeNull();
    expect(orderClient.getAllOrders).toHaveBeenCalledTimes(2);
  });

  it('expands and collapses order details', () => {
    const o = component.orders[0];
    component.toggleDetails(o);
    expect(component.expandedId).toBe(o.id);
    component.toggleDetails(o);
    expect(component.expandedId).toBeNull();
  });

  it('formats order numbers, customers and payment methods', () => {
    expect(component.orderNumber(5)).toBe('ORD-000005');
    expect(component.customerLabel(order(1, 'Pending'))).toBe('Mona Ali');
    expect(component.customerLabel(order(1, 'Pending', { customerName: null, customerEmail: null }))).toBe('User #2');
    expect(component.paymentLabel('cod')).toBe('Cash on delivery');
    expect(component.paymentLabel('card_on_delivery')).toBe('Card on delivery');
    expect(component.paymentLabel('cod').length).toBeGreaterThan(0);
    expect(component.paymentLabel('other_method')).toBe('other method');
  });

  it('redirects non-admins to the storefront', () => {
    authService.isAdmin.and.returnValue(false);
    const fresh = TestBed.createComponent(ManageOrdersComponent);
    fresh.detectChanges();
    expect(router.navigate).toHaveBeenCalledWith(['/products']);
  });
});
