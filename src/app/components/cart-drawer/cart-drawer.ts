import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { CartService, CartItem, CartTotals } from '../../services/cart';

@Component({
  selector: 'app-cart-drawer',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './cart-drawer.html',
  styleUrls: ['./cart-drawer.css'],
})
export class CartDrawerComponent implements OnInit, OnDestroy {
  @ViewChild('closeBtn') closeBtn?: ElementRef<HTMLButtonElement>;

  isOpen = false;
  cartItems: CartItem[] = [];
  totals: CartTotals = { subtotal: 0, tax: 0, shipping: 0, total: 0, currency: 'USD' };

  private destroy$ = new Subject<void>();
  private lastFocused: HTMLElement | null = null;

  constructor(private cartService: CartService, public router: Router) {}

  ngOnInit(): void {
    this.cartService.cartOpen$.pipe(takeUntil(this.destroy$)).subscribe(open => {
      this.isOpen = open;
      this.toggleBodyScroll(open);
      if (open) {
        this.lastFocused = document.activeElement as HTMLElement | null;
        setTimeout(() => this.closeBtn?.nativeElement.focus());
      } else if (this.lastFocused) {
        this.lastFocused.focus?.();
        this.lastFocused = null;
      }
    });

    this.cartService.cartItems$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.cartItems = items;
    });

    this.cartService.cartTotals$.pipe(takeUntil(this.destroy$)).subscribe(totals => {
      this.totals = totals;
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.toggleBodyScroll(false);
  }

  private toggleBodyScroll(lock: boolean): void {
    document.body.style.overflow = lock ? 'hidden' : '';
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen) this.closeDrawer();
  }

  closeDrawer(): void {
    this.cartService.closeCart();
  }

  canDecrement(item: CartItem): boolean {
    return item.quantity > 1;
  }

  canIncrement(item: CartItem): boolean {
    return item.stock > 0 ? item.quantity < item.stock : true;
  }

  updateQuantity(itemId: number, quantity: number): void {
    if (!itemId) return;
    this.cartService.updateQuantity(itemId, quantity);
  }

  removeItem(itemId: number): void {
    this.cartService.removeFromCart(itemId);
  }

  goToProduct(item: CartItem): void {
    this.closeDrawer();
    this.router.navigate(['/products', item.productId]);
  }

  checkout(): void {
    this.closeDrawer();
    this.router.navigate(['/checkout']);
  }

  viewCart(): void {
    this.closeDrawer();
    this.router.navigate(['/cart']);
  }

  continueShopping(): void {
    this.closeDrawer();
    this.router.navigate(['/products']);
  }

  trackById(_index: number, item: CartItem): number {
    return item.id;
  }
}
