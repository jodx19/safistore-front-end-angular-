import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AdminGuard } from './admin-guard';
import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';

describe('AdminGuard', () => {
  let guard: AdminGuard;
  let authService: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;
  let notification: jasmine.SpyObj<NotificationService>;

  beforeEach(() => {
    authService = jasmine.createSpyObj('AuthService', ['isAdmin']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    notification = jasmine.createSpyObj('NotificationService', ['showError']);

    TestBed.configureTestingModule({
      providers: [
        AdminGuard,
        { provide: AuthService, useValue: authService },
        { provide: Router, useValue: router },
        { provide: NotificationService, useValue: notification },
      ],
    });
    guard = TestBed.inject(AdminGuard);
  });

  it('allows administrators', () => {
    authService.isAdmin.and.returnValue(true);
    expect(guard.canActivate()).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('blocks non-admins, notifies them and returns to the storefront', () => {
    authService.isAdmin.and.returnValue(false);
    expect(guard.canActivate()).toBe(false);
    expect(notification.showError).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/products']);
  });
});
