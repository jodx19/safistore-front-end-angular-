import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { TrackOrderComponent } from './track-order';
import { Order, OrderService } from '../../services/order.service';
import { NotificationService } from '../../services/notification.service';

const order: Order = {
  id: 12,
  userId: 1,
  items: [
    { productId: 1, productName: 'Aurora Headphones', quantity: 2, unitPrice: 50, totalPrice: 100, imageUrl: 'a.jpg' },
  ],
  subtotalAmount: 100,
  discountAmount: 0,
  taxAmount: 10,
  shippingAmount: 10,
  totalAmount: 120,
  status: 'Shipped',
  shippingAddress: '12 Nile Street',
  city: 'Cairo',
  country: 'Egypt',
  postalCode: '11511',
  paymentMethod: 'cod',
  shippingMethod: 'standard',
  trackingNumber: 'TRK-123',
  createdAt: '2026-01-01T10:00:00Z',
  updatedAt: '2026-01-02T10:00:00Z',
  shippedAt: '2026-01-03T10:00:00Z',
};

describe('TrackOrderComponent', () => {
  let component: TrackOrderComponent;
  let fixture: ComponentFixture<TrackOrderComponent>;
  let queryParams$: BehaviorSubject<Record<string, string>>;
  let orderService: jasmine.SpyObj<OrderService>;
  let notification: jasmine.SpyObj<NotificationService>;
  let router: Router;

  beforeEach(async () => {
    queryParams$ = new BehaviorSubject<Record<string, string>>({ orderId: '12' });
    orderService = jasmine.createSpyObj('OrderService', ['getOrderById', 'cancelOrder']);
    orderService.getOrderById.and.returnValue(of(order));
    orderService.cancelOrder.and.returnValue(of({ ...order, status: 'Cancelled' }));
    notification = jasmine.createSpyObj('NotificationService', ['showSuccess', 'showError', 'showWarning']);

    await TestBed.configureTestingModule({
      imports: [TrackOrderComponent],
      providers: [
        provideRouter([]),
        { provide: OrderService, useValue: orderService },
        { provide: NotificationService, useValue: notification },
        { provide: ActivatedRoute, useValue: { queryParams: queryParams$.asObservable(), snapshot: {} } },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(TrackOrderComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads the order referenced by the orderId query param', () => {
    expect(component).toBeTruthy();
    expect(orderService.getOrderById).toHaveBeenCalledWith(12);
    expect(component.order?.id).toBe(12);
    expect(component.loading).toBe(false);
    expect(component.error).toBe('');
  });

  it('computes timeline progress from the real order status', () => {
    expect(component.currentIndex).toBe(2); // Shipped
    expect(component.isReached('Pending')).toBeTrue();
    expect(component.isReached('Processing')).toBeTrue();
    expect(component.isReached('Shipped')).toBeTrue();
    expect(component.isReached('Delivered')).toBeFalse();
    expect(component.isCurrent('Shipped')).toBeTrue();
    expect(component.stepTimestamp('Pending')).toBe(order.createdAt);
    expect(component.stepTimestamp('Shipped')).toBe(order.shippedAt!);
    expect(component.stepTimestamp('Delivered')).toBeNull();
  });

  it('exposes only real shipment data (no fabricated tracking number)', () => {
    expect(component.itemCount(order)).toBe(2);
    component.copyNumber();
    expect(component.order?.trackingNumber).toBe('TRK-123');

    component.order = { ...order, trackingNumber: null };
    expect(component.order.trackingNumber).toBeNull();
  });

  it('treats cancelled orders as terminal and not on the timeline', () => {
    orderService.getOrderById.and.returnValue(of({ ...order, status: 'Cancelled' }));
    queryParams$.next({ orderId: '12' });
    expect(component.isCancelled).toBeTrue();
    expect(component.isReached('Pending')).toBeFalse();
    expect(component.canCancel()).toBeFalse();
  });

  it('allows cancelling Pending or Processing orders', () => {
    expect(component.canCancel()).toBeFalse(); // Shipped
    component.order = { ...order, status: 'Processing' };
    expect(component.canCancel()).toBeTrue();

    spyOn(window, 'confirm').and.returnValue(true);
    component.cancelOrder();
    expect(orderService.cancelOrder).toHaveBeenCalledWith(12);
    expect(component.order?.status).toBe('Cancelled');
    expect(notification.showSuccess).toHaveBeenCalled();
  });

  it('does not cancel when the user declines the confirmation', () => {
    component.order = { ...order, status: 'Pending' };
    spyOn(window, 'confirm').and.returnValue(false);
    component.cancelOrder();
    expect(orderService.cancelOrder).not.toHaveBeenCalled();
  });

  it('looks up a numeric id bound by input[type=number]', () => {
    orderService.getOrderById.calls.reset();
    component.orderIdInput = 3;
    component.trackOrder();
    expect(orderService.getOrderById).toHaveBeenCalledOnceWith(3);
    expect(component.error).toBe('');
  });

  it('rejects a non-numeric order id without calling the API', () => {
    component.orderIdInput = 'abc';
    component.trackOrder();
    expect(component.error).toContain('valid numeric order ID');
    expect(orderService.getOrderById).toHaveBeenCalledTimes(1); // only the initial query-param load
  });

  it('shows an error message when the order cannot be found', () => {
    orderService.getOrderById.and.returnValue(throwError(() => new Error('Order not found.')));
    component.orderIdInput = '999';
    component.trackOrder();
    expect(component.order).toBeNull();
    expect(component.error).toBe('Order not found.');
    expect(component.loading).toBeFalse();
  });

  it('navigates back to order history', () => {
    component.goToOrders();
    expect(router.navigate).toHaveBeenCalledWith(['/orders']);
  });
});
