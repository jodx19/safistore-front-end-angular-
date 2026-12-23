import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { CheckoutComponent } from './checkout';
import { CartItem, CartService, CartTotals, ShippingMethod, TAX_RATE, STANDARD_SHIPPING, EXPRESS_SHIPPING } from '../../services/cart';
import { OrderService } from '../../services/order.service';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { AddressClient, CouponClient, CreateOrderDto } from '../../api-client/api-client';

const cartItem: CartItem = {
  id: 10,
  productId: 1,
  productTitle: 'Aurora Headphones',
  productImage: 'a.jpg',
  quantity: 2,
  stock: 5,
  isAvailable: true,
  priceAtAddition: 50,
  totalPrice: 100,
};

const savedAddress = {
  id: 1,
  label: 'Home',
  fullName: 'Mona Ali',
  phoneNumber: '01000000000',
  line1: '12 Nile Street',
  city: 'Cairo',
  country: 'Egypt',
  postalCode: '11511',
  isDefault: true,
};

function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

describe('CheckoutComponent', () => {
  let component: CheckoutComponent;
  let fixture: ComponentFixture<CheckoutComponent>;
  let items$: BehaviorSubject<CartItem[]>;
  let totals$: BehaviorSubject<CartTotals>;
  let loading$: BehaviorSubject<boolean>;
  let cartService: any;
  let orderService: jasmine.SpyObj<OrderService>;
  let notification: jasmine.SpyObj<NotificationService>;
  let router: Router;
  let addressClient: jasmine.SpyObj<AddressClient>;
  let couponClient: jasmine.SpyObj<CouponClient>;
  let authService: any;

  async function createComponent(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [CheckoutComponent],
      providers: [
        provideRouter([]),
        { provide: CartService, useValue: cartService },
        { provide: OrderService, useValue: orderService },
        { provide: AuthService, useValue: authService },
        { provide: NotificationService, useValue: notification },
        { provide: AddressClient, useValue: addressClient },
        { provide: CouponClient, useValue: couponClient },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(CheckoutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    spyOn(window, 'scrollTo');

    items$ = new BehaviorSubject<CartItem[]>([cartItem]);
    totals$ = new BehaviorSubject<CartTotals>({ subtotal: 100, tax: 10, shipping: 10, total: 120, currency: 'USD' });
    loading$ = new BehaviorSubject<boolean>(false);

    cartService = {
      cartItems$: items$.asObservable(),
      cartTotals$: totals$.asObservable(),
      isLoading$: loading$.asObservable(),
      isLoading: false,
      getCartItems: () => items$.value,
      reloadCart: jasmine.createSpy('reloadCart'),
      clearCart: jasmine.createSpy('clearCart'),
      estimateTotals: (method: ShippingMethod = 'standard', discount = 0): CartTotals => {
        const subtotal = round2(totals$.value.subtotal);
        const disc = Math.min(round2(discount), subtotal);
        const taxable = subtotal - disc;
        const tax = round2(taxable * TAX_RATE);
        const shipping = subtotal <= 0 ? 0 : method === 'express' ? EXPRESS_SHIPPING : STANDARD_SHIPPING;
        return { subtotal, tax, shipping, total: round2(taxable + tax + shipping), currency: 'USD' };
      },
    };

    orderService = jasmine.createSpyObj('OrderService', ['createOrder']);
    orderService.createOrder.and.returnValue(of(42));
    notification = jasmine.createSpyObj('NotificationService', ['showSuccess', 'showError', 'showWarning', 'showInfo']);
    addressClient = jasmine.createSpyObj('AddressClient', ['getAll', 'create']);
    addressClient.getAll.and.returnValue(of({ success: true, data: [savedAddress] }));
    addressClient.create.and.returnValue(of({ success: true, data: savedAddress }));
    couponClient = jasmine.createSpyObj('CouponClient', ['validate']);
    authService = jasmine.createSpyObj('AuthService', ['getCurrentUser']);
    authService.getCurrentUser.and.returnValue({
      userId: '1',
      email: 'mona@example.com',
      firstName: 'Mona',
      lastName: 'Ali',
      role: 'Customer',
    });

    await createComponent();
  });

  function fillValidShipping(): void {
    component.shippingForm = {
      fullName: 'Mona Ali',
      email: 'mona@example.com',
      phone: '01000000000',
      line1: '12 Nile Street',
      city: 'Cairo',
      postalCode: '11511',
      country: 'Egypt',
    };
  }

  it('creates, prefills the user and applies the default address', () => {
    expect(component).toBeTruthy();
    expect(cartService.reloadCart).toHaveBeenCalled();
    expect(addressClient.getAll).toHaveBeenCalled();
    expect(component.idempotencyKey.length).toBeGreaterThan(8);
    expect(component.addresses.length).toBe(1);
    expect(component.selectedAddressId).toBe(1);
    expect(component.shippingForm.line1).toBe('12 Nile Street');
    expect(component.shippingForm.city).toBe('Cairo');
    expect(component.shippingForm.email).toBe('mona@example.com');
    expect(component.totals.total).toBe(120);
  });

  it('blocks step 1 while shipping details are invalid', () => {
    component.shippingForm.line1 = '';
    component.nextStep();
    expect(component.currentStep).toBe(1);
    expect(notification.showError).toHaveBeenCalled();

    fillValidShipping();
    component.nextStep();
    expect(component.currentStep).toBe(2);
    component.nextStep();
    expect(component.currentStep).toBe(3);
  });

  it('goes back to previous steps without re-validating', () => {
    fillValidShipping();
    component.nextStep();
    component.nextStep();
    expect(component.currentStep).toBe(3);
    component.prevStep();
    expect(component.currentStep).toBe(2);
    component.prevStep();
    expect(component.currentStep).toBe(1);
    component.prevStep();
    expect(component.currentStep).toBe(1);
  });

  it('validates email and required address fields', () => {
    fillValidShipping();
    component.shippingForm.email = 'not-an-email';
    expect(component.validateShipping()).toBeFalse();
    fillValidShipping();
    component.shippingForm.postalCode = '';
    expect(component.validateShipping()).toBeFalse();
    fillValidShipping();
    component.shippingForm.line1 = 'abc';
    expect(component.validateShipping()).toBeFalse();
    fillValidShipping();
    expect(component.validateShipping()).toBeTrue();
  });

  it('recalculates totals when the shipping method changes', () => {
    expect(component.totals.total).toBe(120);
    component.onShippingMethodChange('express');
    expect(component.totals.shipping).toBe(15);
    expect(component.totals.total).toBe(125);
    component.onShippingMethodChange('standard');
    expect(component.totals.total).toBe(120);
  });

  it('applies a valid coupon and recalculates totals', () => {
    couponClient.validate.and.returnValue(
      of({
        success: true,
        data: { valid: true, code: 'SAVE10', message: null, discountType: 'fixed', discountValue: 10, discountAmount: 10 },
      })
    );
    component.couponInput = 'SAVE10';
    component.applyCoupon();

    expect(couponClient.validate).toHaveBeenCalledWith('SAVE10', 100);
    expect(component.discountAmount).toBe(10);
    // taxable 90, tax 9, shipping 10 => 109
    expect(component.totals.tax).toBe(9);
    expect(component.totals.total).toBe(109);

    component.removeCoupon();
    expect(component.coupon).toBeNull();
    expect(component.totals.total).toBe(120);
  });

  it('shows an inline error for an invalid coupon', () => {
    couponClient.validate.and.returnValue(
      of({ success: true, data: { valid: false, code: 'BAD', message: 'Coupon expired', discountType: 'fixed', discountValue: 0, discountAmount: 0 } })
    );
    component.couponInput = 'BAD';
    component.applyCoupon();
    expect(component.coupon).toBeNull();
    expect(component.couponError).toBe('Coupon expired');
    expect(component.discountAmount).toBe(0);
  });

  it('requires the terms checkbox before an order can be placed', () => {
    fillValidShipping();
    component.nextStep();
    component.nextStep();
    expect(component.currentStep).toBe(3);
    expect(component.canPlaceOrder).toBeFalse();
    expect(component.placeOrderDisabledReason).toContain('agree');

    component.termsAgreed = true;
    expect(component.canPlaceOrder).toBeTrue();
    expect(component.placeOrderDisabledReason).toBeNull();
  });

  it('does not submit before agreeing to the terms', () => {
    fillValidShipping();
    component.currentStep = 3;
    component.termsAgreed = false;
    component.submitOrder();
    expect(orderService.createOrder).not.toHaveBeenCalled();
    expect(notification.showError).toHaveBeenCalled();
  });

  it('submits the order with a stable idempotency key and redirects to success', () => {
    fillValidShipping();
    component.currentStep = 3;
    component.termsAgreed = true;
    const key = component.idempotencyKey;

    component.submitOrder();

    const dto: CreateOrderDto = orderService.createOrder.calls.mostRecent().args[0];
    expect(dto).toEqual(
      jasmine.objectContaining({
        shippingAddress: '12 Nile Street',
        city: 'Cairo',
        country: 'Egypt',
        postalCode: '11511',
        paymentMethod: 'cod',
        shippingMethod: 'standard',
        idempotencyKey: key,
      })
    );
    expect(cartService.clearCart).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/order-success'], {
      queryParams: jasmine.objectContaining({
        orderNumber: 'ORD-000042',
        orderId: 42,
        email: 'mona@example.com',
        method: 'standard',
      }),
    });
    expect(component.isSubmitting).toBeFalse();
  });

  it('keeps the same idempotency key when retrying after a failure', () => {
    fillValidShipping();
    component.currentStep = 3;
    component.termsAgreed = true;
    const key = component.idempotencyKey;

    orderService.createOrder.and.returnValue(throwError(() => new Error('Card on delivery is unavailable right now.')));
    component.submitOrder();
    expect(component.isSubmitting).toBeFalse();
    expect(component.submitError).toBe('Card on delivery is unavailable right now.');
    expect(router.navigate).not.toHaveBeenCalled();
    expect(cartService.clearCart).not.toHaveBeenCalled();

    orderService.createOrder.and.returnValue(of(77));
    component.submitOrder();

    const firstKey = orderService.createOrder.calls.argsFor(0)[0].idempotencyKey;
    const secondKey = orderService.createOrder.calls.argsFor(1)[0].idempotencyKey;
    expect(firstKey).toBe(key);
    expect(secondKey).toBe(key);
    expect(component.idempotencyKey).toBe(key);
    expect(router.navigate).toHaveBeenCalled();
  });

  it('saves the shipping address when requested after a successful order', () => {
    fillValidShipping();
    component.currentStep = 3;
    component.termsAgreed = true;
    component.saveAddress = true;
    component.submitOrder();
    expect(addressClient.create).toHaveBeenCalledWith(
      jasmine.objectContaining({ label: 'Shipping', line1: '12 Nile Street', city: 'Cairo', country: 'Egypt', postalCode: '11511' })
    );
  });

  it('explains why the place order button is disabled', () => {
    expect(component.placeOrderDisabledReason).toContain('previous steps');
    component.currentStep = 3;
    component.termsAgreed = true;
    items$.next([{ ...cartItem, isAvailable: false }]);
    expect(component.canPlaceOrder).toBeFalse();
    expect(component.placeOrderDisabledReason).toContain('unavailable');
  });
});
