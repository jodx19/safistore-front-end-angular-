import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { NotificationService } from '../../services/notification.service';
import { CartService, CartItem, CartTotals, ShippingMethod } from '../../services/cart';
import { OrderService } from '../../services/order.service';
import { AuthService } from '../../services/auth.service';
import { AddressClient, AddressDto, CouponClient, CouponValidationDto } from '../../api-client/api-client';

type CheckoutStep = 1 | 2 | 3;

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './checkout.html',
  styleUrls: ['./checkout.css'],
})
export class CheckoutComponent implements OnInit, OnDestroy {
  currentStep: CheckoutStep = 1;
  readonly steps: { num: CheckoutStep; title: string; hint: string }[] = [
    { num: 1, title: 'Shipping', hint: 'Address' },
    { num: 2, title: 'Delivery & Payment', hint: 'Method' },
    { num: 3, title: 'Review', hint: 'Confirm' },
  ];

  shippingForm = {
    fullName: '',
    email: '',
    phone: '',
    line1: '',
    city: '',
    postalCode: '',
    country: '',
  };

  readonly shippingMethods: { value: ShippingMethod; label: string; estimate: string; price: number }[] = [
    { value: 'standard', label: 'Standard delivery', estimate: '3–5 business days', price: 10 },
    { value: 'express', label: 'Express delivery', estimate: '1–2 business days', price: 15 },
  ];
  readonly paymentMethods = [
    { value: 'cod', label: 'Cash on delivery', description: 'Pay in cash when your order arrives.' },
    { value: 'card_on_delivery', label: 'Card on delivery', description: 'Pay by card to the courier. No card details are collected online.' },
  ];

  shippingMethod: ShippingMethod = 'standard';
  paymentMethod = 'cod';
  termsAgreed = false;
  saveAddress = false;

  addresses: AddressDto[] = [];
  selectedAddressId: number | null = null;

  couponInput = '';
  coupon: CouponValidationDto | null = null;
  couponError = '';
  applyingCoupon = false;
  /** When a coupon was validated against a different subtotal, re-validate. */
  private couponSubtotal = 0;

  cartItems: CartItem[] = [];
  totals: CartTotals = { subtotal: 0, tax: 0, shipping: 0, total: 0, currency: 'USD' };

  loadingCart = true;
  isSubmitting = false;
  submitError = '';
  idempotencyKey = '';

