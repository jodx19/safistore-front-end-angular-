import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';
import {
  ApiResponse,
  CartClient,
  CartDto,
  CartItemDto,
} from '../api-client/api-client';

export interface CartItem {
  id: number;
  productId: number;
  productTitle: string;
  productImage: string;
  sku?: string | null;
  quantity: number;
  stock: number;
  isAvailable: boolean;
  priceAtAddition: number;
  totalPrice: number;
  addedAt?: string;
  /** Alias for templates using `item.image` */
  image?: string;
  /** Alias for templates using `item.name` */
  name?: string;
  /** Alias for templates using `item.price` (unit price) */
  price?: number;
}

export interface CartTotals {
  subtotal: number;
  tax: number;
  shipping: number;
  total: number;
  currency: string;
}

export type ShippingMethod = 'standard' | 'express';

export const TAX_RATE = 0.10;
export const STANDARD_SHIPPING = 10;
export const EXPRESS_SHIPPING = 15;

@Injectable({
  providedIn: 'root',
})
export class CartService {
  private cartItems = new BehaviorSubject<CartItem[]>([]);
  public cartItems$ = this.cartItems.asObservable();

  private cartTotals = new BehaviorSubject<CartTotals>({
    subtotal: 0,
    tax: 0,
    shipping: 0,
    total: 0,
    currency: 'USD',
  });
  public cartTotals$ = this.cartTotals.asObservable();

  private cartTotal = new BehaviorSubject<number>(0);
  public cartTotal$ = this.cartTotal.asObservable();

  private loadingSubject = new BehaviorSubject<boolean>(false);
  public isLoading$ = this.loadingSubject.asObservable();

  private cartOpen = new BehaviorSubject<boolean>(false);
  public cartOpen$ = this.cartOpen.asObservable();

  public cartCount$ = this.cartItems.pipe(
    map(items => items.reduce((sum, item) => sum + item.quantity, 0))
  );

  constructor(
    private cartClient: CartClient,
    private authService: AuthService,
    private router: Router,
    private notificationService: NotificationService
  ) {
    this.authService.currentUser$.subscribe((user) => {
      if (user) {
        this.reloadCart();
      } else {
        this.resetState();
      }
    });
  }

  private resetState(): void {
    this.cartItems.next([]);
    this.cartTotals.next({ subtotal: 0, tax: 0, shipping: 0, total: 0, currency: 'USD' });
    this.cartTotal.next(0);
    this.cartOpen.next(false);
  }

  private mapItem(item: CartItemDto): CartItem {
    return {
      id: item.id,
      productId: item.productId,
      productTitle: item.productTitle,
      productImage: item.productImage,
      sku: item.sku,
      quantity: item.quantity,
      stock: item.stock,
      isAvailable: item.isAvailable,
      priceAtAddition: item.priceAtAddition,
      totalPrice: item.totalPrice,
      addedAt: item.addedAt,
      image: item.productImage,
      name: item.productTitle,
      price: item.priceAtAddition,
    };
  }

  private applyCart(cart: CartDto): void {
    const items = (cart.items ?? []).map(i => this.mapItem(i));
    this.cartItems.next(items);
    const totals: CartTotals = {
      subtotal: Number(cart.subtotal ?? 0),
      tax: Number(cart.tax ?? 0),
      shipping: Number(cart.shipping ?? 0),
      total: Number(cart.total ?? 0),
      currency: cart.currency || 'USD',
    };
    this.cartTotals.next(totals);
    this.cartTotal.next(totals.total);
  }

  /** Load (or reload) the cart from the server. */
  reloadCart(): void {
    if (!this.authService.isAuthenticated()) {
      this.resetState();
      return;
    }

    this.loadingSubject.next(true);
    this.cartClient.getCart().subscribe({
      next: (response) => {
        if (response?.success && response.data) {
          this.applyCart(response.data);
        }
        this.loadingSubject.next(false);
      },
      error: () => {
        this.loadingSubject.next(false);
      },
    });
  }

