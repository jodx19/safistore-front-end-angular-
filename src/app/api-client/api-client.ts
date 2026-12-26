/**
 * API Client for SafiStore backend.
 *
 * Thin HTTP wrapper around the ASP.NET Core Web API. DTOs mirror the backend
 * contracts in `SafiStore.Api/Application/DTOs`. Business logic lives in the
 * feature services (`services/*`), never here.
 */

import { Injectable, InjectionToken } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';

export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL');

// ---------------------------------------------------------------------------
// Shared API Response wrapper (matches backend ApiResponse<T>)
// ---------------------------------------------------------------------------

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  timestamp?: string;
  error?: ApiError;
}

export interface ApiError {
  code?: string;
  message?: string;
  errors?: Record<string, string[]> | string[] | any;
}

export interface PagedResult<T> {
  products: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

/** Generic paged envelope used by admin order/user lists. */
export interface PagedList<T> {
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

// ---------------------------------------------------------------------------
// Auth DTOs
// ---------------------------------------------------------------------------

export interface RegisterRequestDto {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface LoginRequestDto {
  email: string;
  password: string;
}

export interface AuthResponseDto {
  success: boolean;
  message: string;
  accessToken?: string;
  refreshToken?: string;
  accessTokenExpiry?: string;
  user?: UserDto;
  errors?: string[];
}

export interface UserDto {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl?: string;
  /** Auth endpoints return an array of roles. */
  roles?: string[];
  /** Admin user listings return a single role string (legacy/alternate shape). */
  role?: string;
  isActive?: boolean;
  createdAt?: string;
}

/**
 * Reads roles from either shape returned by the API: auth responses use
 * `roles: string[]`, while admin listings use `role: string`.
 */
export function getUserRoles(user: Pick<UserDto, 'roles' | 'role'> | null | undefined): string[] {
  if (!user) return [];
  const source = Array.isArray(user.roles) && user.roles.length
    ? user.roles
    : typeof user.role === 'string' && user.role.trim()
      ? [user.role]
      : [];
  return Array.from(new Set(source.map(role => `${role ?? ''}`.trim()).filter(Boolean)));
}

/** Maps the legacy seeded `confirmed` order status onto the canonical `Pending`. */
export function normalizeOrderStatus(status?: string | null): string {
  const trimmed = `${status ?? ''}`.trim();
  if (!trimmed) return '';
  if (trimmed.toLowerCase() === 'confirmed') return 'Pending';
  const canonical = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled']
    .find(s => s.toLowerCase() === trimmed.toLowerCase());
  return canonical ?? trimmed;
}

export interface RefreshTokenRequestDto {
  accessToken: string;
  refreshToken: string;
}

/**
 * The live API wraps auth endpoints in the shared `ApiResponse` envelope
 * (`{ success, data: AuthResponse, message, timestamp }`), while older builds
 * returned the `AuthResponse` flat. Normalise both shapes to `AuthResponseDto`
 * so callers always see tokens/user at the top level.
 */
export function normalizeAuthResponse(raw: any): AuthResponseDto {
  if (!raw || typeof raw !== 'object') {
    return raw as AuthResponseDto;
  }

  const isEnvelope =
    raw.data &&
    typeof raw.data === 'object' &&
    !Array.isArray(raw.data) &&
    raw.accessToken === undefined &&
    raw.refreshToken === undefined &&
    raw.user === undefined;

  if (!isEnvelope) {
    return raw as AuthResponseDto;
  }

  const inner = raw.data as Partial<AuthResponseDto>;
  const ok = raw.success !== false && inner.success !== false;

  return {
    success: ok,
    message: inner.message || raw.message || '',
    accessToken: inner.accessToken,
    refreshToken: inner.refreshToken,
    accessTokenExpiry: inner.accessTokenExpiry,
    user: inner.user,
    errors: inner.errors,
  };
}

export interface UpdateProfileDto {
  firstName?: string;
  lastName?: string;
  address?: string;
  city?: string;
  country?: string;
  postalCode?: string;
}

// ---------------------------------------------------------------------------
// Product DTOs
// ---------------------------------------------------------------------------

export interface ProductVariantDto {
  id: number;
  name: string;
  sku: string;
  price: number;
  stock: number;
}

export interface ProductVariantInputDto {
  name: string;
  sku?: string;
  price: number;
  stock: number;
}

export interface ProductDto {
  id: number;
  title: string;
  description: string;
  sku?: string;
  brand?: string;
  price: number;
  stock: number;
  categoryId: number;
  categoryName: string;
  imageUrl?: string;
  images: string[];
  rating: number;
  reviewCount: number;
  comparePrice?: number;
  isNew: boolean;
  isSale: boolean;
  inStock: boolean;
  variants: ProductVariantDto[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductDto {
  title: string;
  description: string;
  sku?: string;
  brand?: string;
  price: number;
  comparePrice?: number;
  stock: number;
  categoryId: number;
  imageUrl?: string;
  images?: string[];
  variants?: ProductVariantInputDto[];
}

export type UpdateProductDto = Partial<CreateProductDto>;

export interface ProductQuery {
  page?: number;
  pageSize?: number;
  category?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sort?: string;
  brand?: string;
}

export interface CategoryDto {
  id: number;
  name: string;
  description?: string;
  productCount?: number;
}

// ---------------------------------------------------------------------------
// Cart DTOs
// ---------------------------------------------------------------------------

export interface CartDto {
  items: CartItemDto[];
  subtotal: number;
  tax: number;
  shipping: number;
  total: number;
  currency: string;
}

export interface CartItemDto {
  id: number;
  productId: number;
  productTitle: string;
  productImage: string;
  sku?: string | null;
  quantity: number;
  stock: number;
  isAvailable: boolean;
  priceAtAddition: number;
  totalPrice: number;
  addedAt?: string;
}

export interface AddToCartDto {
  productId: number;
  quantity: number;
}

export interface UpdateCartItemDto {
  quantity: number;
}

// ---------------------------------------------------------------------------
// Order DTOs
// ---------------------------------------------------------------------------

export interface OrderLineDto {
  productId: number;
  productName: string;
  imageUrl?: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface OrderDto {
  id: number;
  userId: number;
  customerName?: string | null;
  customerEmail?: string | null;
  shippingAddress: string;
  city: string;
  country: string;
  postalCode: string;
  status: string;
  createdAt: string;
  updatedAt?: string;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  subtotalAmount: number;
  discountAmount: number;
  taxAmount: number;
  shippingAmount: number;
  totalAmount: number;
  couponCode?: string | null;
  shippingMethod?: string | null;
  paymentMethod?: string | null;
  trackingNumber?: string | null;
  total?: number;
  items: OrderLineDto[];
}

export interface OrderItemInputDto {
  productId: number;
  quantity: number;
}

/** Sent to POST /api/v1/orders */
export interface CreateOrderDto {
  items?: OrderItemInputDto[];
  shippingAddress: string;
  city: string;
  country: string;
  postalCode: string;
  paymentMethod?: string;
  shippingMethod?: string;
  couponCode?: string;
  idempotencyKey?: string;
}

/** @deprecated - use CreateOrderDto */
export interface CheckoutDto {
  shippingAddress: string;
}

// ---------------------------------------------------------------------------
// Review DTOs
// ---------------------------------------------------------------------------

export interface ReviewDto {
  id: number;
  userId: number;
  productId: number;
  productName?: string | null;
  userName?: string | null;
  rating: number;
  comment: string;
  createdAt: string;
  isVerifiedPurchase: boolean;
}

export interface AddReviewDto {
  productId: number;
  rating: number;
  comment: string;
}

export interface UpdateReviewDto {
  rating?: number;
  comment?: string;
}

export interface ReviewSummaryDto {
  productId: number;
  averageRating: number;
  totalReviews: number;
}

// ---------------------------------------------------------------------------
// Wishlist DTOs
// ---------------------------------------------------------------------------

export interface WishlistItemDto {
  id: number;
  productId: number;
  productTitle: string;
  productImage: string;
  price: number;
  comparePrice?: number | null;
  stock: number;
  addedAt: string;
}

// ---------------------------------------------------------------------------
// Address book DTOs
// ---------------------------------------------------------------------------

export interface AddressDto {
  id: number;
  label: string;
  fullName: string;
  phoneNumber?: string | null;
  line1: string;
  city: string;
  country: string;
  postalCode: string;
  isDefault: boolean;
}

export interface SaveAddressDto {
  label: string;
  fullName: string;
  phoneNumber?: string;
  line1: string;
  city: string;
  country: string;
  postalCode: string;
  isDefault: boolean;
}

// ---------------------------------------------------------------------------
// Coupon DTOs
// ---------------------------------------------------------------------------

export interface CouponValidationDto {
  valid: boolean;
  code: string;
  message?: string | null;
  discountType: string;
  discountValue: number;
  discountAmount: number;
}

export interface CouponDto {
  id: number;
  code: string;
  description?: string | null;
  discountType: string;
  discountValue: number;
  minOrderAmount: number;
  maxUses?: number | null;
  usedCount: number;
  expiresAt?: string | null;
  isActive: boolean;
}

export interface CreateCouponDto {
  code: string;
  description?: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  maxUses?: number | null;
  expiresAt?: string | null;
}

// ---------------------------------------------------------------------------
// Admin DTOs
// ---------------------------------------------------------------------------

export interface StatusCountDto {
  status: string;
  count: number;
}

export interface LowStockProductDto {
  id: number;
  title: string;
  stock: number;
  sku?: string | null;
  categoryName: string;
}

export interface TopSellingProductDto {
  productId: number;
  title: string;
  unitsSold: number;
  revenue: number;
}

export interface RevenuePointDto {
  label: string;
  revenue: number;
  orders: number;
}

export interface AdminDashboardSummaryDto {
  totalRevenue: number;
  totalOrders: number;
  totalProducts: number;
  totalCustomers: number;
  pendingOrders: number;
  lowStockCount: number;
  averageOrderValue: number;
  ordersByStatus: StatusCountDto[];
  lowStockProducts: LowStockProductDto[];
  topProducts: TopSellingProductDto[];
  revenueByDay: RevenuePointDto[];
  revenueByMonth: RevenuePointDto[];
  recentOrders: OrderDto[];
  generatedAt: string;
}

// ---------------------------------------------------------------------------
// AI DTOs
// ---------------------------------------------------------------------------

export type AiSource = 'ai' | 'database' | 'guide';

export interface AiChatRequestDto {
  message: string;
  language?: 'en' | 'ar';
}

export interface AiChatResponseDto {
  reply: string;
  source: AiSource;
  language: string;
  provider: string;
  model?: string | null;
  grounded: boolean;
  timestamp: string;
  suggestedQuestions: string[];
}

export interface AiDiagnosticsDto {
  provider: string;
  model?: string | null;
  configured: boolean;
  baseUrl?: string | null;
  timeoutSeconds: number;
  maxTokens: number;
  lastCheckAt?: string | null;
  lastSuccessAt?: string | null;
  lastFailureAt?: string | null;
  lastError?: string | null;
  totalRequests: number;
  aiAnswers: number;
  databaseFallbacks: number;
  guideFallbacks: number;
  snapshotProductCount: number;
  snapshotCategoryCount: number;
}

// ---------------------------------------------------------------------------
// Base API Client
// ---------------------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class ApiClientBase {
  protected baseUrl: string;

  constructor(protected http: HttpClient) {
    this.baseUrl = environment.apiUrl;
  }

  protected toParams(params?: Record<string, any>): HttpParams {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          httpParams = httpParams.set(key, String(value));
        }
      });
    }
    return httpParams;
  }

