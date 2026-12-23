import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, throwError, of } from 'rxjs';
import { catchError, retry, shareReplay, tap, timeout } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { ApiHelper } from '../utils/api-helper';
import {
  ApiResponse,
  PagedResult,
  ProductClient,
  ProductDto,
  ProductVariantDto,
  CategoryDto,
  CreateProductDto,
  UpdateProductDto,
} from '../api-client/api-client';

export interface ProductVariant {
  id: number;
  name: string;
  sku: string;
  price: number;
  stock: number;
}

export interface Product {
  id: number;
  title: string;
  description: string;
  sku?: string;
  brand?: string;
  price: number;
  comparePrice?: number;
  stock: number;
  categoryId: number;
  categoryName: string;
  imageUrl?: string;
  images: string[];
  rating: number;
  reviewCount: number;
  isNew: boolean;
  isSale: boolean;
  inStock: boolean;
  variants: ProductVariant[];
  createdAt: string;
  updatedAt: string;
  /** Optional merchandising flag (not returned by the API). */
  isFeatured?: boolean;
  /** Legacy aliases kept for older templates. */
  name?: string;
  thumbnail?: string;
  image?: string;
  category?: string;
}

export interface ProductQueryParams {
  page?: number;
  pageSize?: number;
  /** Alias for pageSize (legacy callers). */
  limit?: number;
  category?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sort?: string;
  brand?: string;
}

/** Backend-supported sort keys: featured, price-low, price-high, rating, newest, title. */
const SORT_MAP: Record<string, string> = {
  'featured': 'featured',
  'price-low': 'price-low',
  'price-high': 'price-high',
  'rating': 'rating',
  'newest': 'newest',
  'title': 'title',
};

export function normalizeProduct(p: ProductDto | any): Product {
  const images: string[] = Array.isArray(p?.images) && p.images.length
    ? p.images.filter(Boolean)
    : (p?.imageUrl ? [p.imageUrl] : []);
  const primary = p?.imageUrl || images[0] || '';
  const variants: ProductVariant[] = (p?.variants ?? []).map((v: ProductVariantDto) => ({
    id: v.id,
    name: v.name,
    sku: v.sku,
    price: v.price,
    stock: v.stock,
  }));
  const stock = Number(p?.stock ?? 0);
  return {
    id: p.id,
    title: p.title ?? p.name ?? '',
    description: p.description ?? '',
    sku: p.sku ?? undefined,
    brand: p.brand ?? undefined,
    price: Number(p.price ?? 0),
    comparePrice: p.comparePrice ?? undefined,
    stock,
    categoryId: p.categoryId ?? 0,
    categoryName: p.categoryName ?? p.category ?? '',
    imageUrl: primary || undefined,
    images: images.length ? images : (primary ? [primary] : []),
    rating: Number(p.rating ?? 0),
    reviewCount: Number(p.reviewCount ?? 0),
    isNew: !!p.isNew,
    isSale: !!p.isSale,
    inStock: p.inStock !== undefined ? !!p.inStock : stock > 0,
    variants,
    createdAt: p.createdAt ?? '',
    updatedAt: p.updatedAt ?? '',
    isFeatured: !!p.isFeatured,
    name: p.title ?? p.name ?? '',
    thumbnail: primary || undefined,
    image: primary || undefined,
    category: p.categoryName ?? p.category ?? '',
  };
}

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private apiUrl = ApiHelper.getEndpoint('products');

  private readonly CACHE_DURATION = 5 * 60 * 1000; // 5 minutes
  private productsCache$?: Observable<ApiResponse<PagedResult<Product>>>;
  private productsCacheTime?: number;

  constructor(private http: HttpClient, private productClient: ProductClient) { }

  /**
   * Get products with server-side pagination, filtering and sorting.
   * Results are cached only for the unfiltered default listing.
   */
  getAllProducts(params?: ProductQueryParams): Observable<ApiResponse<PagedResult<Product>>> {
    const hasParams = !!params && Object.keys(params).some(k => (params as any)[k] !== undefined);
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? params?.limit ?? 12;

    let httpParams = new HttpParams()
      .set('page', String(page))
      .set('pageSize', String(pageSize));
    if (params?.category) httpParams = httpParams.set('category', params.category);
    if (params?.search) httpParams = httpParams.set('search', params.search);
    if (params?.minPrice !== undefined && params?.minPrice !== null) httpParams = httpParams.set('minPrice', String(params.minPrice));
    if (params?.maxPrice !== undefined && params?.maxPrice !== null) httpParams = httpParams.set('maxPrice', String(params.maxPrice));
    if (params?.inStock) httpParams = httpParams.set('inStock', 'true');
    if (params?.sort) httpParams = httpParams.set('sort', SORT_MAP[params.sort] ?? params.sort);
    if (params?.brand) httpParams = httpParams.set('brand', params.brand);

    if (!hasParams && this.productsCache$ && this.isCacheValid(this.productsCacheTime)) {
      return this.productsCache$;
    }

    const request$ = this.http.get<ApiResponse<PagedResult<ProductDto>>>(this.apiUrl, { params: httpParams }).pipe(
      timeout(environment.timeouts.apiRequest),
      retry(1),
      catchError((error) => {
        // Never cache a failed response.
        if (!hasParams) this.clearCache();
        return throwError(() => error);
      }),
      shareReplay(1)
    );

    if (!hasParams) {
      // Mark the cache time at request creation so concurrent subscribers
      // share the in-flight request via shareReplay instead of firing again.
      this.productsCacheTime = Date.now();
      this.productsCache$ = request$ as Observable<ApiResponse<PagedResult<Product>>>;
      return this.productsCache$;
    }

    return request$ as unknown as Observable<ApiResponse<PagedResult<Product>>>;
  }

  /** Get product by id. */
  getProductById(id: number): Observable<ApiResponse<ProductDto>> {
    return this.http.get<ApiResponse<ProductDto>>(`${this.apiUrl}/${id}`).pipe(
      timeout(environment.timeouts.apiRequest),
      retry(1),
      catchError((error) => throwError(() => error))
    );
  }

  /** Get active categories. */
  getCategories(): Observable<ApiResponse<CategoryDto[]>> {
    return this.productClient.getCategories().pipe(
      timeout(environment.timeouts.apiRequest),
      catchError((error) => throwError(() => error))
    );
  }

  createProduct(product: CreateProductDto): Observable<ApiResponse<ProductDto>> {
    return this.http.post<ApiResponse<ProductDto>>(this.apiUrl, product).pipe(
      timeout(environment.timeouts.apiRequest),
      tap(() => this.clearCache()),
      catchError((error) => throwError(() => error))
    );
  }

  updateProduct(id: number, product: UpdateProductDto): Observable<ApiResponse<ProductDto>> {
    return this.http.put<ApiResponse<ProductDto>>(`${this.apiUrl}/${id}`, product).pipe(
      timeout(environment.timeouts.apiRequest),
      tap(() => this.clearCache()),
      catchError((error) => throwError(() => error))
    );
  }

  deleteProduct(id: number): Observable<ApiResponse<boolean>> {
    return this.http.delete<ApiResponse<boolean>>(`${this.apiUrl}/${id}`).pipe(
      timeout(environment.timeouts.apiRequest),
      tap(() => this.clearCache()),
      catchError((error) => throwError(() => error))
    );
  }

  private isCacheValid(cacheTime?: number): boolean {
    if (!cacheTime) return false;
    return Date.now() - cacheTime < this.CACHE_DURATION;
  }

  clearCache(): void {
    this.productsCache$ = undefined;
    this.productsCacheTime = undefined;
  }
}
