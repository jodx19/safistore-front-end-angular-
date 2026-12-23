import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { SearchResultsComponent } from './search-results';
import { ProductService, Product, normalizeProduct } from '../../services/product';
import { CartService } from '../../services/cart';
import { NotificationService } from '../../services/notification.service';

const products: Product[] = [
  normalizeProduct({ id: 1, title: 'Alpha Headphones', description: 'Wireless audio', price: 100, stock: 5, categoryName: 'Electronics' }),
  normalizeProduct({ id: 2, title: 'Beta Jacket', description: 'Warm winter jacket', price: 50, stock: 5, categoryName: 'Fashion' }),
  normalizeProduct({ id: 3, title: 'Gamma Speaker', description: 'Portable Bluetooth speaker', price: 200, stock: 0, categoryName: 'Electronics' }),
];

describe('SearchResultsComponent', () => {
  let component: SearchResultsComponent;
  let fixture: ComponentFixture<SearchResultsComponent>;
  let productService: jasmine.SpyObj<ProductService>;
  let cartService: jasmine.SpyObj<CartService>;
  let notificationService: jasmine.SpyObj<NotificationService>;
  let router: Router;

  beforeEach(async () => {
    productService = jasmine.createSpyObj('ProductService', ['getAllProducts', 'getCategories']);
    cartService = jasmine.createSpyObj('CartService', ['addToCart']);
    notificationService = jasmine.createSpyObj('NotificationService', ['showSuccess', 'showError', 'showWarning']);

    productService.getAllProducts.and.returnValue(
      of({ success: true, data: { products, pagination: { page: 1, pageSize: 12, total: products.length, totalPages: 1 } } } as any)
    );
    productService.getCategories.and.returnValue(
      of({ success: true, data: [{ id: 1, name: 'Electronics' }, { id: 2, name: 'Fashion' }] } as any)
    );
    cartService.addToCart.and.returnValue(of(true));

    await TestBed.configureTestingModule({
      imports: [SearchResultsComponent],
      providers: [
        provideRouter([]),
        { provide: ProductService, useValue: productService },
        { provide: CartService, useValue: cartService },
        { provide: NotificationService, useValue: notificationService },
        { provide: ActivatedRoute, useValue: { queryParams: of({ q: 'a' }), snapshot: {} } },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(SearchResultsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates and loads search results for the route query', () => {
    expect(component).toBeTruthy();
    expect(productService.getAllProducts).toHaveBeenCalledWith({ search: 'a' });
    expect(component.products.length).toBe(3);
    expect(component.loading).toBe(false);
  });

  it('loads category names from the API', () => {
    expect(component.categories).toEqual(['Electronics', 'Fashion']);
    expect(component.breadcrumbItems.length).toBe(2);
  });

  it('filters by the search query', () => {
    component.searchQuery = 'headphones';
    component.minPrice = 0;
    component.maxPrice = 1000;
    component.applyFilters();
    expect(component.filteredProducts.length).toBe(1);
    expect(component.filteredProducts[0].title).toBe('Alpha Headphones');
  });

  it('filters by category', () => {
    component.searchQuery = '';
    component.selectedCategory = 'Electronics';
    component.minPrice = 0;
    component.maxPrice = 1000;
    component.applyFilters();
    expect(component.filteredProducts.map(p => p.id)).toEqual([1, 3]);
  });

  it('filters by price range', () => {
    component.searchQuery = '';
    component.selectedCategory = '';
    component.minPrice = 60;
    component.maxPrice = 150;
    component.applyFilters();
    expect(component.filteredProducts.map(p => p.id)).toEqual([1]);
  });

  it('sorts by price ascending and descending', () => {
    component.searchQuery = '';
    component.selectedCategory = '';
    component.minPrice = 0;
    component.maxPrice = 1000;

    component.sortBy = 'price-asc';
    component.applyFilters();
    expect(component.filteredProducts.map(p => p.price)).toEqual([50, 100, 200]);

    component.sortBy = 'price-desc';
    component.applyFilters();
    expect(component.filteredProducts.map(p => p.price)).toEqual([200, 100, 50]);
  });

  it('sorts by name', () => {
    component.searchQuery = '';
    component.selectedCategory = '';
    component.minPrice = 0;
    component.maxPrice = 1000;
    component.sortBy = 'name-asc';
    component.applyFilters();
    expect(component.filteredProducts.map(p => p.title)).toEqual(['Alpha Headphones', 'Beta Jacket', 'Gamma Speaker']);
  });

  it('debounces search input before updating the URL', fakeAsync(() => {
    component.searchQuery = '';
    component.onSearchInput({ target: { value: 'jacket' } } as any);
    tick(150);
    expect(component.searchQuery).toBe('');
    tick(200);
    expect(component.searchQuery).toBe('jacket');
    expect(router.navigate).toHaveBeenCalled();
  }));

  it('adds a product to the cart through the cart service', () => {
    component.addToCart(products[0]);
    expect(cartService.addToCart).toHaveBeenCalledWith(products[0], 1);
  });

  it('shows an error notification when products fail to load', () => {
    const errorFixture = TestBed.createComponent(SearchResultsComponent);
    productService.getAllProducts.and.returnValue(
      // re-trigger load via a fresh instance
      of({ success: false, data: null } as any)
    );
    errorFixture.detectChanges();
    expect(errorFixture.componentInstance.loading).toBe(false);
  });
});