  protected getJson<T>(path: string, params?: Record<string, any>): Observable<T> {
    return this.http.get<T>(`${this.baseUrl}${path}`, { params: this.toParams(params) });
  }

  protected postJson<T>(path: string, body: any): Observable<T> {
    return this.http.post<T>(`${this.baseUrl}${path}`, body);
  }

  protected putJson<T>(path: string, body: any): Observable<T> {
    return this.http.put<T>(`${this.baseUrl}${path}`, body);
  }

  protected patchJson<T>(path: string, body: any): Observable<T> {
    return this.http.patch<T>(`${this.baseUrl}${path}`, body);
  }

  protected deleteJson<T>(path: string): Observable<T> {
    return this.http.delete<T>(`${this.baseUrl}${path}`);
  }

  protected postFormData<T>(path: string, formData: FormData): Observable<T> {
    return this.http.post<T>(`${this.baseUrl}${path}`, formData);
  }
}

// ---------------------------------------------------------------------------
// Auth Client — normalises the live ApiResponse envelope back to AuthResponseDto
// ---------------------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class AuthClient extends ApiClientBase {
  constructor(http: HttpClient) { super(http); }

  register(dto: RegisterRequestDto): Observable<AuthResponseDto> {
    return this.postJson<AuthResponseDto | ApiResponse<AuthResponseDto>>('/auth/register', dto)
      .pipe(map(normalizeAuthResponse));
  }

