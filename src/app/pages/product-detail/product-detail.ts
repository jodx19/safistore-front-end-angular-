import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { CartService } from '../../services/cart';
import { NotificationService } from '../../services/notification.service';
import { AuthService } from '../../services/auth.service';
import { WishlistService } from '../../services/wishlist.service';
import { ButtonComponent } from '../../components/ui/button/button.component';
import { BadgeComponent } from '../../components/ui/badge/badge.component';
import { Product, ProductService, ProductVariant, normalizeProduct } from '../../services/product';
import { ReviewClient, ReviewDto, ReviewSummaryDto } from '../../api-client/api-client';
import { RevealDirective } from '../../shared/directives/reveal.directive';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, ButtonComponent, BadgeComponent, RevealDirective],
  templateUrl: './product-detail.html',
  styleUrls: ['./product-detail.css'],
})
export class ProductDetailComponent implements OnInit, OnDestroy {
  product: Product | null = null;
  loading = true;
  error = '';
  selectedImageIndex = 0;
  quantity = 1;
  reviews: ReviewDto[] = [];
  summary: ReviewSummaryDto | null = null;
  showReviewForm = false;
  newReview = { rating: 5, comment: '' };
  submittingReview = false;
  loadingReviews = false;
  selectedVariant: ProductVariant | null = null;
  adding = false;
  imageBroken = false;

