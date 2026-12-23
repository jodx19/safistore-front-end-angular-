import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { ProductsComponent } from './products';
import { ProductService } from '../../services/product';
import { ProductDto } from '../../api-client/api-client';
import { CartService } from '../../services/cart';
import { NotificationService } from '../../services/notification.service';

function productDto(id: number, title: string, price: number): ProductDto {
  return {
    id,
    title,
    description: 'desc',
    price,
    stock: 5,
    categoryId: id % 2 === 0 ? 2 : 1,
    categoryName: id % 2 === 0 ? 'Home' : 'Electronics',
    imageUrl: `https://cdn.example/${id}.jpg`,
    images: [],
    rating: 4,
    reviewCount: 1,
    isNew: false,
    isSale: false,
    inStock: true,
    variants: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function listResponse(total: number, totalPages: number, items = [productDto(1, 'Alpha', 100), productDto(2, 'Beta', 50)]) {
  return of({
    success: true,
    data: {
      products: items,
      pagination: { page: 1, pageSize: 12, total, totalPages },
    },
  } as any);
}

describe('ProductsComponent', () => {
  let component: ProductsComponent;
  let fixture: ComponentFixture<ProductsComponent>;
  let productService: jasmine.SpyObj<ProductService>;
  let cartService: jasmine.SpyObj<CartService>;
  let notification: jasmine.SpyObj<NotificationService>;
  let queryParams$: BehaviorSubject<Record<string, string>>;

  beforeEach(async () => {
    queryParams$ = new BehaviorSubject<Record<string, string>>({});
    productService = jasmine.createSpyObj('ProductService', ['getCategories', 'getAllProducts']);
    cartService = jasmine.createSpyObj('CartService', ['addToCart']);
    notification = jasmine.createSpyObj('NotificationService', ['showSuccess', 'showError', 'showWarning']);

    productService.getCategories.and.returnValue(
      of({ success: true, data: [{ id: 1, name: 'Electronics' }, { id: 2, name: 'Home' }] } as any)
    );
    productService.getAllProducts.and.returnValue(listResponse(2, 1));

    await TestBed.configureTestingModule({
      imports: [ProductsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ProductService, useValue: productService },
        { provide: CartService, useValue: cartService },
        { provide: NotificationService, useValue: notification },
        {
          provide: ActivatedRoute,
          useValue: { queryParams: queryParams$.asObservable(), snapshot: { queryParamMap: { get: () => null } } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProductsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads categories and the first page of products', () => {
    expect(component).toBeTruthy();
    expect(productService.getCategories).toHaveBeenCalled();
    expect(component.categories.length).toBe(2);
    expect(productService.getAllProducts).toHaveBeenCalledWith(
      jasmine.objectContaining({ page: 1, pageSize: 12, category: undefined, sort: undefined })
    );
    expect(component.products.map(p => p.title)).toEqual(['Alpha', 'Beta']);
    expect(component.totalProducts).toBe(2);
    expect(component.totalPages).toBe(1);
    expect(component.loading).toBeFalse();
    expect(component.error).toBe('');
  });

  it('shows an error and clears products when loading fails', () => {
    productService.getAllProducts.and.returnValue(throwError(() => new Error('down')));
    component.loadProducts();
    expect(component.products).toEqual([]);
    expect(component.totalProducts).toBe(0);
    expect(component.totalPages).toBe(1);
    expect(component.error).toContain('Failed to load products');
    expect(component.loading).toBeFalse();
  });

  it('applies the search query param from the route', () => {
    queryParams$.next({ search: 'headphones' });
    expect(component.searchQuery).toBe('headphones');
    expect(productService.getAllProducts).toHaveBeenCalledWith(
      jasmine.objectContaining({ search: 'headphones', page: 1 })
    );
  });

  it('maps filter state into the product query', () => {
    component.selectedCategory = 'Electronics';
    component.selectedBrand = ' SafiTech ';
    component.minPrice = 20;
    component.maxPrice = 200;
    component.inStockOnly = true;
    component.sortBy = 'price-low';

    component.loadProducts();

    expect(productService.getAllProducts).toHaveBeenCalledWith(
      jasmine.objectContaining({
        page: 1,
        pageSize: 12,
        category: 'Electronics',
        brand: 'SafiTech',
        minPrice: 20,
        maxPrice: 200,
        inStock: true,
        sort: 'price-low',
      })
    );
  });

  it('resets to page 1 on category and sort changes', () => {
    component.currentPage = 2;
    component.selectedCategory = 'Home';
    component.onCategoryChange();
    expect(component.currentPage).toBe(1);
    expect(productService.getAllProducts).toHaveBeenCalledWith(jasmine.objectContaining({ category: 'Home', page: 1 }));

    component.currentPage = 2;
    component.sortBy = 'price-high';
    component.onSortChange();
    expect(component.currentPage).toBe(1);
    expect(productService.getAllProducts).toHaveBeenCalledWith(jasmine.objectContaining({ sort: 'price-high', page: 1 }));
  });

  it('debounces search input before reloading', fakeAsync(() => {
    productService.getAllProducts.calls.reset();
    component.onSearch();
    expect(productService.getAllProducts).not.toHaveBeenCalled();
    tick(400);
    expect(productService.getAllProducts).toHaveBeenCalledTimes(1);
  }));

  it('debounces brand and price filter changes', fakeAsync(() => {
    productService.getAllProducts.calls.reset();
    component.onBrandInput();
    tick(450);
    expect(productService.getAllProducts).toHaveBeenCalledTimes(1);

    component.minPrice = 200;
    component.maxPrice = 50;
    component.onPriceChange();
    // Min and max are swapped when the range is inverted
    expect(component.minPrice).toBe(50);
    expect(component.maxPrice).toBe(200);
    tick(450);
    expect(productService.getAllProducts).toHaveBeenCalledTimes(2);
  }));

  it('resets all filters and reloads', () => {
    component.searchQuery = 'x';
    component.selectedCategory = 'Home';
    component.selectedBrand = 'SafiTech';
    component.minPrice = 10;
    component.maxPrice = 20;
    component.inStockOnly = true;
    component.sortBy = 'price-low';
    component.currentPage = 3;

    component.resetFilters();

    expect(component.hasActiveFilters).toBeFalse();
    expect(component.searchQuery).toBe('');
    expect(component.selectedCategory).toBe('All');
    expect(component.selectedBrand).toBe('');
    expect(component.minPrice).toBeNull();
    expect(component.maxPrice).toBeNull();
    expect(component.inStockOnly).toBeFalse();
    expect(component.sortBy).toBe('featured');
    expect(component.currentPage).toBe(1);
  });

  it('detects active filters', () => {
    expect(component.hasActiveFilters).toBeFalse();
    component.inStockOnly = true;
    expect(component.hasActiveFilters).toBeTrue();
    component.inStockOnly = false;
    component.minPrice = 0;
    expect(component.hasActiveFilters).toBeTrue();
  });

  it('computes pagination bounds and the page-number window', () => {
    component.totalProducts = 100;
    component.currentPage = 2;
    expect(component.getPageStart()).toBe(13);
    expect(component.getPageEnd()).toBe(24);

    component.totalProducts = 0;
    expect(component.getPageStart()).toBe(0);
    expect(component.getPageEnd()).toBe(0);

    component.totalPages = 5;
    expect(component.getPaginationPages()).toEqual([1, 2, 3, 4, 5]);

    component.totalPages = 10;
    component.currentPage = 5;
    expect(component.getPaginationPages()).toEqual([1, '...', 4, 5, 6, '...', 10]);

    component.currentPage = 1;
    expect(component.getPaginationPages()).toEqual([1, 2, '...', 10]);

    component.currentPage = 10;
    expect(component.getPaginationPages()).toEqual([1, '...', 9, 10]);
  });

  it('navigates pages only within bounds and ignores the current page', () => {
    spyOn(window, 'scrollTo');
    productService.getAllProducts.and.returnValue(listResponse(30, 3));
    component.totalPages = 3;
    component.currentPage = 1;

    component.goToPage(0);
    component.goToPage(4);
    component.goToPage(1);
    expect(productService.getAllProducts).toHaveBeenCalledTimes(1);

    component.goToPage(3);
    expect(component.currentPage).toBe(3);
    expect(productService.getAllProducts).toHaveBeenCalledTimes(2);
    expect(window.scrollTo).toHaveBeenCalled();
  });

  it('tracks products by id', () => {
    expect(component.trackByProductId(0, component.products[0])).toBe(component.products[0].id);
  });
});