  login(dto: LoginRequestDto): Observable<AuthResponseDto> {
    return this.postJson<AuthResponseDto | ApiResponse<AuthResponseDto>>('/auth/login', dto)
      .pipe(map(normalizeAuthResponse));
  }

  refreshToken(dto: RefreshTokenRequestDto): Observable<AuthResponseDto> {
    return this.postJson<AuthResponseDto | ApiResponse<AuthResponseDto>>('/auth/refresh', dto)
      .pipe(map(normalizeAuthResponse));
  }

  logout(): Observable<AuthResponseDto> {
    return this.postJson<AuthResponseDto | ApiResponse<AuthResponseDto>>('/auth/logout', {})
      .pipe(map(normalizeAuthResponse));
  }

  forgotPassword(email: string): Observable<AuthResponseDto> {
    return this.postJson<AuthResponseDto | ApiResponse<AuthResponseDto>>('/auth/forgot-password', { email })
      .pipe(map(normalizeAuthResponse));
  }

  resetPassword(dto: { email: string; token: string; newPassword: string; confirmPassword: string }): Observable<AuthResponseDto> {
    return this.postJson<AuthResponseDto | ApiResponse<AuthResponseDto>>('/auth/reset-password', dto)
      .pipe(map(normalizeAuthResponse));
  }