  private destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private notificationService: NotificationService,
    private cartService: CartService,
    private orderService: OrderService,
    private authService: AuthService,
    private addressClient: AddressClient,
    private couponClient: CouponClient
  ) {}

  ngOnInit(): void {
    this.idempotencyKey = this.newIdempotencyKey();

    this.cartService.isLoading$.pipe(takeUntil(this.destroy$)).subscribe(loading => {
      this.loadingCart = loading;
    });

    this.cartService.cartItems$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.cartItems = items;
      if (items.length > 0) this.loadingCart = false;
      this.recalcTotals();
      if (items.length === 0) {
        this.coupon = null;
        this.couponError = '';
      } else if (this.coupon && this.couponSubtotal !== this.totals.subtotal) {
        // Cart changed after applying coupon — re-check it against the new subtotal.
        this.revalidateCoupon();
      }
    });

    this.cartService.cartTotals$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.recalcTotals();
    });

    const user = this.authService.getCurrentUser();
    if (user) {
      this.shippingForm.fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
      this.shippingForm.email = user.email || '';
    }

    this.addressClient
      .getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.addresses = res?.data ?? [];
          if (this.addresses.length > 0 && !this.shippingForm.line1) {
            const preferred = this.addresses.find(a => a.isDefault) ?? this.addresses[0];
            this.applyAddress(preferred);
          }
        },
        error: () => {
          this.addresses = [];
        },
      });

    this.cartService.reloadCart();
    // If the cart was already loaded and nothing is in flight, show its state immediately.
    if (!this.cartService.isLoading && this.cartService.getCartItems().length > 0) {
      this.loadingCart = false;
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ------------------------------------------------------------------ Steps

  get progress(): number {
    return (this.currentStep / this.steps.length) * 100;
  }

  goToStep(step: CheckoutStep): void {
    if (step === this.currentStep) return;
    if (step > this.currentStep) {
      if (this.currentStep === 1 && !this.validateShipping()) return;
      if (this.currentStep === 2 && !this.validatePayment()) return;
    }
    this.currentStep = step;
    this.scrollTop();
  }

  nextStep(): void {
    if (this.currentStep === 1 && !this.validateShipping()) return;
    if (this.currentStep === 2 && !this.validatePayment()) return;
    if (this.currentStep < 3) {
      this.currentStep = (this.currentStep + 1) as CheckoutStep;
      this.scrollTop();
    }
  }

  prevStep(): void {
    if (this.currentStep > 1) {
      this.currentStep = (this.currentStep - 1) as CheckoutStep;
      this.scrollTop();
    }
  }

  private scrollTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  validateShipping(): boolean {
    const f = this.shippingForm;
    if (!f.fullName.trim()) {
      this.notificationService.showError('Please enter the recipient name.');
      return false;
    }
    if (!f.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) {
      this.notificationService.showError('Please enter a valid email address.');
      return false;
    }
    if (f.line1.trim().length < 5) {
      this.notificationService.showError('Please enter a street address (at least 5 characters).');
      return false;
    }
    if (!f.city.trim() || !f.postalCode.trim() || !f.country.trim()) {
      this.notificationService.showError('Please complete the city, postal code and country.');
      return false;
    }
    return true;
  }

  validatePayment(): boolean {
    if (!this.paymentMethod) {
      this.notificationService.showError('Please choose a payment method.');
      return false;
    }
    if (!this.shippingMethod) {
      this.notificationService.showError('Please choose a delivery method.');
      return false;
    }
    return true;
  }

  // --------------------------------------------------------------- Addresses

  applyAddress(address: AddressDto): void {
    this.selectedAddressId = address.id;
    this.shippingForm.fullName = address.fullName;
    this.shippingForm.phone = address.phoneNumber ?? '';
    this.shippingForm.line1 = address.line1;
    this.shippingForm.city = address.city;
    this.shippingForm.postalCode = address.postalCode;
    this.shippingForm.country = address.country;
  }

  onAddressSelect(): void {
    const found = this.addresses.find(a => a.id === this.selectedAddressId);
    if (found) this.applyAddress(found);
  }

  private saveAddressIfRequested(): void {
    if (!this.saveAddress) return;
    const f = this.shippingForm;
    this.addressClient
      .create({
        label: 'Shipping',
        fullName: f.fullName.trim(),
        phoneNumber: f.phone.trim() || undefined,
        line1: f.line1.trim(),
        city: f.city.trim(),
        country: f.country.trim(),
        postalCode: f.postalCode.trim(),
        isDefault: this.addresses.length === 0,
      })
      .subscribe({
        next: () => this.notificationService.showSuccess('Address saved to your address book.'),
        error: () => {
          /* interceptor shows the error; checkout continues */
        },
      });
  }

  // ----------------------------------------------------------------- Coupon

  get discountAmount(): number {
    return this.coupon?.valid ? Math.min(Number(this.coupon.discountAmount) || 0, this.totals.subtotal) : 0;
  }

  applyCoupon(): void {
    const code = this.couponInput.trim();
    if (!code) {
      this.couponError = 'Enter a coupon code.';
      return;
    }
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
          this.recalcTotals();
        } else {
          this.coupon = null;
          this.couponError = result?.message || res?.message || 'This coupon code is not valid.';
          this.recalcTotals();
        }
      },
      error: err => {
        this.applyingCoupon = false;
        this.coupon = null;
        this.couponError = err?.error?.error?.message || err?.error?.message || 'Could not validate this coupon.';
        this.recalcTotals();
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
        this.recalcTotals();
      },
      error: () => {
        this.coupon = null;
        this.couponError = `Coupon ${code} could not be re-validated and was removed.`;
        this.recalcTotals();
      },
    });
  }

  removeCoupon(): void {
    this.coupon = null;
    this.couponError = '';
    this.couponInput = '';
    this.recalcTotals();
  }

  // ----------------------------------------------------------------- Totals

  recalcTotals(): void {
    this.totals = this.cartService.estimateTotals(this.shippingMethod, this.discountAmount);
  }

  onShippingMethodChange(method: ShippingMethod): void {
    this.shippingMethod = method;
    this.recalcTotals();
  }

  get selectedShippingLabel(): string {
    return this.shippingMethods.find(m => m.value === this.shippingMethod)?.label ?? '';
  }

  get selectedPaymentLabel(): string {
    return this.paymentMethods.find(m => m.value === this.paymentMethod)?.label ?? '';
  }

  // ------------------------------------------------------------------ Order

  get canPlaceOrder(): boolean {
    return (
      this.currentStep === 3 &&
      this.termsAgreed &&
      !this.isSubmitting &&
      this.cartItems.length > 0 &&
      this.cartItems.every(i => i.isAvailable)
    );
  }

  /** Tooltip explaining why the Place Order button is disabled (null when enabled). */
  get placeOrderDisabledReason(): string | null {
    if (this.isSubmitting) return 'Your order is being placed…';
    if (this.currentStep !== 3) return 'Complete the previous steps to review your order';
    if (!this.termsAgreed) return 'Please agree to the terms of sale';
    if (this.cartItems.length === 0) return 'Your cart is empty';
    if (!this.cartItems.every(i => i.isAvailable)) return 'Some items in your cart are unavailable';
    return null;
  }

  submitOrder(): void {
    if (this.isSubmitting) return;

    if (this.cartItems.length === 0) {
      this.notificationService.showError('Your cart is empty.');
      return;
    }
    if (this.currentStep !== 3) {
      return;
    }
    if (!this.validateShipping() || !this.validatePayment()) return;
    if (!this.termsAgreed) {
      this.notificationService.showError('Please agree to the terms and conditions.');
      return;
    }

    this.isSubmitting = true;
    this.submitError = '';
    const f = this.shippingForm;

    this.orderService
      .createOrder({
        shippingAddress: f.line1.trim(),
        city: f.city.trim(),
        country: f.country.trim(),
        postalCode: f.postalCode.trim(),
        paymentMethod: this.paymentMethod,
        shippingMethod: this.shippingMethod,
        couponCode: this.coupon?.valid ? this.coupon.code : undefined,
        idempotencyKey: this.idempotencyKey,
      })
      .subscribe({
        next: orderId => {
          this.isSubmitting = false;
          this.saveAddressIfRequested();
          const orderNumber = `ORD-${String(orderId).padStart(6, '0')}`;
          this.cartService.clearCart();
          this.router.navigate(['/order-success'], {
            queryParams: { orderNumber, email: f.email.trim(), orderId, method: this.shippingMethod },
          });
        },
        error: err => {
          this.isSubmitting = false;
          const message = err?.message || 'Failed to place order. Please try again.';
          this.submitError = message;
          this.notificationService.showError(message);
        },
      });
  }

  private newIdempotencyKey(): string {
    const c: any = typeof crypto !== 'undefined' ? crypto : null;
    if (c && typeof c.randomUUID === 'function') {
      return c.randomUUID();
    }
    if (c && typeof c.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      c.getRandomValues(bytes);
      return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    }
    return `order-${Date.now().toString(16)}`;
  }
}
