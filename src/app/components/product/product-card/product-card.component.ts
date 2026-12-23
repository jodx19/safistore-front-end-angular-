import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Product, ProductVariant } from '../../../services/product';
import { CartService } from '../../../services/cart';
import { WishlistService } from '../../../services/wishlist.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './product-card.component.html',
  styleUrls: ['./product-card.component.css'],
})
export class ProductCardComponent {
  @Input() product!: Product;
  @Input() showWishlist = true;
  @Input() showQuickView = true;
  @Input() compact = false;
  @Output() onWishlistToggle = new EventEmitter<Product>();
  @Output() onImageLoadError = new EventEmitter<number>();

  selectedVariant: ProductVariant | null = null;
  adding = false;

  constructor(
    private cartService: CartService,
    private wishlistService: WishlistService,
    private router: Router
  ) {}

  get primaryImage(): string {
    return this.product?.imageUrl || this.product?.images?.[0] || '';
  }

  get categoryName(): string {
    const c: any = this.product?.categoryName ?? this.product?.category;
    return typeof c === 'string' && c.trim() ? c : 'Product';
  }

  get hasVariants(): boolean {
    return (this.product?.variants?.length ?? 0) > 0;
  }

  get discountPercentage(): number {
    const compare = this.product?.comparePrice;
    if (compare && compare > this.product.price) {
      return Math.round(((compare - this.product.price) / compare) * 100);
    }
    return 0;
  }

  get isInWishlist(): boolean {
    return this.product ? this.wishlistService.isInWishlist(this.product.id) : false;
  }

  get availableStock(): number {
    if (this.selectedVariant) return this.selectedVariant.stock;
    const stock = Number(this.product?.stock ?? 0);
    return Math.max(0, stock);
  }

  get inStock(): boolean {
    if (this.product?.inStock === false) return false;
    if (this.selectedVariant) return this.selectedVariant.stock > 0;
    return this.availableStock > 0;
  }

  get stockStatus(): string {
    if (!this.inStock) return 'Out of stock';
    if (this.availableStock < 5) return `Only ${this.availableStock} left`;
    return 'In stock';
  }

  get stockStatusClass(): string {
    if (!this.inStock) return 'text-[#EF4444]';
    if (this.availableStock < 5) return 'text-[#F59E0B]';
    return 'text-[#10B981]';
  }

  selectVariant(variant: ProductVariant, event: Event): void {
    event.stopPropagation();
    this.selectedVariant = this.selectedVariant?.id === variant.id ? null : variant;
  }

  addToCart(event?: Event): void {
    event?.stopPropagation();
    if (!this.inStock || this.adding) return;
    this.adding = true;
    this.cartService.addToCart(this.product, 1).subscribe({
      next: (success) => {
        this.adding = false;
        if (success) {
          this.cartService.openCart();
        }
      },
      error: () => {
        this.adding = false;
      },
    });
  }

  toggleWishlist(event: Event): void {
    event.stopPropagation();
    this.wishlistService.toggleWishlist(this.product).subscribe({
      next: (success) => {
        if (success) this.onWishlistToggle.emit(this.product);
      },
    });
  }

  navigateToProduct(): void {
    this.router.navigate(['/products', this.product.id]);
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    this.onImageLoadError.emit(this.product.id);
    const label = this.product.title || this.categoryName;
    const category = this.categoryName;
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">' +
      '<rect fill="#0d1f3c" width="640" height="480"/>' +
      '<circle cx="320" cy="205" r="46" fill="rgba(108,79,246,0.16)"/>' +
      '<path d="M296 212l16-18 14 14 20-24 26 34h-76z" fill="none" stroke="#8b7bd8" stroke-width="3" stroke-linejoin="round"/>' +
      '<text fill="#cbd5e1" font-family="Inter,Arial,sans-serif" font-size="22" font-weight="600" text-anchor="middle" x="320" y="310">' +
      escapeXml(label.length > 34 ? label.slice(0, 32) + '…' : label) +
      '</text>' +
      '<text fill="#7c8aa5" font-family="Inter,Arial,sans-serif" font-size="15" text-anchor="middle" x="320" y="340">Image unavailable</text>' +
      '<text fill="#64748b" font-family="Inter,Arial,sans-serif" font-size="13" text-anchor="middle" x="320" y="366">' +
      escapeXml(category) +
      '</text>' +
      '</svg>';
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