  changePassword(dto: { currentPassword: string; newPassword: string; confirmPassword: string }): Observable<AuthResponseDto> {
    return this.postJson<AuthResponseDto | ApiResponse<AuthResponseDto>>('/auth/change-password', dto)
      .pipe(map(normalizeAuthResponse));
  }

  updateProfile(dto: UpdateProfileDto): Observable<AuthResponseDto> {
    return this.putJson<AuthResponseDto | ApiResponse<AuthResponseDto>>('/auth/profile', dto)
      .pipe(map(normalizeAuthResponse));
  }

  me(): Observable<UserDto> {
    return this.getJson<UserDto | ApiResponse<UserDto>>('/auth/me').pipe(
      map(response => {
        if (response && typeof response === 'object' && 'data' in response) {
          const envelope = response as ApiResponse<UserDto>;
          if (envelope.data) return envelope.data;
        }
        return response as UserDto;
      })
    );
  }
}

// ---------------------------------------------------------------------------
// Product Client
// ---------------------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class ProductClient extends ApiClientBase {
  constructor(http: HttpClient) { super(http); }

  getAll(query: ProductQuery = {}): Observable<ApiResponse<PagedResult<ProductDto>>> {
    return this.getJson<ApiResponse<PagedResult<ProductDto>>>('/products', {
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 12,
      category: query.category,
      search: query.search,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      inStock: query.inStock,
      sort: query.sort,
      brand: query.brand,
    });
  }

  getById(id: number): Observable<ApiResponse<ProductDto>> {
    return this.getJson<ApiResponse<ProductDto>>(`/products/${id}`);
  }

  getCategories(): Observable<ApiResponse<CategoryDto[]>> {
    return this.getJson<ApiResponse<CategoryDto[]>>('/products/categories');
  }

  create(dto: CreateProductDto): Observable<ApiResponse<ProductDto>> {
    return this.postJson<ApiResponse<ProductDto>>('/products', dto);
  }

  update(id: number, dto: UpdateProductDto): Observable<ApiResponse<ProductDto>> {
    return this.putJson<ApiResponse<ProductDto>>(`/products/${id}`, dto);
  }

  delete(id: number): Observable<ApiResponse<boolean>> {
    return this.deleteJson<ApiResponse<boolean>>(`/products/${id}`);
  }

  uploadImage(id: number, file: File): Observable<ApiResponse<ProductDto>> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.postFormData<ApiResponse<ProductDto>>(`/products/${id}/image`, form);
  }
}

