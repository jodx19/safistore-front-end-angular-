import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { Product } from '../../services/product';
import { CartService } from '../../services/cart';
import { NotificationService } from '../../services/notification.service';
import { WishlistService, WishlistItem } from '../../services/wishlist.service';

@Component({
  selector: 'app-wishlist',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './wishlist.html',
  styleUrls: ['./wishlist.css'],
})
export class WishlistComponent implements OnInit, OnDestroy {
  @Input() compact = false;
  wishlistItems: WishlistItem[] = [];
  loading = false;
  private destroy$ = new Subject<void>();

  constructor(
    private wishlistService: WishlistService,
    private cartService: CartService,
    private notificationService: NotificationService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.wishlistService.wishlistItems$.pipe(takeUntil(this.destroy$)).subscribe(items => {
      this.wishlistItems = items;
    });
    this.wishlistService.isLoading$.pipe(takeUntil(this.destroy$)).subscribe(loading => {
      this.loading = loading;
    });
    this.wishlistService.loadFromServer();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  removeFromWishlist(productId: number): void {
    this.wishlistService.removeFromWishlist(productId).pipe(takeUntil(this.destroy$)).subscribe();
  }

  isInStock(item: WishlistItem): boolean {
    return Number(item.stock ?? 0) > 0;
  }

  addToCartFromWishlist(item: WishlistItem): void {
    if (!this.isInStock(item)) {
      this.notificationService.showWarning('This product is out of stock.');
      return;
    }
    const product: Product = {
      id: item.productId,
      title: item.productTitle,
      name: item.productTitle,
      description: '',
      price: item.price,
      comparePrice: item.comparePrice ?? undefined,
      image: item.productImage,
      thumbnail: item.productImage,
      imageUrl: item.productImage,
      images: item.productImage ? [item.productImage] : [],
      rating: 0,
      reviewCount: 0,
      stock: item.stock,
      inStock: item.stock > 0,
      category: '',
      categoryName: '',
      categoryId: 0,
      variants: [],
      isNew: false,
      isSale: !!item.comparePrice && item.comparePrice > item.price,
      isFeatured: false,
      createdAt: item.addedAt || '',
      updatedAt: item.addedAt || '',
    };

    this.cartService.addToCart(product, 1).subscribe();
  }

  viewProduct(productId: number): void {
    this.router.navigate(['/products', productId]);
  }

  navigateToProducts(): void {
    this.router.navigate(['/products']);
  }

  trackByProductId(_index: number, item: WishlistItem): number {
    return item.productId;
  }
}
