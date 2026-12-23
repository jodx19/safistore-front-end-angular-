import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { normalizeProduct, ProductService, Product } from './product';
import { ProductClient, ProductDto } from '../api-client/api-client';
import { environment } from '../../environments/environment';

const dto: ProductDto = {
  id: 7,
  title: 'Aurora Headphones',
  description: 'Noise cancelling',
  sku: 'AUR-1',
  brand: 'SafiTech',
  price: 199.5,
  comparePrice: 249,
  stock: 4,
  categoryId: 2,
  categoryName: 'Electronics',
  imageUrl: 'https://cdn.example/primary.jpg',
  images: ['https://cdn.example/one.jpg', 'https://cdn.example/two.jpg'],
  rating: 4.5,
  reviewCount: 12,
  isNew: true,
  isSale: true,
  inStock: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-02T00:00:00Z',
  variants: [{ id: 1, name: 'Black', sku: 'AUR-1-B', price: 189, stock: 3 }],
} as ProductDto;

describe('normalizeProduct', () => {
  it('maps a ProductDto into the storefront Product view-model', () => {
    const p: Product = normalizeProduct(dto);
    expect(p.id).toBe(7);
    expect(p.title).toBe('Aurora Headphones');
    expect(p.price).toBe(199.5);
    expect(p.comparePrice).toBe(249);
    expect(p.categoryName).toBe('Electronics');
    expect(p.imageUrl).toBe('https://cdn.example/primary.jpg');
    expect(p.images.length).toBe(2);
    expect(p.inStock).toBe(true);
    expect(p.variants.length).toBe(1);
    expect(p.variants[0].name).toBe('Black');
    // Legacy aliases
    expect(p.name).toBe('Aurora Headphones');
    expect(p.image).toBe('https://cdn.example/primary.jpg');
    expect(p.category).toBe('Electronics');
  });

  it('falls back to imageUrl when images are missing and derives stock flags', () => {
    const p = normalizeProduct({ id: 1, title: 'Solo', price: 10, stock: 0, imageUrl: 'x.jpg' });
    expect(p.images).toEqual(['x.jpg']);
    expect(p.imageUrl).toBe('x.jpg');
    expect(p.inStock).toBe(false);
    expect(p.variants).toEqual([]);
  });

  it('handles a completely empty payload safely', () => {
    const p = normalizeProduct({});
    expect(p.id).toBeUndefined();
    expect(p.title).toBe('');
    expect(p.price).toBe(0);
    expect(p.images).toEqual([]);
    expect(p.inStock).toBe(false);
  });
});

describe('ProductService', () => {
  let service: ProductService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ProductClient],
    });
    service = TestBed.inject(ProductService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('requests products with pagination, filters and sort mapping', () => {
    let result: any;
    service
      .getAllProducts({ page: 2, pageSize: 24, category: 'Electronics', search: 'head', sort: 'price-low', inStock: true })
      .subscribe(r => (result = r));

    const req = httpMock.expectOne(
      r =>
        r.url === `${environment.apiUrl}/products` &&
        r.params.get('page') === '2' &&
        r.params.get('pageSize') === '24' &&
        r.params.get('category') === 'Electronics' &&
        r.params.get('search') === 'head' &&
        r.params.get('sort') === 'price-low' &&
        r.params.get('inStock') === 'true'
    );
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, data: { products: [], pagination: { page: 2, pageSize: 24, total: 0, totalPages: 0 } } });
    expect(result.success).toBe(true);
  });

  it('maps the legacy `limit` parameter to pageSize', () => {
    service.getAllProducts({ limit: 6 }).subscribe();
    const req = httpMock.expectOne(r => r.url === `${environment.apiUrl}/products`);
    expect(req.request.params.get('pageSize')).toBe('6');
    req.flush({ success: true, data: { products: [], pagination: { page: 1, pageSize: 6, total: 0, totalPages: 0 } } });
  });

  it('caches the unfiltered default listing', () => {
    service.getAllProducts().subscribe();
    service.getAllProducts().subscribe();
    const reqs = httpMock.match(r => r.url === `${environment.apiUrl}/products`);
    expect(reqs.length).toBe(1);
    reqs[0].flush({ success: true, data: { products: [], pagination: { page: 1, pageSize: 12, total: 0, totalPages: 0 } } });
  });

  it('clears the cache after a mutation', () => {
    service.getAllProducts().subscribe();
    httpMock.expectOne(r => r.url === `${environment.apiUrl}/products`).flush({ success: true, data: { products: [], pagination: { page: 1, pageSize: 12, total: 0, totalPages: 0 } } });
    service.clearCache();
    service.getAllProducts().subscribe();
    httpMock.expectOne(r => r.url === `${environment.apiUrl}/products`).flush({ success: true, data: { products: [], pagination: { page: 1, pageSize: 12, total: 0, totalPages: 0 } } });
  });
});