// ---------------------------------------------------------------------------
// Cart Client
// ---------------------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class CartClient extends ApiClientBase {
  constructor(http: HttpClient) { super(http); }

  getCart(): Observable<ApiResponse<CartDto>> {
    return this.getJson<ApiResponse<CartDto>>('/cart');
  }

  addItem(dto: AddToCartDto): Observable<ApiResponse<CartItemDto>> {
    return this.postJson<ApiResponse<CartItemDto>>('/cart/items', dto);
  }

  updateItem(itemId: number, dto: UpdateCartItemDto): Observable<ApiResponse<CartItemDto>> {
    return this.putJson<ApiResponse<CartItemDto>>(`/cart/items/${itemId}`, dto);
  }

  removeItem(itemId: number): Observable<ApiResponse<boolean>> {
    return this.deleteJson<ApiResponse<boolean>>(`/cart/items/${itemId}`);
  }

  clearCart(): Observable<ApiResponse<boolean>> {
    return this.deleteJson<ApiResponse<boolean>>('/cart');
  }
}

// ---------------------------------------------------------------------------
// Order Client
// ---------------------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class OrderClient extends ApiClientBase {
  constructor(http: HttpClient) { super(http); }

  getMyOrders(): Observable<ApiResponse<OrderDto[]>> {
    return this.getJson<ApiResponse<OrderDto[]>>('/orders');
  }

  getById(id: number): Observable<ApiResponse<OrderDto>> {
    return this.getJson<ApiResponse<OrderDto>>(`/orders/${id}`);
  }

  /** Returns the new order id. */
  checkout(dto: CreateOrderDto): Observable<ApiResponse<number>> {
    return this.postJson<ApiResponse<number>>('/orders', dto);
  }

  /** Customer-initiated cancellation of own order. */
  cancelMyOrder(id: number): Observable<ApiResponse<OrderDto>> {
    return this.postJson<ApiResponse<OrderDto>>(`/orders/${id}/cancel`, {});
  }

  /** Admin: list all orders via GET /api/v1/admin/orders */
  getAllOrders(page = 1, pageSize = 20, status?: string): Observable<ApiResponse<PagedList<OrderDto> & { orders: OrderDto[] }>> {
    return this.getJson<ApiResponse<PagedList<OrderDto> & { orders: OrderDto[] }>>('/admin/orders', { page, pageSize, status });
  }

  /** Admin: update order status via PUT /api/v1/admin/orders/{id}/status */
  updateStatus(orderId: number, status: string): Observable<ApiResponse<OrderDto>> {
    return this.putJson<ApiResponse<OrderDto>>(`/admin/orders/${orderId}/status`, { status });
  }

  /** Admin: cancel order via POST /api/v1/admin/orders/{id}/cancel */
  cancelOrder(orderId: number): Observable<ApiResponse<OrderDto>> {
    return this.postJson<ApiResponse<OrderDto>>(`/admin/orders/${orderId}/cancel`, {});
  }
}

