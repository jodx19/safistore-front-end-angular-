import { fakeAsync, tick } from '@angular/core/testing';
import { Notification, NotificationService } from './notification.service';

describe('NotificationService', () => {
  let service: NotificationService;
  let latest: Notification[];
  let subscription: { unsubscribe(): void };

  beforeEach(() => {
    service = new NotificationService();
    latest = [];
    subscription = service.notifications$.subscribe(list => (latest = list));
  });

  afterEach(() => subscription.unsubscribe());

  it('publishes a notification and removes it after its duration', fakeAsync(() => {
    service.showSuccess('Saved.', 3000);
    expect(latest.length).toBe(1);
    expect(latest[0].message).toBe('Saved.');
    expect(latest[0].type).toBe('success');

    tick(2999);
    expect(latest.length).toBe(1);
    tick(1);
    expect(latest.length).toBe(0);
  }));

  it('keeps one visible toast for identical active message and type', fakeAsync(() => {
    service.showError('Incorrect password.');
    service.showError('Incorrect password.');
    expect(latest.length).toBe(1);

    // A later distinct message is still shown.
    service.showError('Something else failed.');
    expect(latest.length).toBe(2);
    tick(4000);
    expect(latest.length).toBe(0);
  }));

  it('allows the same text again once the previous toast has expired', fakeAsync(() => {
    service.showError('Try again.');
    tick(4000);
    service.showError('Try again.');
    expect(latest.length).toBe(1);
  }));

  it('ignores blank messages', () => {
    service.showError('   ');
    expect(latest.length).toBe(0);
  });
});
