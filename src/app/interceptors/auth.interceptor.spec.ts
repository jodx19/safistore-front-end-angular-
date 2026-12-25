import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { TokenStorageService } from '../services/token-storage.service';
import { environment } from '../../environments/environment';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let tokenStorage: TokenStorageService;
  let router: jasmine.SpyObj<Router>;

  beforeEach(() => {
    localStorage.clear();
    router = jasmine.createSpyObj('Router', ['navigate']);

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: router },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    tokenStorage = TestBed.inject(TokenStorageService);
    tokenStorage.saveTokens('old-access', 'old-refresh');
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('attaches the bearer token to API requests', () => {
    http.get(`${environment.apiUrl}/orders`).subscribe();
    const req = httpMock.expectOne(`${environment.apiUrl}/orders`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer old-access');
    req.flush({ success: true, data: [] });
  });

  it('does not attach the token to public auth endpoints', () => {
    http.post(`${environment.apiUrl}/auth/login`, { email: 'a@b.com', password: 'x' }).subscribe();
    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({ success: true });
  });

  it('does not touch requests outside the API base url', () => {
    http.get('https://cdn.example.com/data.json').subscribe();
    const req = httpMock.expectOne('https://cdn.example.com/data.json');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('refreshes the token on 401 and retries the original request', () => {
    let body: any;
    http.get(`${environment.apiUrl}/orders`).subscribe(res => (body = res));

    const first = httpMock.expectOne(`${environment.apiUrl}/orders`);
    expect(first.request.headers.get('Authorization')).toBe('Bearer old-access');
    first.flush({}, { status: 401, statusText: 'Unauthorized' });

    // Refresh uses the raw AuthResponse shape (tokens are top-level).
    const refresh = httpMock.expectOne(`${environment.apiUrl}/auth/refresh`);
    expect(refresh.request.method).toBe('POST');
    expect(refresh.request.body).toEqual({ accessToken: 'old-access', refreshToken: 'old-refresh' });
    expect(refresh.request.headers.has('Authorization')).toBeFalse();
    refresh.flush({
      success: true,
      message: 'ok',
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    });

    const retried = httpMock.expectOne(`${environment.apiUrl}/orders`);
    expect(retried.request.headers.get('Authorization')).toBe('Bearer new-access');
    retried.flush({ success: true, data: [{ id: 1 }] });

    expect(body).toEqual({ success: true, data: [{ id: 1 }] });
    expect(tokenStorage.getAccessToken()).toBe('new-access');
    expect(tokenStorage.getRefreshToken()).toBe('new-refresh');
  });

  it('handles a wrapped ApiResponse refresh response and updates the stored expiry', () => {
    tokenStorage.saveUser({
      userId: '4',
      email: 'admin@safistore.com',
      firstName: 'admin',
      lastName: 'store',
      role: 'Admin',
      expiresAt: '2000-01-01T00:00:00Z',
    });

    http.get(`${environment.apiUrl}/orders`).subscribe();
    httpMock
      .expectOne(`${environment.apiUrl}/orders`)
      .flush({}, { status: 401, statusText: 'Unauthorized' });

    const refresh = httpMock.expectOne(`${environment.apiUrl}/auth/refresh`);
    refresh.flush({
      success: true,
      data: {
        success: true,
        message: 'Token refreshed',
        accessToken: 'wrapped-access',
        refreshToken: 'wrapped-refresh',
        accessTokenExpiry: '2099-01-01T00:00:00Z',
      },
      message: 'Operation successful',
      timestamp: '2026-12-25T14:00:00Z',
    });

    const retried = httpMock.expectOne(`${environment.apiUrl}/orders`);
    expect(retried.request.headers.get('Authorization')).toBe('Bearer wrapped-access');
    retried.flush({ success: true, data: [] });

    expect(tokenStorage.getAccessToken()).toBe('wrapped-access');
    expect(tokenStorage.getRefreshToken()).toBe('wrapped-refresh');
    expect(tokenStorage.getUser().expiresAt).toBe('2099-01-01T00:00:00Z');
  });

  it('shares a single refresh request across concurrent 401s', () => {
    http.get(`${environment.apiUrl}/orders`).subscribe();
    http.get(`${environment.apiUrl}/wishlist`).subscribe();

    const orders = httpMock.expectOne(`${environment.apiUrl}/orders`);
    const wishlist = httpMock.expectOne(`${environment.apiUrl}/wishlist`);
    orders.flush({}, { status: 401, statusText: 'Unauthorized' });
    wishlist.flush({}, { status: 401, statusText: 'Unauthorized' });

    const refresh = httpMock.expectOne(`${environment.apiUrl}/auth/refresh`);
    refresh.flush({
      success: true,
      message: 'ok',
      accessToken: 'shared-access',
      refreshToken: 'shared-refresh',
    });

    const retriedOrders = httpMock.expectOne(`${environment.apiUrl}/orders`);
    const retriedWishlist = httpMock.expectOne(`${environment.apiUrl}/wishlist`);
    expect(retriedOrders.request.headers.get('Authorization')).toBe('Bearer shared-access');
    expect(retriedWishlist.request.headers.get('Authorization')).toBe('Bearer shared-access');
    retriedOrders.flush({ success: true, data: [] });
    retriedWishlist.flush({ success: true, data: [] });
  });

  it('clears the session and redirects to login when no refresh token exists', () => {
    localStorage.removeItem('refresh_token');
    const errors: any[] = [];
    http.get(`${environment.apiUrl}/orders`).subscribe({ error: err => errors.push(err) });

    httpMock.expectOne(`${environment.apiUrl}/orders`).flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(errors.length).toBe(1);
    expect(errors[0].status).toBe(401);
    expect(tokenStorage.getAccessToken()).toBeNull();
    expect(tokenStorage.getUser()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/auth/login']);
    httpMock.expectNone(`${environment.apiUrl}/auth/refresh`);
  });

  it('clears the session and redirects when the refresh call fails', () => {
    const errors: any[] = [];
    http.get(`${environment.apiUrl}/orders`).subscribe({ error: err => errors.push(err) });

    httpMock.expectOne(`${environment.apiUrl}/orders`).flush({}, { status: 401, statusText: 'Unauthorized' });

    httpMock
      .expectOne(`${environment.apiUrl}/auth/refresh`)
      .flush({ success: false, message: 'Refresh token expired' }, { status: 401, statusText: 'Unauthorized' });

    expect(errors.length).toBe(1);
    expect(tokenStorage.getAccessToken()).toBeNull();
    expect(tokenStorage.getRefreshToken()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/auth/login']);
  });

  it('passes non-401 errors through untouched', () => {
    const errors: any[] = [];
    http.get(`${environment.apiUrl}/orders`).subscribe({ error: err => errors.push(err) });

    httpMock.expectOne(`${environment.apiUrl}/orders`).flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

    expect(errors.length).toBe(1);
    expect(errors[0].status).toBe(500);
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
