import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { CartComponent } from './cart';
import { CartItem, CartService, CartTotals, ShippingMethod, TAX_RATE, STANDARD_SHIPPING, EXPRESS_SHIPPING } from '../../services/cart';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { CouponClient, CouponValidationDto } from '../../api-client/api-client';

const item: CartItem = {
  id: 10,
  productId: 1,
  productTitle: 'Aurora Headphones',
  productImage: 'https://cdn.example/a.jpg',
  quantity: 2,
  stock: 5,
  isAvailable: true,
  priceAtAddition: 50,
  totalPrice: 100,
  image: 'https://cdn.example/a.jpg',
  name: 'Aurora Headphones',
  price: 50,
};

function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

describe('CartComponent', () => {
  let component: CartComponent;
  let fixture: ComponentFixture<CartComponent>;
  let items$: BehaviorSubject<CartItem[]>;
  let totals$: BehaviorSubject<CartTotals>;
  let loading$: BehaviorSubject<boolean>;
  let cartService: any;
  let couponClient: jasmine.SpyObj<CouponClient>;
  let notification: jasmine.SpyObj<NotificationService>;
  let router: Router;

  beforeEach(async () => {
    items$ = new BehaviorSubject<CartItem[]>([item]);
    totals$ = new BehaviorSubject<CartTotals>({ subtotal: 100, tax: 10, shipping: 10, total: 120, currency: 'USD' });
    loading$ = new BehaviorSubject<boolean>(false);

    cartService = {
      cartItems$: items$.asObservable(),
      cartTotals$: totals$.asObservable(),
      isLoading$: loading$.asObservable(),
      isLoading: false,
      getCartItems: () => items$.value,
      reloadCart: jasmine.createSpy('reloadCart'),
      updateQuantity: jasmine.createSpy('updateQuantity'),
      removeFromCart: jasmine.createSpy('removeFromCart'),
      estimateTotals: (method: ShippingMethod = 'standard', discount = 0): CartTotals => {
        const subtotal = round2(totals$.value.subtotal);
        const disc = Math.min(round2(discount), subtotal);
        const taxable = subtotal - disc;
        const tax = round2(taxable * TAX_RATE);
        const shipping = subtotal <= 0 ? 0 : method === 'express' ? EXPRESS_SHIPPING : STANDARD_SHIPPING;
        return { subtotal, tax, shipping, total: round2(taxable + tax + shipping), currency: 'USD' };
      },
    };

    couponClient = jasmine.createSpyObj('CouponClient', ['validate']);
    notification = jasmine.createSpyObj('NotificationService', ['showSuccess', 'showError', 'showWarning', 'showInfo']);

    await TestBed.configureTestingModule({
      imports: [CartComponent],
      providers: [
        provideRouter([]),
        { provide: CartService, useValue: cartService },
        { provide: AuthService, useValue: { isLoggedIn: () => true, isAuthenticated: () => true } },
        { provide: NotificationService, useValue: notification },
        { provide: CouponClient, useValue: couponClient },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(CartComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates and mirrors cart items and estimated totals', () => {
    expect(component).toBeTruthy();
    expect(cartService.reloadCart).toHaveBeenCalled();
    expect(component.cartItems.length).toBe(1);
    expect(component.totals.subtotal).toBe(100);
    expect(component.totals.tax).toBe(10);
    expect(component.totals.shipping).toBe(10);
    expect(component.totals.total).toBe(120);
  });

  it('applies a valid coupon and recalculates the discount before tax', () => {
    const coupon: CouponValidationDto = {
      valid: true,
      code: 'SAVE10',
      discountType: 'fixed',
      discountValue: 10,
      discountAmount: 10,
    };
    couponClient.validate.and.returnValue(of({ success: true, data: coupon }));
    component.couponInput = 'save10';

    component.applyCoupon();
    fixture.detectChanges();

    expect(couponClient.validate).toHaveBeenCalledWith('save10', 100);
    expect(component.coupon?.code).toBe('SAVE10');
    expect(component.discount).toBe(10);
    // taxable 90, tax 9, shipping 10 => 109
    expect(component.totals.tax).toBe(9);
    expect(component.totals.total).toBe(109);
    expect(component.couponInput).toBe('SAVE10');
    expect(notification.showSuccess).toHaveBeenCalled();
  });

  it('shows an inline error for an invalid coupon', () => {
    couponClient.validate.and.returnValue(
      of({
        success: true,
        data: { valid: false, code: 'BAD', message: 'Coupon has expired.', discountType: 'fixed', discountValue: 0, discountAmount: 0 },
      })
    );
    component.couponInput = 'BAD';
    component.applyCoupon();

    expect(component.coupon).toBeNull();
    expect(component.couponError).toBe('Coupon has expired.');
    expect(component.discount).toBe(0);
    expect(component.totals.total).toBe(120);
  });

  it('surfaces API errors when validating a coupon', () => {
    couponClient.validate.and.returnValue(throwError(() => ({ error: { error: { message: 'Coupon not found.' } } })));
    component.couponInput = 'NOPE';
    component.applyCoupon();
    expect(component.coupon).toBeNull();
    expect(component.couponError).toBe('Coupon not found.');
    expect(component.applyingCoupon).toBe(false);
  });

  it('removes an applied coupon and restores totals', () => {
    component.coupon = { valid: true, code: 'SAVE10', discountType: 'fixed', discountValue: 10, discountAmount: 10 };
    component.couponInput = 'SAVE10';
    component.calculateTotals();
    expect(component.totals.total).toBe(109);

    component.removeCoupon();
    expect(component.coupon).toBeNull();
    expect(component.couponInput).toBe('');
    expect(component.totals.total).toBe(120);
  });

  it('refuses to proceed to checkout with an empty cart', () => {
    items$.next([]);
    fixture.detectChanges();
    component.proceedToCheckout();
    expect(notification.showWarning).toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('navigates to checkout when the cart has items', () => {
    component.proceedToCheckout();
    expect(router.navigate).toHaveBeenCalledWith(['/checkout']);
  });

  it('delegates quantity updates and item removal to the cart service', () => {
    component.updateQuantity(10, 3);
    expect(cartService.updateQuantity).toHaveBeenCalledWith(10, 3);
    component.removeItem(10);
    expect(cartService.removeFromCart).toHaveBeenCalledWith(10);
  });

  it('respects stock when deciding whether quantity can be incremented', () => {
    expect(component.canIncrement(item)).toBeTrue();
    expect(component.canIncrement({ ...item, quantity: 5, stock: 5 })).toBeFalse();
    expect(component.canIncrement({ ...item, quantity: 5, stock: 0 })).toBeTrue();
  });
});
