import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { CartService, CartItem, CartTotals } from '../../services/cart';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { CouponClient, CouponValidationDto } from '../../api-client/api-client';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './cart.html',
  styleUrls: ['./cart.css'],
})
export class CartComponent implements OnInit, OnDestroy {
  cartItems: CartItem[] = [];
  totals: CartTotals = { subtotal: 0, tax: 0, shipping: 0, total: 0, currency: 'USD' };
  loading = true;

  couponInput = '';
  coupon: CouponValidationDto | null = null;
  couponError = '';
  applyingCoupon = false;
  discount = 0;

  private destroy$ = new Subject<void>();

  constructor(
    private cartService: CartService,
    private authService: AuthService,
    private router: Router,
    private notificationService: NotificationService,
    private couponClient: CouponClient
  ) {}

  ngOnInit(): void {
    this.cartService.isLoading$.pipe(takeUntil(this.destroy$)).subscribe(loading => {
      this.loading = loading;
    });
    this.cartService.cartItems$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.cartItems = items;
      if (items.length > 0) this.loading = false;
      if (items.length === 0) {
        this.coupon = null;
        this.couponError = '';
      } else if (this.coupon && this.couponSubtotal !== this.totals.subtotal) {
        this.revalidateCoupon();
      }
      this.calculateTotals();
    });
    this.cartService.cartTotals$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.calculateTotals();
    });
    if (!this.cartService.isLoading && this.cartService.getCartItems().length > 0) {
      this.loading = false;
    }
    this.cartService.reloadCart();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private couponSubtotal = 0;

  calculateTotals(): void {
    const base = this.cartService.estimateTotals('standard', this.discount);
    this.totals = base;
    this.discount = this.coupon?.valid ? Math.min(Number(this.coupon.discountAmount) || 0, base.subtotal) : 0;
    this.totals = this.cartService.estimateTotals('standard', this.discount);
  }

  applyCoupon(): void {
    const code = this.couponInput.trim();
    if (!code) return;
    if (this.totals.subtotal <= 0) {
      this.couponError = 'Add items to your cart before applying a coupon.';
      return;
    }
    this.applyingCoupon = true;
    this.couponError = '';
    const subtotalAtRequest = this.totals.subtotal;
    this.couponClient.validate(code, subtotalAtRequest).subscribe({
      next: res => {
        this.applyingCoupon = false;
        const result = res?.data;
        if (result?.valid) {
          this.coupon = result;
          this.couponSubtotal = subtotalAtRequest;
          this.couponInput = result.code || code;
          this.calculateTotals();
          this.notificationService.showSuccess(`Coupon ${result.code} applied.`);
        } else {
          this.coupon = null;
          this.couponError = result?.message || 'This coupon code is not valid.';
          this.calculateTotals();
        }
      },
      error: err => {
        this.applyingCoupon = false;
        this.coupon = null;
        this.couponError = err?.error?.error?.message || err?.error?.message || 'Could not validate this coupon.';
        this.calculateTotals();
      },
    });
  }

  private revalidateCoupon(): void {
    if (!this.coupon) return;
    const code = this.coupon.code;
    const subtotal = this.totals.subtotal;
    this.couponClient.validate(code, subtotal).subscribe({
      next: res => {
        if (res?.data?.valid) {
          this.coupon = res.data;
          this.couponSubtotal = subtotal;
        } else {
          this.coupon = null;
          this.couponError = res?.data?.message || `Coupon ${code} is no longer valid for this cart.`;
        }
        this.calculateTotals();
      },
      error: () => {
        this.coupon = null;
        this.couponError = '';
        this.calculateTotals();
      },
    });
  }

  removeCoupon(): void {
    this.couponInput = '';
    this.coupon = null;
    this.couponError = '';
    this.calculateTotals();
  }

  canIncrement(item: CartItem): boolean {
    return item.stock > 0 ? item.quantity < item.stock : true;
  }

  updateQuantity(itemId: number, quantity: number): void {
    if (quantity > 0) {
      this.cartService.updateQuantity(itemId, quantity);
    }
  }

  removeItem(itemId: number): void {
    this.cartService.removeFromCart(itemId);
  }

  continueShopping(): void {
    this.router.navigate(['/products']);
  }

  proceedToCheckout(): void {
    if (!this.cartItems || this.cartItems.length === 0) {
      this.notificationService.showWarning('Your cart is empty. Add products before proceeding.');
      return;
    }
    if (!this.authService.isAuthenticated()) {
      this.notificationService.showError('Please log in to proceed to checkout.');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: '/checkout' } });
      return;
    }
    this.router.navigate(['/checkout']);
  }
}
