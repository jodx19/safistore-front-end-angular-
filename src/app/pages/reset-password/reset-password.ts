import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { AuthClient } from '../../api-client/api-client';
import { NotificationService } from '../../services/notification.service';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './reset-password.html',
  styleUrls: ['./reset-password.css'],
})
export class ResetPasswordComponent implements OnInit, OnDestroy {
  email = '';
  token = '';
  newPassword = '';
  confirmPassword = '';
  loading = false;
  isSuccess = false;
  linkError = '';

  private destroy$ = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private authClient: AuthClient,
    private notificationService: NotificationService
  ) {}

  ngOnInit(): void {
    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(params => {
      this.email = `${params['email'] ?? ''}`.trim();
      this.token = `${params['token'] ?? ''}`.trim();

      if (!this.email || !this.token) {
        this.linkError = 'This reset link is missing its email or token. Request a new link to continue.';
        this.notificationService.showError('Invalid or incomplete reset link.');
      } else {
        this.linkError = '';
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  resetPassword(): void {
    if (this.linkError) return;
    if (!this.validateForm()) return;

    this.loading = true;
    this.authClient
      .resetPassword({
        email: this.email,
        token: this.token,
        newPassword: this.newPassword,
        confirmPassword: this.confirmPassword,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: response => {
          this.loading = false;
          if (response?.success === false) {
            this.notificationService.showError(response.message || 'Failed to reset password.');
            return;
          }
          this.isSuccess = true;
          this.notificationService.showSuccess('Password reset successfully.');
          setTimeout(() => this.router.navigate(['/auth/login']), 2500);
        },
        error: error => {
          this.loading = false;
          const message =
            error?.error?.errors?.[0] ||
            error?.error?.message ||
            'Failed to reset password. The link may have expired.';
          this.notificationService.showError(message);
        },
      });
  }

  private validateForm(): boolean {
    const passwordRegex = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

    if (!this.newPassword || this.newPassword.length < 8) {
      this.notificationService.showError('Password must be at least 8 characters.');
      return false;
    }
    if (!passwordRegex.test(this.newPassword)) {
      this.notificationService.showError('Password must contain an uppercase letter, a number and a special character.');
      return false;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.notificationService.showError('Passwords do not match.');
      return false;
    }
    return true;
  }

  get isPasswordValid(): boolean {
    const passwordRegex = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
    return passwordRegex.test(this.newPassword) && this.newPassword.length >= 8;
  }

  get doPasswordsMatch(): boolean {
    return this.confirmPassword.length > 0 && this.newPassword === this.confirmPassword;
  }
}