// ---------------------------------------------------------------------------
// Wishlist Client
// ---------------------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class WishlistClient extends ApiClientBase {
  constructor(http: HttpClient) { super(http); }

  getAll(): Observable<ApiResponse<WishlistItemDto[]>> {
    return this.getJson<ApiResponse<WishlistItemDto[]>>('/wishlist');
  }

  add(productId: number): Observable<ApiResponse<WishlistItemDto>> {
    return this.postJson<ApiResponse<WishlistItemDto>>(`/wishlist/${productId}`, {});
  }

  remove(productId: number): Observable<ApiResponse<boolean>> {
    return this.deleteJson<ApiResponse<boolean>>(`/wishlist/${productId}`);
  }
}

// ---------------------------------------------------------------------------
// Address Book Client
// ---------------------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class AddressClient extends ApiClientBase {
  constructor(http: HttpClient) { super(http); }

  getAll(): Observable<ApiResponse<AddressDto[]>> {
    return this.getJson<ApiResponse<AddressDto[]>>('/addresses');
  }

  create(dto: SaveAddressDto): Observable<ApiResponse<AddressDto>> {
    return this.postJson<ApiResponse<AddressDto>>('/addresses', dto);
  }

  update(id: number, dto: SaveAddressDto): Observable<ApiResponse<AddressDto>> {
    return this.putJson<ApiResponse<AddressDto>>(`/addresses/${id}`, dto);
  }

  delete(id: number): Observable<ApiResponse<boolean>> {
    return this.deleteJson<ApiResponse<boolean>>(`/addresses/${id}`);
  }

  setDefault(id: number): Observable<ApiResponse<boolean>> {
    return this.postJson<ApiResponse<boolean>>(`/addresses/${id}/default`, {});
  }
}

// ---------------------------------------------------------------------------
// Coupon Client
// ---------------------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class CouponClient extends ApiClientBase {
  constructor(http: HttpClient) { super(http); }

  validate(code: string, subtotal: number): Observable<ApiResponse<CouponValidationDto>> {
    return this.postJson<ApiResponse<CouponValidationDto>>('/coupons/validate', { code, subtotal });
  }
}

// ---------------------------------------------------------------------------
// AI Client
// ---------------------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class AiClient extends ApiClientBase {
  constructor(http: HttpClient) { super(http); }

  chat(dto: AiChatRequestDto): Observable<ApiResponse<AiChatResponseDto>> {
    return this.postJson<ApiResponse<AiChatResponseDto>>('/ai/chat', dto);
  }

  diagnostics(): Observable<ApiResponse<AiDiagnosticsDto>> {
    return this.getJson<ApiResponse<AiDiagnosticsDto>>('/ai/diagnostics');
  }
}

// ---------------------------------------------------------------------------
// Admin Client
// ---------------------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class AdminClient extends ApiClientBase {
  constructor(http: HttpClient) { super(http); }

  getSummary(): Observable<ApiResponse<AdminDashboardSummaryDto>> {
    return this.getJson<ApiResponse<AdminDashboardSummaryDto>>('/admin/summary');
  }

  getLowStock(threshold = 10): Observable<ApiResponse<LowStockProductDto[]>> {
    return this.getJson<ApiResponse<LowStockProductDto[]>>('/admin/inventory/low-stock', { threshold });
  }

  getUsers(page = 1, pageSize = 20): Observable<ApiResponse<PagedList<UserDto> & { users: UserDto[] }>> {
    return this.getJson<ApiResponse<PagedList<UserDto> & { users: UserDto[] }>>('/admin/users', { page, pageSize });
  }

  createAdmin(dto: { email: string; password: string; firstName: string; lastName: string }): Observable<ApiResponse<any>> {
    return this.postJson<ApiResponse<any>>('/admin/users', dto);
  }

  deleteUser(id: number): Observable<ApiResponse<any>> {
    return this.deleteJson<ApiResponse<any>>(`/admin/users/${id}`);
  }

  getCoupons(): Observable<ApiResponse<CouponDto[]>> {
    return this.getJson<ApiResponse<CouponDto[]>>('/admin/coupons');
  }

  createCoupon(dto: CreateCouponDto): Observable<ApiResponse<CouponDto>> {
    return this.postJson<ApiResponse<CouponDto>>('/admin/coupons', dto);
  }

  deactivateCoupon(id: number): Observable<ApiResponse<boolean>> {
    return this.deleteJson<ApiResponse<boolean>>(`/admin/coupons/${id}`);
  }
}

