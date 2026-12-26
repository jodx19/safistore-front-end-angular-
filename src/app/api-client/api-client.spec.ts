import {
  normalizeAuthResponse,
  normalizeNotificationList,
  normalizeOrderStatus,
  getUserRoles,
} from './api-client';

describe('normalizeAuthResponse', () => {
  it('unwraps the live ApiResponse<AuthResponse> envelope', () => {
    const result = normalizeAuthResponse({
      success: true,
      data: {
        success: true,
        message: 'Login successful',
        accessToken: 'access-1',
        refreshToken: 'refresh-1',
        accessTokenExpiry: '2026-12-25T15:00:00Z',
        user: { id: 4, firstName: 'admin', lastName: 'store', email: 'admin@safistore.com', roles: ['Admin'] },
        errors: [],
      },
      message: 'Operation successful',
      timestamp: '2026-12-25T14:00:00Z',
    });

    expect(result).toEqual({
      success: true,
      message: 'Login successful',
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      accessTokenExpiry: '2026-12-25T15:00:00Z',
      user: { id: 4, firstName: 'admin', lastName: 'store', email: 'admin@safistore.com', roles: ['Admin'] },
      errors: [],
    });
  });

  it('keeps a flat legacy AuthResponse as-is', () => {
    const flat = {
      success: true,
      message: 'Login successful',
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
    };
    expect(normalizeAuthResponse(flat)).toBe(flat);
  });

  it('marks the envelope as failed when the nested AuthResponse failed', () => {
    const result = normalizeAuthResponse({
      success: true,
      data: { success: false, message: 'Registration failed', errors: ['Email already registered'] },
    });
    expect(result.success).toBeFalse();
    expect(result.message).toBe('Registration failed');
    expect(result.errors).toEqual(['Email already registered']);
  });
});

describe('normalizeNotificationList', () => {
  const item = {
    id: 3,
    type: 'order_status',
    message: 'Order #2 status updated to Processing',
    relatedOrderId: 2,
    isRead: false,
    createdAt: '2026-12-25T14:30:00Z',
  };

  it('unwraps the live nested { data: { notifications, unreadCount } } shape', () => {
    const result = normalizeNotificationList({
      success: true,
      data: { notifications: [item], unreadCount: 1 },
      message: 'Notifications retrieved',
    });
    expect(result.success).toBeTrue();
    expect(result.data).toEqual([item]);
    expect(result.unreadCount).toBe(1);
  });

  it('keeps the flat legacy { data: [...], unreadCount } shape working', () => {
    const result = normalizeNotificationList({ success: true, data: [item], unreadCount: 4 });
    expect(result.data).toEqual([item]);
    expect(result.unreadCount).toBe(4);
  });

  it('derives unreadCount from items when the server omits it', () => {
    const read = { ...item, id: 4, isRead: true };
    const result = normalizeNotificationList({ success: true, data: { notifications: [item, read] } });
    expect(result.unreadCount).toBe(1);
  });

  it('handles an empty or malformed payload', () => {
    expect(normalizeNotificationList(null)).toEqual({ success: false, data: [], unreadCount: 0 });
    expect(normalizeNotificationList({ success: true, data: { notifications: [], unreadCount: 0 } }))
      .toEqual({ success: true, data: [], unreadCount: 0 });
  });
});

describe('getUserRoles', () => {
  it('reads the auth roles array', () => {
    expect(getUserRoles({ roles: ['Admin'] })).toEqual(['Admin']);
  });

  it('reads the admin-listing single role string', () => {
    expect(getUserRoles({ role: 'Customer' })).toEqual(['Customer']);
  });

  it('ignores blank or missing roles', () => {
    expect(getUserRoles({ role: '' })).toEqual([]);
    expect(getUserRoles({ role: '  ' })).toEqual([]);
    expect(getUserRoles({})).toEqual([]);
    expect(getUserRoles(null)).toEqual([]);
  });

  it('prefers the roles array when both shapes are present', () => {
    expect(getUserRoles({ roles: ['Admin', 'Admin'], role: 'Customer' })).toEqual(['Admin']);
  });
});

describe('normalizeOrderStatus', () => {
  it('maps the legacy confirmed status to Pending', () => {
    expect(normalizeOrderStatus('confirmed')).toBe('Pending');
    expect(normalizeOrderStatus('Confirmed')).toBe('Pending');
  });

  it('canonicalises casing for known statuses', () => {
    expect(normalizeOrderStatus('processing')).toBe('Processing');
    expect(normalizeOrderStatus('CANCELLED')).toBe('Cancelled');
  });

  it('returns an empty string for blank values', () => {
    expect(normalizeOrderStatus(null)).toBe('');
    expect(normalizeOrderStatus(undefined)).toBe('');
  });
});
