import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { CartService, CartItem } from './cart';
import { AuthService, CurrentUser } from './auth.service';
import { NotificationService } from './notification.service';
import { CartClient, CartDto, CartItemDto } from '../api-client/api-client';

const mockUser: CurrentUser = {
  userId: '1',
  email: 'test@example.com',
  firstName: 'Test',
  lastName: 'User',
  role: 'Customer',
};

const cartItemDto: CartItemDto = {
  id: 10,
  productId: 1,
  productTitle: 'Test Product',
  productImage: 'test.jpg',
  sku: 'SKU-1',
  quantity: 2,
  stock: 10,
  isAvailable: true,
  priceAtAddition: 50,
  totalPrice: 100,
};

function cartDto(items: CartItemDto[], subtotal: number): CartDto {
  return { items, subtotal, tax: +(subtotal * 0.1).toFixed(2), shipping: subtotal > 0 ? 10 : 0, total: +(subtotal * 1.1 + (subtotal > 0 ? 10 : 0)).toFixed(2), currency: 'USD' };
}

describe('CartService', () => {
  let service: CartService;
  let cartClient: jasmine.SpyObj<CartClient>;
  let authService: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;
  let notification: jasmine.SpyObj<NotificationService>;
  let currentUser$: BehaviorSubject<CurrentUser | null>;

  function setup(initialCart: CartDto = cartDto([cartItemDto], 100)): void {
    currentUser$ = new BehaviorSubject<CurrentUser | null>(mockUser);
    cartClient = jasmine.createSpyObj('CartClient', [
      'getCart',
      'addItem',
      'updateItem',
      'removeItem',
      'clearCart',
    ]);
    cartClient.getCart.and.returnValue(of({ success: true, data: initialCart }));
    cartClient.addItem.and.returnValue(of({ success: true, data: cartItemDto }));
    cartClient.updateItem.and.returnValue(of({ success: true, data: cartItemDto }));
    cartClient.removeItem.and.returnValue(of({ success: true, data: true }));
    cartClient.clearCart.and.returnValue(of({ success: true, data: true }));

    authService = jasmine.createSpyObj('AuthService', ['isLoggedIn', 'isAuthenticated', 'getCurrentUser'], {
      currentUser$: currentUser$.asObservable(),
    });
    authService.isLoggedIn.and.returnValue(true);
    authService.isAuthenticated.and.returnValue(true);
    authService.getCurrentUser.and.returnValue(mockUser);

    router = jasmine.createSpyObj('Router', ['navigate']);
    notification = jasmine.createSpyObj('NotificationService', ['showSuccess', 'showError', 'showWarning']);

    TestBed.configureTestingModule({
      providers: [
        CartService,
        { provide: CartClient, useValue: cartClient },
        { provide: AuthService, useValue: authService },
        { provide: Router, useValue: router },
        { provide: NotificationService, useValue: notification },
      ],
    });

    service = TestBed.inject(CartService);
  }

  afterEach(() => {
    localStorage.clear();
  });

  it('loads and maps the server cart on creation', () => {
    setup();
    expect(cartClient.getCart).toHaveBeenCalled();
    const items = service.getCartItems();
    expect(items.length).toBe(1);
    expect(items[0].productId).toBe(1);
    expect(items[0].productTitle).toBe('Test Product');
    expect(items[0].quantity).toBe(2);
    expect(items[0].image).toBe('test.jpg');
    expect(items[0].price).toBe(50);
    expect(service.getCartCount()).toBe(2);
    expect(service.serverTotals.total).toBe(120);
  });

  it('resets state when the user logs out', () => {
    setup();
    expect(service.getCartItems().length).toBe(1);
    currentUser$.next(null);
    expect(service.getCartItems().length).toBe(0);
    expect(service.getCartCount()).toBe(0);
  });

  it('redirects guests to login when adding to cart', () => {
    setup();
    authService.isLoggedIn.and.returnValue(false);
    let result: boolean | undefined;
    service.addToCart({ id: 1, title: 'Test' }, 1).subscribe(v => (result = v));
    expect(result).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/auth/login']);
    expect(cartClient.addItem).not.toHaveBeenCalled();
  });

  it('adds an item through the API and reloads the cart', () => {
    setup();
    let result: boolean | undefined;
    service.addToCart({ id: 1, title: 'Test Product' }, 3).subscribe(v => (result = v));
    expect(cartClient.addItem).toHaveBeenCalledWith({ productId: 1, quantity: 3 });
    expect(result).toBe(true);
    expect(notification.showSuccess).toHaveBeenCalled();
  });

  it('rejects invalid product ids without calling the API', () => {
    setup();
    let result: boolean | undefined;
    service.addToCart({ id: 0 }, 1).subscribe(v => (result = v));
    expect(result).toBe(false);
    expect(cartClient.addItem).not.toHaveBeenCalled();
  });

  it('removes an item through the API', () => {
    setup();
    service.removeFromCart(10);
    expect(cartClient.removeItem).toHaveBeenCalledWith(10);
    expect(notification.showSuccess).toHaveBeenCalledWith('Item removed from cart');
  });

  it('clamps updateQuantity above stock and removes at zero', () => {
    setup();
    service.updateQuantity(10, 99);
    expect(cartClient.updateItem).not.toHaveBeenCalled();
    expect(notification.showWarning).toHaveBeenCalled();

    service.updateQuantity(10, 0);
    expect(cartClient.removeItem).toHaveBeenCalledWith(10);
  });

  it('updates quantity within stock', () => {
    setup();
    service.updateQuantity(10, 4);
    expect(cartClient.updateItem).toHaveBeenCalledWith(10, { quantity: 4 });
  });

  it('clears the cart', () => {
    setup();
    service.clearCart();
    expect(cartClient.clearCart).toHaveBeenCalled();
    expect(service.getCartItems().length).toBe(0);
  });

  it('tracks drawer open state', () => {
    setup();
    expect(service.isCartOpen).toBe(false);
    service.openCart();
    expect(service.isCartOpen).toBe(true);
    service.toggleCart();
    expect(service.isCartOpen).toBe(false);
    service.toggleCart();
    expect(service.isCartOpen).toBe(true);
    service.closeCart();
    expect(service.isCartOpen).toBe(false);
  });

  describe('estimateTotals (mirrors backend PricingRules)', () => {
    it('returns zero totals for an empty cart', () => {
      setup(cartDto([], 0));
      const totals = service.estimateTotals('standard', 0);
      expect(totals).toEqual({ subtotal: 0, tax: 0, shipping: 0, total: 0, currency: 'USD' });
    });

    it('applies 10% tax and $10 standard shipping', () => {
      setup();
      const totals = service.estimateTotals('standard', 0);
      expect(totals.subtotal).toBe(100);
      expect(totals.tax).toBe(10);
      expect(totals.shipping).toBe(10);
      expect(totals.total).toBe(120);
    });

    it('uses $15 shipping for express', () => {
      setup();
      const totals = service.estimateTotals('express', 0);
      expect(totals.shipping).toBe(15);
      expect(totals.total).toBe(125);
    });

    it('applies the discount before tax and shipping', () => {
      setup();
      const totals = service.estimateTotals('standard', 20);
      expect(totals.tax).toBe(8);
      expect(totals.total).toBe(98);
    });

    it('caps the discount at the subtotal', () => {
      setup();
      const totals = service.estimateTotals('standard', 500);
      expect(totals.tax).toBe(0);
      expect(totals.total).toBe(10);
    });
  });
});
