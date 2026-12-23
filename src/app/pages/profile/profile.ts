import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import {
  AddressClient,
  AddressDto,
  AuthClient,
  OrderClient,
  SaveAddressDto,
  UserDto,
} from '../../api-client/api-client';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './profile.html',
  styleUrls: ['./profile.css'],
})
export class ProfileComponent implements OnInit, OnDestroy {
  profileForm = {
    firstName: '',
    lastName: '',
    email: '',
  };

  passwordForm = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  };

  user: UserDto | null = null;
  addresses: AddressDto[] = [];
  addressForm: SaveAddressDto = this.emptyAddress();
  showAddressForm = false;

  isUpdating = false;
  isChangingPassword = false;
  isSavingAddress = false;
  addressActionId: number | null = null;
  showPasswordForm = false;
  isLoading = true;

  totalOrders = 0;
  memberSince = '—';
  accountStatus = 'Active';

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private notificationService: NotificationService,
    private authClient: AuthClient,
    private orderClient: OrderClient,
    private addressClient: AddressClient,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadProfile();
    this.loadAddresses();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadProfile(): void {
    this.isLoading = true;
    this.authClient
      .me()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: user => {
          this.user = user;
          this.profileForm.firstName = user.firstName || '';
          this.profileForm.lastName = user.lastName || '';
          this.profileForm.email = user.email || '';
          if (user.createdAt) {
            const date = new Date(user.createdAt);
            if (!Number.isNaN(date.getTime())) {
              this.memberSince = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
            }
          }
          this.isLoading = false;
        },
        error: () => {
          this.notificationService.showError('Failed to load profile data.');
          this.isLoading = false;
        },
      });

    this.orderClient
      .getMyOrders()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: response => {
          this.totalOrders = response?.success && Array.isArray(response.data) ? response.data.length : 0;
        },
        error: () => {
          this.totalOrders = 0;
        },
      });
  }

  get roleLabel(): string {
    return (this.user?.roles ?? []).join(', ') || 'Customer';
  }

  private loadAddresses(): void {
    this.addressClient
      .getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.addresses = res?.data ?? [];
        },
        error: () => {
          this.addresses = [];
        },
      });
  }

  private emptyAddress(): SaveAddressDto {
    return {
      label: 'Home',
      fullName: '',
      phoneNumber: '',
      line1: '',
      city: '',
      country: '',
      postalCode: '',
      isDefault: false,
    };
  }

  toggleAddressForm(): void {
    this.showAddressForm = !this.showAddressForm;
    if (this.showAddressForm) {
      this.addressForm = this.emptyAddress();
      this.addressForm.fullName = `${this.profileForm.firstName} ${this.profileForm.lastName}`.trim();
      this.addressForm.country = 'United States';
    }
  }

  saveAddress(): void {
    if (this.isSavingAddress) return;
    const a = this.addressForm;
    if (!a.fullName.trim() || !a.line1.trim() || !a.city.trim() || !a.country.trim() || !a.postalCode.trim()) {
      this.notificationService.showError('Name, street address, city, country and postal code are required.');
      return;
    }

    this.isSavingAddress = true;
    this.addressClient
      .create({
        ...a,
        label: a.label.trim() || 'Home',
        fullName: a.fullName.trim(),
        line1: a.line1.trim(),
        city: a.city.trim(),
        country: a.country.trim(),
        postalCode: a.postalCode.trim(),
        phoneNumber: a.phoneNumber?.trim() || undefined,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.isSavingAddress = false;
          if (res?.data) {
            this.addresses = res.data.isDefault
              ? [res.data, ...this.addresses.map(x => ({ ...x, isDefault: false }))]
              : [...this.addresses, res.data];
          } else {
            this.loadAddresses();
          }
          this.showAddressForm = false;
          this.notificationService.showSuccess('Address saved.');
        },
        error: err => {
          this.isSavingAddress = false;
          this.notificationService.showError(
            err?.error?.error?.message || err?.error?.message || 'Could not save the address.'
          );
        },
      });
  }

  setDefaultAddress(address: AddressDto): void {
    if (this.addressActionId !== null || address.isDefault) return;
    this.addressActionId = address.id;
    this.addressClient
      .setDefault(address.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.addressActionId = null;
          this.addresses = this.addresses.map(a => ({ ...a, isDefault: a.id === address.id }));
        },
        error: err => {
          this.addressActionId = null;
          this.notificationService.showError(
            err?.error?.error?.message || err?.error?.message || 'Could not update the default address.'
          );
        },
      });
  }

  deleteAddress(address: AddressDto): void {
    if (this.addressActionId !== null) return;
    if (!window.confirm(`Delete the "${address.label}" address?`)) return;
    this.addressActionId = address.id;
    this.addressClient
      .delete(address.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.addressActionId = null;
          this.addresses = this.addresses.filter(a => a.id !== address.id);
          this.notificationService.showSuccess('Address deleted.');
        },
        error: err => {
          this.addressActionId = null;
          this.notificationService.showError(
            err?.error?.error?.message || err?.error?.message || 'Could not delete the address.'
          );
        },
      });
  }

  updateProfile(): void {
    if (!this.validateProfileForm()) return;

    this.isUpdating = true;
    this.authClient
      .updateProfile({
        firstName: this.profileForm.firstName.trim(),
        lastName: this.profileForm.lastName.trim(),
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: response => {
          this.isUpdating = false;
          if (response?.success) {
            if (response.user) {
              this.user = response.user;
            }
            const current = this.authService.currentUser;
            if (current) {
              this.authService.updateCurrentUser({
                ...current,
                firstName: this.profileForm.firstName.trim(),
                lastName: this.profileForm.lastName.trim(),
              });
            }
            this.notificationService.showSuccess('Profile updated successfully.');
          } else {
            this.notificationService.showError(response?.message || 'Failed to update profile.');
          }
        },
        error: error => {
          this.isUpdating = false;
          const message =
            error?.error?.errors?.[0] ||
            error?.error?.message ||
            error?.error?.error?.message ||
            'Failed to update profile.';
          this.notificationService.showError(message);
        },
      });
  }

  changePassword(): void {
    if (!this.validatePasswordForm()) return;

    this.isChangingPassword = true;
    this.authClient
      .changePassword({
        currentPassword: this.passwordForm.currentPassword,
        newPassword: this.passwordForm.newPassword,
        confirmPassword: this.passwordForm.confirmPassword,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: response => {
          this.isChangingPassword = false;
          if (response?.success) {
            this.notificationService.showSuccess('Password changed successfully.');
            this.passwordForm = { currentPassword: '', newPassword: '', confirmPassword: '' };
            this.showPasswordForm = false;
          } else {
            this.notificationService.showError(response?.message || 'Failed to change password.');
          }
        },
        error: error => {
          this.isChangingPassword = false;
          const message =
            error?.error?.errors?.[0] ||
            error?.error?.message ||
            error?.error?.error?.message ||
            'Failed to change password.';
          this.notificationService.showError(message);
        },
      });
  }

  validateProfileForm(): boolean {
    if (!this.profileForm.firstName?.trim()) {
      this.notificationService.showError('First name is required.');
      return false;
    }
    if (!this.profileForm.lastName?.trim()) {
      this.notificationService.showError('Last name is required.');
      return false;
    }
    return true;
  }

  validatePasswordForm(): boolean {
    if (!this.passwordForm.currentPassword) {
      this.notificationService.showError('Current password is required.');
      return false;
    }
    if (!this.passwordForm.newPassword) {
      this.notificationService.showError('New password is required.');
      return false;
    }
    if (this.passwordForm.newPassword.length < 8) {
      this.notificationService.showError('Password must be at least 8 characters.');
      return false;
    }
    if (this.passwordForm.newPassword !== this.passwordForm.confirmPassword) {
      this.notificationService.showError('Passwords do not match.');
      return false;
    }
    return true;
  }

  logout(): void {
    this.authService.logout();
  }
}
