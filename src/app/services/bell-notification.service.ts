import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, Subscription, catchError, interval, of, switchMap } from 'rxjs';
import { NormalizedNotificationList, NotificationClient, NotificationDto } from '../api-client/api-client';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class BellNotificationService implements OnDestroy {
  private _notifications = new BehaviorSubject<NotificationDto[]>([]);
  private _unreadCount = new BehaviorSubject<number>(0);
  private _pollingSub?: Subscription;
  private _immediateSub?: Subscription;

  readonly notifications$ = this._notifications.asObservable();
  readonly unreadCount$ = this._unreadCount.asObservable();

  constructor(
    private notificationClient: NotificationClient,
    private authService: AuthService
  ) {
    this.authService.currentUser$.subscribe(user => {
      if (user) {
        this.startPolling();
      } else {
        this.stopPolling();
        this._notifications.next([]);
        this._unreadCount.next(0);
      }
    });
  }

  private startPolling() {
    this.stopPolling();
    this._pollingSub = interval(30000)
      .pipe(
        // Keep polling alive even if one request fails (e.g. temporary network error).
        switchMap(() => this.notificationClient.getNotifications().pipe(catchError(() => of(null)))),
        // Normalised payload: { success, data: NotificationDto[], unreadCount }.
      )
      .subscribe(resp => {
        if (resp) this.apply(resp);
      });
    // Fetch immediately on login instead of waiting for the first 30s tick.
    this._immediateSub = this.notificationClient
      .getNotifications()
      .pipe(catchError(() => of(null)))
      .subscribe(resp => {
        if (resp) this.apply(resp);
      });
  }

  private apply(resp: NormalizedNotificationList): void {
    this._notifications.next(resp.data);
    this._unreadCount.next(resp.unreadCount);
  }

  private stopPolling() {
    this._pollingSub?.unsubscribe();
    this._pollingSub = undefined;
    this._immediateSub?.unsubscribe();
    this._immediateSub = undefined;
  }

  markAsRead(id: number) {
    this.notificationClient.markAsRead(id).subscribe({
      next: () => {
        const current = this._notifications.value.map(n =>
          n.id === id ? { ...n, isRead: true } : n
        );
        this._notifications.next(current);
        this._unreadCount.next(current.filter(n => !n.isRead).length);
      },
      error: () => {
        /* error interceptor surfaces the message */
      },
    });
  }

  markAllAsRead() {
    this.notificationClient.markAllAsRead().subscribe({
      next: () => {
        const current = this._notifications.value.map(n => ({ ...n, isRead: true }));
        this._notifications.next(current);
        this._unreadCount.next(0);
      },
      error: () => {
        /* error interceptor surfaces the message */
      },
    });
  }

  ngOnDestroy() {
    this.stopPolling();
  }
}
