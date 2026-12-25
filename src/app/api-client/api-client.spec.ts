import { normalizeAuthResponse } from './api-client';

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
