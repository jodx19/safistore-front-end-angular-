import { HttpInterceptorFn, HttpRequest, HttpErrorResponse, HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError, Observable, finalize, shareReplay } from 'rxjs';
import { TokenStorageService } from '../services/token-storage.service';
import { Router } from '@angular/router';
import { environment } from '../../environments/environment';
import { AuthResponseDto, normalizeAuthResponse } from '../api-client/api-client';
import { map } from 'rxjs';

/**
 * Auth Interceptor (functional)
 *
 * 1. Attaches `Authorization: Bearer <token>` to API requests.
 * 2. On 401: performs a single-flight refresh (`POST /auth/refresh`). The live API
 *    wraps the refresh response in `ApiResponse.data`, so it is normalised back to
 *    the flat `AuthResponseDto` shape before reading tokens.
 * 3. Concurrent 401s share the same refresh request.
 * 4. On refresh failure: clears the session and redirects to /auth/login.
 */

let refreshInFlight$: Observable<string> | null = null;

const PUBLIC_ENDPOINTS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
];

function isApiUrl(url: string): boolean {
  return url.startsWith(environment.apiUrl);
}

function isPublicEndpoint(url: string): boolean {
  return PUBLIC_ENDPOINTS.some(ep => url.includes(ep));
}

function cloneWithToken(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

function refreshAccessToken(
  http: HttpClient,
  tokenStorage: TokenStorageService,
  refreshToken: string
): Observable<string> {
  if (refreshInFlight$) {
    return refreshInFlight$;
  }

  const accessToken = tokenStorage.getAccessToken() ?? '';

  refreshInFlight$ = http
    .post<AuthResponseDto | { data: AuthResponseDto }>(`${environment.apiUrl}/auth/refresh`, { accessToken, refreshToken })
    .pipe(
      map(normalizeAuthResponse),
      switchMap(response => {
        const newAccess = response?.accessToken;
        if (!response?.success || !newAccess) {
          return throwError(() => new Error(response?.message || 'Refresh response missing token'));
        }
        tokenStorage.saveTokens(newAccess, response.refreshToken ?? refreshToken);
        const storedUser = tokenStorage.getUser();
        if (storedUser && response.accessTokenExpiry) {
          tokenStorage.saveUser({ ...storedUser, expiresAt: response.accessTokenExpiry });
        }
        return [newAccess];
      }),
      finalize(() => {
        refreshInFlight$ = null;
      }),
      shareReplay(1)
    );

  return refreshInFlight$;
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const tokenStorage = inject(TokenStorageService);
  const router = inject(Router);
  const http = inject(HttpClient);

  if (!isApiUrl(req.url) || isPublicEndpoint(req.url)) {
    return next(req);
  }

  const token = tokenStorage.getAccessToken();
  const authReq = token ? cloneWithToken(req, token) : req;

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401) {
        return throwError(() => error);
      }

      const refreshToken = tokenStorage.getRefreshToken();
      if (!refreshToken) {
        tokenStorage.clear();
        router.navigate(['/auth/login']);
        return throwError(() => error);
      }

      return refreshAccessToken(http, tokenStorage, refreshToken).pipe(
        catchError(refreshError => {
          tokenStorage.clear();
          router.navigate(['/auth/login']);
          return throwError(() => refreshError);
        }),
        switchMap(newToken => next(cloneWithToken(req, newToken)))
      );
    })
  );
};
