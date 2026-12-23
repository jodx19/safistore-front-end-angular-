import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Subject, debounceTime, takeUntil } from 'rxjs';
import { CartService } from '../../services/cart';
import { NotificationService } from '../../services/notification.service';
import { ProductGridComponent } from '../../components/product/product-grid/product-grid.component';
import { ButtonComponent } from '../../components/ui/button/button.component';
import { BadgeComponent } from '../../components/ui/badge/badge.component';
import { ProductService, Product, normalizeProduct } from '../../services/product';

interface CategoryOption {
  id: number;
  name: string;
}

@Component({
  selector: 'app-products',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, ProductGridComponent, ButtonComponent, BadgeComponent],
  templateUrl: './products.html',
  styleUrls: ['./products.css'],
})
export class ProductsComponent implements OnInit, OnDestroy {
  products: Product[] = [];
  categories: CategoryOption[] = [];
  selectedCategory = 'All';
  selectedBrand = '';
  minPrice: number | null = null;
  maxPrice: number | null = null;
  searchQuery = '';
  sortBy = 'featured';
  loading = false;
  error = '';
  inStockOnly = false;

  // Pagination
  readonly pageSize = 12;
  currentPage = 1;
  totalPages = 1;
  totalProducts = 0;

  private searchSubject = new Subject<void>();
  private filterSubject = new Subject<void>();
  private destroy$ = new Subject<void>();

  constructor(
    private cartService: CartService,
    private route: ActivatedRoute,
    private notificationService: NotificationService,
    private productService: ProductService
  ) {}

  ngOnInit(): void {
    this.searchSubject
      .pipe(debounceTime(400), takeUntil(this.destroy$))
      .subscribe(() => {
        this.currentPage = 1;
        this.loadProducts();
      });

    this.filterSubject
      .pipe(debounceTime(450), takeUntil(this.destroy$))
      .subscribe(() => {
        this.currentPage = 1;
        this.loadProducts();
      });

    this.loadCategories();

    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(params => {
      const q = params['search'] ?? params['q'] ?? '';
      if (q) this.searchQuery = q;
      this.currentPage = 1;
      this.loadProducts();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadCategories(): void {
    this.productService.getCategories().subscribe({
      next: res => {
        const list = res?.data ?? [];
        this.categories = (list as any[]).map(c => ({
          id: c.id ?? 0,
          name: typeof c === 'string' ? c : c.name,
        }));
      },
      error: () => {
        this.categories = [];
      },
    });
  }

  loadProducts(): void {
    this.loading = true;
    this.error = '';

    const min = this.minPrice !== null && this.minPrice !== undefined && `${this.minPrice}` !== '' ? Number(this.minPrice) : undefined;
    const max = this.maxPrice !== null && this.maxPrice !== undefined && `${this.maxPrice}` !== '' ? Number(this.maxPrice) : undefined;

    this.productService
      .getAllProducts({
        page: this.currentPage,
        pageSize: this.pageSize,
        category: this.selectedCategory && this.selectedCategory !== 'All' ? this.selectedCategory : undefined,
        search: this.searchQuery.trim() || undefined,
        brand: this.selectedBrand.trim() || undefined,
        minPrice: Number.isFinite(min as number) ? min : undefined,
        maxPrice: Number.isFinite(max as number) ? max : undefined,
        inStock: this.inStockOnly || undefined,
        sort: this.sortBy !== 'featured' ? this.sortBy : undefined,
      })
      .subscribe({
        next: (response: any) => {
          const payload = response?.data ?? {};
          const items: any[] = Array.isArray(payload) ? payload : (payload.products ?? []);
          this.products = items.map(normalizeProduct);
          const pagination = payload.pagination;
          this.totalProducts = pagination?.total ?? this.products.length;
          this.totalPages = Math.max(1, pagination?.totalPages ?? 1);
          // Clamp page if filters reduced the page count
          if (this.currentPage > this.totalPages) {
            this.currentPage = this.totalPages;
          }
          this.loading = false;
        },
        error: () => {
          this.products = [];
          this.totalProducts = 0;
          this.totalPages = 1;
          this.error = 'Failed to load products. Please try again later.';
          this.loading = false;
        },
      });
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.searchQuery.trim() ||
      this.selectedCategory !== 'All' ||
      !!this.selectedBrand.trim() ||
      this.minPrice !== null ||
      this.maxPrice !== null ||
      this.inStockOnly
    );
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    this.loadProducts();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  getPageStart(): number {
    if (this.totalProducts === 0) return 0;
    return (this.currentPage - 1) * this.pageSize + 1;
  }

  getPageEnd(): number {
    return Math.min(this.currentPage * this.pageSize, this.totalProducts);
  }

  getPaginationPages(): (number | '...')[] {
    const total = this.totalPages;
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages: (number | '...')[] = [1];
    const start = Math.max(2, this.currentPage - 1);
    const end = Math.min(total - 1, this.currentPage + 1);
    if (start > 2) pages.push('...');
    for (let i = start; i <= end; i++) pages.push(i);
    if (end < total - 1) pages.push('...');
    pages.push(total);
    return pages;
  }

  onCategoryChange(): void {
    this.currentPage = 1;
    this.loadProducts();
  }

  onSearch(): void {
    this.searchSubject.next();
  }

  onFilterChange(): void {
    this.currentPage = 1;
    this.loadProducts();
  }

  onPriceChange(): void {
    if (this.minPrice !== null && this.maxPrice !== null && this.minPrice > this.maxPrice) {
      const tmp = this.minPrice;
      this.minPrice = this.maxPrice;
      this.maxPrice = tmp;
    }
    this.filterSubject.next();
  }

  onBrandInput(): void {
    this.filterSubject.next();
  }

  onSortChange(): void {
    this.currentPage = 1;
    this.loadProducts();
  }

  resetFilters(): void {
    this.searchQuery = '';
    this.selectedCategory = 'All';
    this.selectedBrand = '';
    this.minPrice = null;
    this.maxPrice = null;
    this.inStockOnly = false;
    this.sortBy = 'featured';
    this.currentPage = 1;
    this.loadProducts();
  }

  onImageBroken(_productId: number): void {
    // ProductCard handles the image fallback in place.
  }

  trackByProductId(_index: number, product: Product): number {
    return product.id;
  }
}