  private destroy$ = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private cartService: CartService,
    private notificationService: NotificationService,
    private authService: AuthService,
    private wishlistService: WishlistService,
    private productService: ProductService,
    private reviewClient: ReviewClient
  ) {}

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe(params => {
      const raw = params.get('id');
      const id = Number(raw);
      if (raw && Number.isFinite(id) && id > 0) {
        this.loadProduct(id);
      } else {
        this.error = 'Invalid product id.';
        this.loading = false;
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadProduct(id: number): void {
    this.loading = true;
    this.error = '';
    this.product = null;
    this.selectedVariant = null;
    this.selectedImageIndex = 0;
    this.imageBroken = false;
    this.quantity = 1;
    this.reviews = [];
    this.summary = null;

    this.productService
      .getProductById(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: response => {
          const dto = response?.data;
          if (dto && dto.id) {
            this.product = normalizeProduct(dto);
            this.loadReviews(id);
          } else {
            this.error = 'Product not found.';
          }
          this.loading = false;
        },
        error: () => {
          this.error = 'We could not load this product. It may have been removed.';
          this.loading = false;
        },
      });
  }

  get images(): string[] {
    return this.product?.images?.length ? this.product.images : this.product?.imageUrl ? [this.product.imageUrl] : [];
  }

  get currentImage(): string {
    return this.images[this.selectedImageIndex] || this.images[0] || '';
  }

  selectImage(index: number): void {
    this.selectedImageIndex = index;
    this.imageBroken = false;
  }

  onImageError(): void {
    this.imageBroken = true;
  }

  get activeVariant(): ProductVariant | null {
    return this.selectedVariant;
  }

  get currentPrice(): number {
    return this.selectedVariant?.price ?? this.product?.price ?? 0;
  }

  get currentComparePrice(): number | null {
    const compare = this.product?.comparePrice;
    if (!this.selectedVariant && compare && compare > this.currentPrice) return compare;
    return null;
  }

  get availableStock(): number {
    if (this.selectedVariant) return Math.max(0, this.selectedVariant.stock);
    return Math.max(0, this.product?.stock ?? 0);
  }

  get inStock(): boolean {
    if (!this.product) return false;
    if (this.selectedVariant) return this.selectedVariant.stock > 0;
    return this.product.inStock !== false && this.availableStock > 0;
  }

  get stockLabel(): string {
    if (!this.inStock) return 'Out of Stock';
    if (this.availableStock < 5) return `Only ${this.availableStock} left`;
    return 'In Stock';
  }

  get currentSku(): string {
    return this.selectedVariant?.sku || this.product?.sku || '';
  }

  get discountPercentage(): number {
    const compare = this.currentComparePrice;
    if (compare && compare > this.currentPrice) {
      return Math.round(((compare - this.currentPrice) / compare) * 100);
    }
    return 0;
  }

  get isInWishlist(): boolean {
    return this.product ? this.wishlistService.isInWishlist(this.product.id) : false;
  }

  selectVariant(variant: ProductVariant): void {
    if (variant.stock <= 0) return;
    this.selectedVariant = this.selectedVariant?.id === variant.id ? null : variant;
    this.quantity = Math.min(this.quantity, Math.max(1, this.availableStock));
  }

  toggleWishlist(): void {
    if (!this.product) return;
    this.wishlistService.toggleWishlist(this.product).subscribe();
  }

  updateQuantity(change: number): void {
    if (!this.product) return;
    const next = this.quantity + change;
    if (next >= 1 && next <= Math.max(1, this.availableStock)) {
      this.quantity = next;
    }
  }

  addToCart(): void {
    if (!this.product || !this.inStock || this.adding) return;
    const qty = Math.max(1, Math.min(this.quantity, this.availableStock));
    this.adding = true;
    this.cartService.addToCart(this.product, qty).subscribe({
      next: success => {
        this.adding = false;
        if (success) {
          this.quantity = 1;
          this.cartService.openCart();
        }
      },
      error: () => {
        this.adding = false;
      },
    });
  }

  private loadReviews(productId: number): void {
    this.loadingReviews = true;
    this.reviewClient
      .getByProduct(productId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.reviews = Array.isArray(res?.data) ? res.data : [];
          this.loadingReviews = false;
        },
        error: () => {
          this.reviews = [];
          this.loadingReviews = false;
        },
      });

    this.reviewClient
      .getProductSummary(productId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.summary = res?.data ?? null;
        },
        error: () => {
          this.summary = null;
        },
      });
  }

  submitReview(): void {
    if (!this.product || this.submittingReview) return;

    if (!this.authService.isLoggedIn()) {
      this.notificationService.showWarning('Please log in to write a review.');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: this.loginReturnUrl() } });
      return;
    }

    const comment = this.newReview.comment.trim();
    if (!comment) {
      this.notificationService.showError('Please write a short review.');
      return;
    }

    this.submittingReview = true;
    this.reviewClient
      .add({ productId: this.product.id, rating: Number(this.newReview.rating), comment })
      .subscribe({
        next: res => {
          this.submittingReview = false;
          if (res?.success) {
            this.notificationService.showSuccess('Thanks — your review has been published.');
            this.showReviewForm = false;
            this.newReview = { rating: 5, comment: '' };
            this.reloadReviewsAndRating();
          }
        },
        error: () => {
          this.submittingReview = false;
        },
      });
  }

  private reloadReviewsAndRating(): void {
    if (!this.product) return;
    this.loadReviews(this.product.id);
    this.productService
      .getProductById(this.product.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          const dto = res?.data;
          if (dto) {
            const hadVariant = this.selectedVariant?.id;
            this.product = normalizeProduct(dto);
            this.selectedVariant = this.product.variants.find(v => v.id === hadVariant) ?? null;
          }
        },
        error: () => {},
      });
  }

  toggleReviewForm(): void {
    if (!this.authService.isLoggedIn()) {
      this.notificationService.showWarning('Please log in to write a review.');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: this.loginReturnUrl() } });
      return;
    }
    this.showReviewForm = !this.showReviewForm;
  }

  private loginReturnUrl(): string {
    // Always return the customer to this product after login, regardless of
    // how the Router's current URL is represented.
    return this.product?.id ? `/products/${this.product.id}` : this.router.url;
  }

  get averageRating(): number {
    if (this.summary?.averageRating != null) return this.summary.averageRating;
    return this.product?.rating ?? 0;
  }

  get reviewCount(): number {
    if (this.summary?.totalReviews != null) return this.summary.totalReviews;
    return this.reviews.length || this.product?.reviewCount || 0;
  }

  navigateToProducts(): void {
    this.router.navigate(['/products']);
  }
}
