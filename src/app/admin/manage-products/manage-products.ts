import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import {
  CategoryDto,
  CreateProductDto,
  ProductClient,
  ProductDto,
  UpdateProductDto,
} from '../../api-client/api-client';
import { AdminLayoutComponent } from '../admin-layout/admin-layout';

function emptyProduct(): CreateProductDto {
  return { title: '', price: 0, stock: 0, categoryId: 0, description: '', sku: '', brand: '', comparePrice: undefined, imageUrl: '' };
}

@Component({
  selector: 'app-manage-products',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminLayoutComponent],
  templateUrl: './manage-products.html',
  styleUrls: ['./manage-products.css'],
})
export class ManageProductsComponent implements OnInit, OnDestroy {
  products: ProductDto[] = [];
  categories: CategoryDto[] = [];
  newProduct: CreateProductDto = emptyProduct();
  showForm = false;
  loading = false;
  saving = false;
  deletingId: number | null = null;
  error = '';
  success = '';
  editingProduct: ProductDto | null = null;

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private router: Router,
    private productClient: ProductClient,
    private notificationService: NotificationService
  ) {}

  ngOnInit(): void {
    if (!this.authService.isAdmin()) {
      this.router.navigate(['/products']);
      return;
    }
    this.loadCategories();
    this.loadProducts();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private extractError(err: any, fallback: string): string {
    const body = err?.error;
    if (body?.error?.errors && typeof body.error.errors === 'object') {
      const first = Object.values(body.error.errors)[0];
      if (Array.isArray(first) && first.length) return String(first[0]);
    }
    return body?.error?.message || body?.message || body?.detail || fallback;
  }

  loadCategories(): void {
    this.productClient
      .getCategories()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.categories = res?.data ?? [];
          if (!this.editingProduct && !this.newProduct.categoryId && this.categories.length > 0) {
            this.newProduct.categoryId = this.categories[0].id;
          }
        },
        error: () => {
          this.categories = [];
        },
      });
  }

  loadProducts(): void {
    this.loading = true;
    this.error = '';
    this.productClient
      .getAll({ page: 1, pageSize: 100, sort: 'newest' })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: resp => {
          this.products = resp?.data?.products ?? [];
          this.loading = false;
        },
        error: err => {
          this.error = this.extractError(err, 'Failed to load products.');
          this.loading = false;
        },
      });
  }

  toggleForm(): void {
    if (this.showForm) {
      this.cancelEdit();
    } else {
      this.editingProduct = null;
      this.newProduct = emptyProduct();
      if (this.categories.length > 0) this.newProduct.categoryId = this.categories[0].id;
      this.showForm = true;
    }
  }

  private validate(): string | null {
    const p = this.newProduct;
    if (!p.title?.trim()) return 'Product name is required.';
    if (!(Number(p.price) > 0)) return 'Price must be greater than 0.';
    if (!(Number(p.stock) >= 0) || !Number.isFinite(Number(p.stock))) return 'Stock must be 0 or more.';
    if (!p.categoryId) return 'Please choose a category.';
    if (!p.description?.trim()) return 'Description is required.';
    if (p.comparePrice != null && Number(p.comparePrice) > 0 && Number(p.comparePrice) <= Number(p.price)) {
      return 'Compare-at price must be higher than the regular price.';
    }
    return null;
  }

  private payload(): CreateProductDto {
    const p = this.newProduct;
    return {
      title: p.title.trim(),
      description: p.description.trim(),
      price: Number(p.price),
      stock: Math.trunc(Number(p.stock)),
      categoryId: Number(p.categoryId),
      sku: p.sku?.trim() || undefined,
      brand: p.brand?.trim() || undefined,
      comparePrice: p.comparePrice != null && Number(p.comparePrice) > 0 ? Number(p.comparePrice) : undefined,
      imageUrl: p.imageUrl?.trim() || undefined,
    };
  }

  save(): void {
    if (this.saving) return;
    const problem = this.validate();
    if (problem) {
      this.error = problem;
      return;
    }
    this.error = '';
    this.success = '';
    this.saving = true;

    const body = this.payload();
    const request$ = this.editingProduct
      ? this.productClient.update(this.editingProduct.id, body as UpdateProductDto)
      : this.productClient.create(body);

    request$.pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.saving = false;
        this.success = this.editingProduct ? 'Product updated successfully.' : 'Product published successfully.';
        this.notificationService.showSuccess(this.success);
        this.cancelEdit();
        this.loadProducts();
      },
      error: err => {
        this.saving = false;
        this.error = this.extractError(err, 'Could not save the product.');
      },
    });
  }

  editProduct(product: ProductDto): void {
    this.editingProduct = product;
    this.newProduct = {
      title: product.title,
      description: product.description,
      price: product.price,
      stock: product.stock,
      categoryId: product.categoryId,
      sku: product.sku ?? '',
      brand: product.brand ?? '',
      comparePrice: product.comparePrice,
      imageUrl: product.imageUrl ?? '',
    };
    this.error = '';
    this.success = '';
    this.showForm = true;
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelEdit(): void {
    this.editingProduct = null;
    this.newProduct = emptyProduct();
    if (this.categories.length > 0) this.newProduct.categoryId = this.categories[0].id;
    this.showForm = false;
    this.saving = false;
  }

  deleteProduct(product: ProductDto): void {
    if (this.deletingId !== null) return;
    if (!window.confirm(`Delete "${product.title}"? Products referenced by existing orders may be kept by the server.`)) return;

    this.deletingId = product.id;
    this.error = '';
    this.productClient
      .delete(product.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.deletingId = null;
          this.success = 'Product deleted.';
          this.notificationService.showSuccess('Product deleted.');
          this.products = this.products.filter(p => p.id !== product.id);
        },
        error: err => {
          this.deletingId = null;
          this.error = this.extractError(err, 'Could not delete the product.');
        },
      });
  }
}
