import { Component, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { AuthClient } from '../../api-client/api-client';
import { NotificationService } from '../../services/notification.service';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './forgot-password.html',
  styleUrls: ['./forgot-password.css'],
})
export class ForgotPasswordComponent implements OnDestroy {
  email = '';
  isSubmitting = false;
  emailSent = false;

  private destroy$ = new Subject<void>();

  constructor(
    private authClient: AuthClient,
    private notificationService: NotificationService
  ) {}

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  submitEmail(): void {
    const email = this.email?.trim() ?? '';
    if (!email) {
      this.notificationService.showError('Please enter your email address.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      this.notificationService.showError('Please enter a valid email address.');
      return;
    }

    this.isSubmitting = true;
    this.email = email;

    this.authClient
      .forgotPassword(email)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.isSubmitting = false;
          this.emailSent = true;
        },
        error: () => {
          // Always show the neutral confirmation to prevent account enumeration.
          this.isSubmitting = false;
          this.emailSent = true;
        },
      });
  }
}
