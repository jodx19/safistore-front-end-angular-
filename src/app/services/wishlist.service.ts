import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';
import { WishlistClient, WishlistItemDto } from '../api-client/api-client';

export type WishlistItem = WishlistItemDto;

/**
 * Wishlist service.
 * Signed-in customers sync with `/api/v1/wishlist`; guests are asked to sign in.
 * A localStorage copy is kept as a read-through cache for fast paint.
 */
@Injectable({
  providedIn: 'root',
})
export class WishlistService {
  private STORAGE_KEY = 'safi_wishlist';

  private wishlistItems = new BehaviorSubject<WishlistItem[]>([]);
  public wishlistItems$ = this.wishlistItems.asObservable();

  private isLoading = new BehaviorSubject<boolean>(false);
  public isLoading$ = this.isLoading.asObservable();

  constructor(
    private authService: AuthService,
    private notificationService: NotificationService,
    private wishlistClient: WishlistClient,
    private router: Router
  ) {
    this.restoreFromStorage();
    this.authService.currentUser$.subscribe(user => {
      if (user) {
        this.loadFromServer();
      } else {
        this.wishlistItems.next([]);
      }
    });
  }

  private restoreFromStorage(): void {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          this.wishlistItems.next(parsed);
        }
      }
    } catch {
      this.wishlistItems.next([]);
    }
  }

  private cache(items: WishlistItem[]): void {
    this.wishlistItems.next(items);
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* storage unavailable — ignore */
    }
  }

  loadFromServer(): void {
    if (!this.authService.isLoggedIn()) return;
    this.isLoading.next(true);
    this.wishlistClient.getAll().subscribe({
      next: (res) => {
        this.cache(res?.data ?? []);
        this.isLoading.next(false);
      },
      error: () => this.isLoading.next(false),
    });
  }

  addToWishlist(product: any): Observable<boolean> {
    const productId = Number(product?.id ?? product?.productId);
    if (!productId || productId <= 0) {
      this.notificationService.showError('Invalid product.');
      return of(false);
    }

    if (!this.authService.isLoggedIn()) {
      this.notificationService.showWarning('Please log in to save items to your wishlist.');
      this.router.navigate(['/auth/login']);
      return of(false);
    }

    if (this.isInWishlist(productId)) {
      return of(true);
    }

    return this.wishlistClient.add(productId).pipe(
      tap((res) => {
        if (res?.success) {
          const title = res.data?.productTitle || product?.title || product?.name || 'Product';
          this.notificationService.showSuccess(`${title} added to wishlist`);
          this.loadFromServer();
        }
      }),
      map(res => res?.success ?? false),
      catchError(() => of(false))
    );
  }

  removeFromWishlist(productId: number): Observable<boolean> {
    if (!productId) return of(false);

    if (!this.authService.isLoggedIn()) {
      const next = this.wishlistItems.value.filter(i => i.productId !== productId);
      this.cache(next);
      return of(true);
    }

    return this.wishlistClient.remove(productId).pipe(
      tap((res) => {
        if (res?.success) {
          this.cache(this.wishlistItems.value.filter(i => i.productId !== productId));
          this.notificationService.showSuccess('Item removed from wishlist');
        }
      }),
      map(res => res?.success ?? false),
      catchError(() => of(false))
    );
  }

  toggleWishlist(product: any): Observable<boolean> {
    const productId = Number(product?.id ?? product?.productId);
    if (this.isInWishlist(productId)) {
      return this.removeFromWishlist(productId);
    }
    return this.addToWishlist(product);
  }

  isInWishlist(productId: number): boolean {
    return this.wishlistItems.value.some(item => item.productId === productId);
  }

  getWishlistItems(): WishlistItem[] {
    return this.wishlistItems.value;
  }

  getWishlistCount(): number {
    return this.wishlistItems.value.length;
  }
}
