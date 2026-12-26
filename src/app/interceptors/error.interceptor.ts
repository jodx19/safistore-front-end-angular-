import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { NotificationService } from '../services/notification.service';

/**
 * Error Interceptor
 *
 * Normalises every backend error shape into one user-facing message:
 *  - `ApiResponse` envelope: `{ success: false, error: { code, message, errors } }`
 *    (including the nested AuthResponse inside `error.errors` for failed auth calls)
 *  - ASP.NET ProblemDetails: `{ title, detail, status, errors: { field: [...] } }`
 *  - Auth responses: `{ success: false, message, errors: [...] }`
 *
 * 401 is left to the auth interceptor's refresh flow. 403 shows an access-denied
 * message instead of logging the user out.
 */

const ERROR_CODE_MAP: Record<string, string> = {
  AUTH_FAILED: 'Authentication failed. Please log in again.',
  UNAUTHORIZED: 'You are not authorized to perform this action.',
  FORBIDDEN: 'Access denied. You do not have permission.',
  NOT_FOUND: 'The requested resource was not found.',
  VALIDATION_ERROR: 'Please fix the validation errors and try again.',
  DUPLICATE_EMAIL: 'This email address is already registered.',
  INVALID_CREDENTIALS: 'Invalid email or password.',
  TOKEN_EXPIRED: 'Your session has expired. Please log in again.',
  TOKEN_INVALID: 'Invalid session token.',
  INTERNAL_ERROR: 'A server error occurred. Please try again later.',
  SERVICE_UNAVAILABLE: 'Service is temporarily unavailable. Please try again.',
  CONCURRENCY_CONFLICT: 'The data was modified by someone else. Please refresh.',
  INSUFFICIENT_STOCK: 'One or more items are out of stock or exceed available quantity.',
  PRODUCT_NOT_FOUND: 'This product is no longer available.',
  INVALID_COUPON: 'This coupon code is not valid.',
  COUPON_EXPIRED: 'This coupon code has expired.',
  COUPON_INACTIVE: 'This coupon code is no longer active.',
  COUPON_MIN_ORDER: 'Your order does not meet the minimum amount for this coupon.',
  COUPON_USAGE_LIMIT: 'This coupon has reached its usage limit.',
  COUPON_ALREADY_USED: 'You have already used this coupon.',
  INVALID_ORDER_STATUS: 'This order can no longer be changed.',
  ORDER_NOT_CANCELLABLE: 'This order can no longer be cancelled.',
};

function firstValidationError(errors: any): string | null {
  if (!errors) return null;
  if (typeof errors === 'string') {
    const trimmed = errors.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (Array.isArray(errors)) {
    for (const entry of errors) {
      const found = firstValidationError(entry);
      if (found) return found;
    }
    return null;
  }
  if (typeof errors === 'object') {
    // The API filter wraps failed auth operations as:
    // { success:false, error:{ code:'REQUEST_FAILED', message:'An error occurred', errors:{ success:false, message:'Password change failed.', errors:['Incorrect password.'] } } }
    // Prefer the concrete nested errors before the generic summary message.
    if (Array.isArray(errors.errors) && errors.errors.length > 0) {
      const nested = firstValidationError(errors.errors);
      if (nested) return nested;
    }
    if (typeof errors.message === 'string' && errors.message.trim()) {
      return errors.message.trim();
    }
    for (const value of Object.values(errors)) {
      const found = firstValidationError(value);
      if (found) return found;
    }
  }
  return null;
}

export function resolveErrorMessage(error: HttpErrorResponse): string {
  const body: any = error.error;

  if (body && typeof body === 'object') {
    // 1) ApiResponse envelope
    if (body.error && typeof body.error === 'object' && !Array.isArray(body.error)) {
      const apiError = body.error;
      if (apiError.code && ERROR_CODE_MAP[apiError.code]) {
        const detail = firstValidationError(apiError.errors);
        return apiError.code === 'INSUFFICIENT_STOCK' && apiError.message
          ? apiError.message
          : (detail || ERROR_CODE_MAP[apiError.code]);
      }
      const detail = firstValidationError(apiError.errors);
      if (detail) return detail;
      if (apiError.message) return apiError.message;
    }

    // 2) Raw validation errors (ProblemDetails / ModelState)
    const validationDetail = firstValidationError(body.errors);
    if (validationDetail) return validationDetail;

    // 3) ProblemDetails
    if (typeof body.detail === 'string' && body.detail.trim()) return body.detail;
    if (typeof body.title === 'string' && body.title.trim() && body.title !== 'One or more validation errors occurred.') {
      return body.title;
    }

    // 4) Plain message (auth responses, ad-hoc payloads)
    if (typeof body.message === 'string' && body.message.trim()) return body.message;
  }

  if (typeof body === 'string' && body.trim() && body.length < 300 && !body.trim().startsWith('<')) {
    return body;
  }

  switch (error.status) {
    case 0: return 'Network error. Please check your connection.';
    case 400: return 'Bad request. Please check your input.';
    case 401: return 'Unauthorized. Please log in again.';
    case 403: return 'Access denied. You do not have permission.';
    case 404: return 'Resource not found.';
    case 409: return 'Conflict — the resource already exists or was modified.';
    case 422: return 'Unprocessable request.';
    case 423: return 'Account temporarily locked. Please try again later.';
    case 429: return 'Too many requests. Please slow down and try again shortly.';
    case 500:
    case 502:
    case 504:
      return 'Server error. Please try again later.';
    case 503: return 'Service unavailable. Please try again later.';
    default: return `Unexpected error (${error.status}).`;
  }
}

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const notification = inject(NotificationService);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      // 401 is handled by authInterceptor (refresh flow); don't double-notify
      if (error.status === 401) {
        return throwError(() => error);
      }

      // Silent endpoints: cart reload / wishlist sync already degrade gracefully.
      const silent = req.headers.has('X-Silent-Error');

      if (!silent) {
        if (error.error instanceof ErrorEvent) {
          notification.showError(`Network error: ${error.error.message}`);
        } else if (error.status === 0) {
          notification.showError(resolveErrorMessage(error));
        } else {
          notification.showError(resolveErrorMessage(error));
        }
      }

      return throwError(() => error);
    })
  );
};
