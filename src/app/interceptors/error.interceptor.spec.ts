import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { errorInterceptor, resolveErrorMessage } from './error.interceptor';
import { NotificationService } from '../services/notification.service';
import { environment } from '../../environments/environment';

function httpError(status: number, body: any): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body, statusText: 'Error' });
}

describe('resolveErrorMessage', () => {
  it('uses the ERROR_CODE_MAP for known ApiResponse error codes', () => {
    expect(resolveErrorMessage(httpError(400, { success: false, error: { code: 'INVALID_COUPON' } }))).toBe(
      'This coupon code is not valid.'
    );
  });

  it('prefers the first validation error from a known error code', () => {
    const msg = resolveErrorMessage(
      httpError(400, {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Validation failed', errors: { Title: ['Title is required.'] } },
      })
    );
    expect(msg).toBe('Title is required.');
  });

  it('keeps the backend message for INSUFFICIENT_STOCK', () => {
    const msg = resolveErrorMessage(
      httpError(409, {
        success: false,
        error: { code: 'INSUFFICIENT_STOCK', message: 'Only 2 units of Aurora Headphones remain.' },
      })
    );
    expect(msg).toBe('Only 2 units of Aurora Headphones remain.');
  });

  it('falls back to the envelope error.message for unknown codes', () => {
    expect(resolveErrorMessage(httpError(400, { success: false, error: { code: 'SOMETHING_NEW', message: 'Custom problem' } }))).toBe(
      'Custom problem'
    );
  });

  it('reads ASP.NET ProblemDetails validation errors', () => {
    const msg = resolveErrorMessage(
      httpError(400, {
        title: 'One or more validation errors occurred.',
        errors: { Email: ['Email is not valid.'], Password: ['Too short'] },
      })
    );
    expect(msg).toBe('Email is not valid.');
  });

  it('reads ProblemDetails detail and title', () => {
    expect(resolveErrorMessage(httpError(404, { detail: 'Order 12 does not exist.' }))).toBe('Order 12 does not exist.');
    expect(resolveErrorMessage(httpError(403, { title: 'Forbidden' }))).toBe('Forbidden');
  });

  it('reads raw auth messages (top-level message)', () => {
    expect(resolveErrorMessage(httpError(401, { success: false, message: 'Invalid credentials', errors: [] }))).toBe(
      'Invalid credentials'
    );
  });

  it('reads the nested AuthResponse message wrapped by the API result filter', () => {
    const msg = resolveErrorMessage(
      httpError(401, {
        success: false,
        error: {
          code: 'REQUEST_FAILED',
          message: 'An error occurred',
          errors: { success: false, message: 'Invalid email or password', errors: [] },
        },
        timestamp: '2026-12-25T14:13:40Z',
      })
    );
    expect(msg).toBe('Invalid email or password');
  });

  it('reads the nested AuthResponse message on registration conflicts', () => {
    const msg = resolveErrorMessage(
      httpError(409, {
        success: false,
        error: {
          code: 'REQUEST_FAILED',
          message: 'An error occurred',
          errors: { success: false, message: 'Email already registered', errors: ['Email is already in use'] },
        },
      })
    );
    expect(msg).toBe('Email is already in use');
  });

  it('prefers the concrete nested error over a generic failure summary', () => {
    const msg = resolveErrorMessage(
      httpError(400, {
        success: false,
        error: {
          code: 'REQUEST_FAILED',
          message: 'An error occurred',
          errors: { success: false, message: 'Password change failed.', errors: ['Incorrect password.'] },
        },
      })
    );
    expect(msg).toBe('Incorrect password.');
  });

  it('reads plain string bodies and ignores HTML error pages', () => {
    expect(resolveErrorMessage(httpError(400, 'Plain failure'))).toBe('Plain failure');
    expect(resolveErrorMessage(httpError(502, '<html><body>Bad gateway</body></html>'))).toBe('Server error. Please try again later.');
  });

  it('maps status codes when the body carries no message', () => {
    expect(resolveErrorMessage(httpError(0, null))).toContain('Network error');
    expect(resolveErrorMessage(httpError(403, {}))).toBe('Access denied. You do not have permission.');
    expect(resolveErrorMessage(httpError(429, {}))).toBe('Too many requests. Please slow down and try again shortly.');
    expect(resolveErrorMessage(httpError(503, {}))).toBe('Service unavailable. Please try again later.');
    expect(resolveErrorMessage(httpError(418, {}))).toBe('Unexpected error (418).');
  });
});

describe('errorInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let notification: jasmine.SpyObj<NotificationService>;

  beforeEach(() => {
    notification = jasmine.createSpyObj('NotificationService', ['showError']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: NotificationService, useValue: notification },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('shows a resolved message for API errors and rethrows', () => {
    const errors: any[] = [];
    http.get(`${environment.apiUrl}/products`).subscribe({ error: err => errors.push(err) });

    httpMock
      .expectOne(`${environment.apiUrl}/products`)
      .flush({ success: false, error: { code: 'NOT_FOUND', message: 'gone' } }, { status: 404, statusText: 'Not Found' });

    expect(notification.showError).toHaveBeenCalledWith('The requested resource was not found.');
    expect(errors.length).toBe(1);
    expect(errors[0].status).toBe(404);
  });

  it('does not notify on 401 (handled by the auth interceptor refresh flow)', () => {
    http.get(`${environment.apiUrl}/orders`).subscribe({ error: () => {} });
    httpMock.expectOne(`${environment.apiUrl}/orders`).flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    expect(notification.showError).not.toHaveBeenCalled();
  });

  it('skips notifications for requests marked with X-Silent-Error', () => {
    http
      .get(`${environment.apiUrl}/wishlist`, { headers: { 'X-Silent-Error': 'true' } })
      .subscribe({ error: () => {} });
    httpMock.expectOne(`${environment.apiUrl}/wishlist`).flush({}, { status: 500, statusText: 'Server Error' });
    expect(notification.showError).not.toHaveBeenCalled();
  });

  it('shows an access-denied message on 403 without logging the user out', () => {
    http.get(`${environment.apiUrl}/admin/summary`).subscribe({ error: () => {} });
    httpMock
      .expectOne(`${environment.apiUrl}/admin/summary`)
      .flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    expect(notification.showError).toHaveBeenCalledWith('Forbidden');
  });
});
