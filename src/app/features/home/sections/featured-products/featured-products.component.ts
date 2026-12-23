import { Component, OnDestroy, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ProductGridComponent } from '../../../../components/product/product-grid/product-grid.component';
import { Product, ProductService, normalizeProduct } from '../../../../services/product';

@Component({
  selector: 'app-featured-products',
  standalone: true,
  imports: [ProductGridComponent, RouterModule],
  template: `
    <section class="py-24 px-6 overflow-hidden">
      <div class="max-w-[1200px] mx-auto">

        <div class="mb-16 text-center">
          <span class="block text-[11px] font-semibold text-accent-purple tracking-[0.3em] uppercase mb-4">
            CURATED SELECTION
          </span>
          <h2 class="font-display text-4xl md:text-5xl font-extrabold text-text-primary mb-4">
            Featured Products
          </h2>
          <p class="text-text-secondary max-w-2xl mx-auto">
            Discover our latest arrivals, chosen for their quality, value and design.
          </p>
        </div>

        @if (error) {
          <div class="card-glass p-10 text-center max-w-xl mx-auto">
            <p class="text-text-secondary mb-4">{{ error }}</p>
            <button type="button" class="btn-secondary" (click)="load()">Try again</button>
          </div>
        } @else {
          <app-product-grid
            [products]="featuredProducts"
            [loading]="loading"
            [columns]="4"
            [showWishlist]="true"
            [showQuickView]="true"
          ></app-product-grid>
        }

        <div class="text-center mt-12">
          <a routerLink="/products" class="btn-secondary">
            View All Products
          </a>
        </div>

      </div>
    </section>
  `,
})
export class FeaturedProductsComponent implements OnInit, OnDestroy {
  featuredProducts: Product[] = [];
  loading = true;
  error = '';

  private destroy$ = new Subject<void>();

  constructor(private productService: ProductService) {}

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.productService
      .getAllProducts({ page: 1, pageSize: 8, sort: 'newest' })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const items = res?.data?.products ?? [];
          this.featuredProducts = items.map(normalizeProduct);
          this.loading = false;
        },
        error: () => {
          this.featuredProducts = [];
          this.error = 'Unable to load featured products right now.';
          this.loading = false;
        },
      });
  }
}