  /**
   * Adds a product to the cart. Guests are redirected to login.
   * @returns Observable<boolean> true when the item was added.
   */
  addToCart(product: any, quantity: number = 1): Observable<boolean> {
    if (!this.authService.isLoggedIn()) {
      this.notificationService.showWarning('Please log in to add items to cart.');
      this.router.navigate(['/auth/login']);
      return of(false);
    }

    const productId = Number(product?.id);
    if (!productId || productId <= 0) {
      this.notificationService.showError('Invalid product.');
      return of(false);
    }

    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    this.loadingSubject.next(true);

    return this.cartClient.addItem({ productId, quantity: qty }).pipe(
      tap({
        next: (response: ApiResponse<CartItemDto>) => {
          if (response?.success) {
            this.reloadCart();
            this.notificationService.showSuccess(
              `${product?.title || product?.name || 'Product'} added to cart`
            );
          }
        },
        error: () => this.loadingSubject.next(false),
        complete: () => this.loadingSubject.next(false),
      }),
      map((response) => response?.success ?? false),
      catchError(() => of(false))
    );
  }

  removeFromCart(cartItemId: number): void {
    if (!cartItemId) return;
    this.loadingSubject.next(true);
    this.cartClient.removeItem(cartItemId).subscribe({
      next: (response) => {
        if (response?.success) {
          this.reloadCart();
          this.notificationService.showSuccess('Item removed from cart');
        }
        this.loadingSubject.next(false);
      },
      error: () => this.loadingSubject.next(false),
    });
  }

  updateQuantity(cartItemId: number, quantity: number): void {
    const qty = Math.floor(Number(quantity) || 0);
    if (qty <= 0) {
      this.removeFromCart(cartItemId);
      return;
    }

    const item = this.cartItems.value.find(i => i.id === cartItemId);
    if (item && item.stock > 0 && qty > item.stock) {
      this.notificationService.showWarning(`Only ${item.stock} unit(s) available`);
      return;
    }

    this.loadingSubject.next(true);
    this.cartClient.updateItem(cartItemId, { quantity: qty }).subscribe({
      next: (response) => {
        if (response?.success) {
          this.reloadCart();
        }
        this.loadingSubject.next(false);
      },
      error: () => this.loadingSubject.next(false),
    });
  }

  clearCart(): void {
    this.loadingSubject.next(true);
    this.cartClient.clearCart().subscribe({
      next: (response) => {
        if (response?.success) {
          this.resetState();
          this.notificationService.showSuccess('Cart cleared');
        }
        this.loadingSubject.next(false);
      },
      error: () => this.loadingSubject.next(false),
    });
  }

  // ---------- Drawer state ----------

  openCart(): void {
    this.cartOpen.next(true);
  }

  closeCart(): void {
    this.cartOpen.next(false);
  }

  toggleCart(): void {
    this.cartOpen.next(!this.cartOpen.value);
  }

  get isCartOpen(): boolean {
    return this.cartOpen.value;
  }

  get isLoading(): boolean {
    return this.loadingSubject.value;
  }

  // ---------- Selectors ----------

  getCartItems(): CartItem[] {
    return this.cartItems.value;
  }

  getCartCount(): number {
    return this.cartItems.value.reduce((s, i) => s + i.quantity, 0);
  }

  /** Latest server totals (standard shipping). */
  get serverTotals(): CartTotals {
    return this.cartTotals.value;
  }

  /**
   * Client-side mirror of `PricingRules.Totals` for showing estimates before
   * the server confirms the order. Tax is 10% of the discounted subtotal.
   */
  estimateTotals(shippingMethod: ShippingMethod = 'standard', discountAmount = 0): CartTotals {
    const subtotal = round2(this.cartTotals.value.subtotal);
    const discount = Math.min(round2(discountAmount), subtotal);
    const taxable = subtotal - discount;
    const tax = round2(taxable * TAX_RATE);
    const shipping = subtotal <= 0 ? 0 : (shippingMethod === 'express' ? EXPRESS_SHIPPING : STANDARD_SHIPPING);
    const total = round2(taxable + tax + shipping);
    return { subtotal, tax, shipping, total, currency: this.cartTotals.value.currency };
  }

  getCartTotal(): { subtotal: number; shipping: number; tax: number; total: number } {
    const totals = this.cartTotals.value;
    if (totals.subtotal > 0 || this.cartItems.value.length === 0) {
      return {
        subtotal: totals.subtotal,
        shipping: totals.shipping,
        tax: totals.tax,
        total: totals.total,
      };
    }
    // Fallback if only items exist (e.g. optimistic state)
    const subtotal = round2(this.cartItems.value.reduce((s, i) => s + i.priceAtAddition * i.quantity, 0));
    const tax = round2(subtotal * TAX_RATE);
    const shipping = subtotal > 0 ? STANDARD_SHIPPING : 0;
    return { subtotal, shipping, tax, total: round2(subtotal + tax + shipping) };
  }
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