// ---------------------------------------------------------------------------
// Notification Client
// ---------------------------------------------------------------------------

export interface NotificationDto {
  id: number;
  type: string;
  message: string;
  relatedOrderId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface NormalizedNotificationList {
  success: boolean;
  data: NotificationDto[];
  unreadCount: number;
}

/**
 * The live API wraps the list as `{ success, data: { notifications, unreadCount } }`,
 * while older builds returned `{ success, data: NotificationDto[], unreadCount }`.
 * Normalise both shapes so consumers always get `data` as the array.
 */
export function normalizeNotificationList(raw: any): NormalizedNotificationList {
  if (!raw || typeof raw !== 'object') {
    return { success: false, data: [], unreadCount: 0 };
  }

  const data = raw.data;
  const nested = data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  const list: NotificationDto[] = Array.isArray(data)
    ? data
    : Array.isArray(nested?.notifications)
      ? nested!.notifications
      : [];

  const declared = Number(nested?.unreadCount ?? raw.unreadCount);
  const unreadCount = Number.isFinite(declared)
    ? declared
    : list.filter(n => !n?.isRead).length;

  return { success: raw.success !== false, data: list, unreadCount };
}

@Injectable({ providedIn: 'root' })
export class NotificationClient extends ApiClientBase {
  constructor(http: HttpClient) { super(http); }

  getNotifications(): Observable<NormalizedNotificationList> {
    return this.getJson<any>('/notifications').pipe(map(normalizeNotificationList));
  }

  markAsRead(id: number): Observable<{ success: boolean }> {
    return this.postJson<{ success: boolean }>(`/notifications/${id}/read`, {});
  }

  markAllAsRead(): Observable<{ success: boolean }> {
    return this.postJson<{ success: boolean }>('/notifications/read-all', {});
  }
}

// ---------------------------------------------------------------------------
// Review Client
// ---------------------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class ReviewClient extends ApiClientBase {
  constructor(http: HttpClient) { super(http); }

  getProductSummary(productId: number): Observable<ApiResponse<ReviewSummaryDto>> {
    return this.getJson<ApiResponse<ReviewSummaryDto>>(`/reviews/product/${productId}/summary`);
  }

  getByProduct(productId: number): Observable<ApiResponse<ReviewDto[]>> {
    return this.getJson<ApiResponse<ReviewDto[]>>(`/reviews/product/${productId}`);
  }

  getMyReviews(): Observable<ApiResponse<ReviewDto[]>> {
    return this.getJson<ApiResponse<ReviewDto[]>>('/reviews/my-reviews');
  }

  getAll(): Observable<ApiResponse<ReviewDto[]>> {
    return this.getJson<ApiResponse<ReviewDto[]>>('/reviews');
  }

  add(dto: AddReviewDto): Observable<ApiResponse<ReviewDto>> {
    return this.postJson<ApiResponse<ReviewDto>>('/reviews', dto);
  }

  update(id: number, dto: UpdateReviewDto): Observable<ApiResponse<ReviewDto>> {
    return this.putJson<ApiResponse<ReviewDto>>(`/reviews/${id}`, dto);
  }

  delete(id: number): Observable<ApiResponse<boolean>> {
    return this.deleteJson<ApiResponse<boolean>>(`/reviews/${id}`);
  }
}
