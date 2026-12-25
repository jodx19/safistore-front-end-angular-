import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root',
})
export class AuthGuard {
  constructor(private authService: AuthService, private router: Router) {}

  canActivate(): boolean {
    const user = this.authService.getCurrentUser();
    
    if (this.authService.isAuthenticated() && user) {
      // An expired access token is recoverable when a refresh token exists —
      // authInterceptor will refresh it on the next API call.
      if (user.expiresAt) {
        const expiryDate = new Date(user.expiresAt);
        const hasRefreshToken = !!this.authService.getRefreshToken();
        if (!Number.isNaN(expiryDate.getTime()) && expiryDate <= new Date() && !hasRefreshToken) {
          this.authService.logout();
          return false;
        }
      }
      return true;
    }

    this.router.navigate(['/auth/login']);
    return false;
  }
}
