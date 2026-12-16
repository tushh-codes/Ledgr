import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/theme';
import { WEB_ROUTES } from '@/config/constants';
import i18n from '@/lib/i18n';
import { LoginPage } from './LoginPage';
import { ProtectedRoute } from './RouteGuards';
import { SignupPage } from './SignupPage';
import { AuthContext, type AuthContextValue } from './auth-context';
import { extractAuthCallbackError, mapAuthErrorKey } from './auth-errors';

const mockSignInWithPassword = vi.fn();
const mockSignUp = vi.fn();
const mockResend = vi.fn();

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      signUp: mockSignUp,
      resend: mockResend,
    },
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderLoginPage() {
  return render(
    <I18nextProvider i18n={i18n}>
      <ThemeProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </ThemeProvider>
    </I18nextProvider>,
  );
}

describe('mapAuthErrorKey', () => {
  it('maps common Supabase auth errors to friendly i18n keys', () => {
    expect(mapAuthErrorKey({ message: 'Invalid login credentials' })).toBe(
      'auth.errors.invalidCredentials',
    );
    expect(mapAuthErrorKey({ code: 'user_already_exists' })).toBe('auth.errors.userAlreadyExists');
    expect(mapAuthErrorKey({ code: 'email_exists' })).toBe('auth.errors.userAlreadyExists');
    expect(mapAuthErrorKey({ code: 'identity_already_exists' })).toBe(
      'auth.errors.userAlreadyExists',
    );
    expect(mapAuthErrorKey({ code: 'over_email_send_rate_limit', status: 429 })).toBe(
      'auth.errors.emailRateLimited',
    );
    expect(mapAuthErrorKey({ status: 429 })).toBe('auth.errors.rateLimited');
    expect(mapAuthErrorKey({ code: 'otp_expired' })).toBe('auth.errors.otpExpired');
    expect(mapAuthErrorKey({ code: 'email_address_invalid' })).toBe('auth.errors.invalidEmail');
    expect(mapAuthErrorKey({ code: 'signup_disabled' })).toBe('auth.errors.signupDisabled');
    expect(mapAuthErrorKey({ message: 'Unknown failure' })).toBe('auth.errors.generic');
  });

  it('extracts Supabase callback error parameters from search or hash', () => {
    expect(
      extractAuthCallbackError(
        '?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
        '',
      ),
    ).toEqual({
      code: 'otp_expired',
      description: 'Email link is invalid or has expired',
    });

    expect(extractAuthCallbackError('', '#error_description=Something+went+wrong')).toEqual({
      description: 'Something went wrong',
    });

    expect(extractAuthCallbackError('', '')).toBeNull();
  });
});

describe('LoginPage', () => {
  it('validates empty fields inline and toggles password visibility', async () => {
    renderLoginPage();

    const passwordInput = screen.getByLabelText(/password/i, { selector: 'input' });
    expect(passwordInput).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/please enter your email address/i)).toBeInTheDocument();
    expect(await screen.findByText(/please enter your password/i)).toBeInTheDocument();
    expect(mockSignInWithPassword).not.toHaveBeenCalled();
  });

  it('submits valid credentials and shows mapped error if login fails', async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      error: { message: 'Invalid login credentials' },
    });

    renderLoginPage();

    fireEvent.input(screen.getByLabelText(/email address/i), {
      target: { value: 'owner@ledgr.app' },
    });
    fireEvent.input(screen.getByLabelText(/password/i, { selector: 'input' }), {
      target: { value: 'wrong-password-123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(mockSignInWithPassword).toHaveBeenCalledWith({
        email: 'owner@ledgr.app',
        password: 'wrong-password-123',
      });
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(/incorrect email or password/i);
  });

  it('displays localized error when redirected with expired verification callback params', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <MemoryRouter
            initialEntries={[
              '/login?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
            ]}
          >
            <LoginPage />
          </MemoryRouter>
        </ThemeProvider>
      </I18nextProvider>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/verification or reset link has expired/i);
  });

  it('offers resend confirmation email when login fails with email_not_confirmed', async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      error: { code: 'email_not_confirmed', message: 'Email not confirmed' },
    });
    mockResend.mockResolvedValueOnce({ error: null });

    renderLoginPage();

    fireEvent.input(screen.getByLabelText(/email address/i), {
      target: { value: 'pending@ledgr.app' },
    });
    fireEvent.input(screen.getByLabelText(/password/i, { selector: 'input' }), {
      target: { value: 'StrongPass#123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/confirm your email address/i);
    fireEvent.click(screen.getByRole('button', { name: /resend confirmation email/i }));

    await waitFor(() => {
      expect(mockResend).toHaveBeenCalledWith({
        type: 'signup',
        email: 'pending@ledgr.app',
        options: {
          emailRedirectTo: `${window.location.origin}/app`,
        },
      });
    });
  });
});

describe('SignupPage', () => {
  it('passes full_name metadata and absolute redirect URL on signup and supports resend', async () => {
    mockSignUp.mockResolvedValueOnce({
      data: { user: { id: 'u1', identities: [{ id: 'i1' }] }, session: null },
      error: null,
    });
    mockResend.mockResolvedValueOnce({ error: null });

    render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <MemoryRouter>
            <SignupPage />
          </MemoryRouter>
        </ThemeProvider>
      </I18nextProvider>,
    );

    fireEvent.input(screen.getByLabelText(/full name/i), {
      target: { value: 'Ramesh Sharma' },
    });
    fireEvent.input(screen.getByLabelText(/email address/i), {
      target: { value: 'ramesh@ledgr.app' },
    });
    fireEvent.input(screen.getByLabelText(/password/i, { selector: 'input' }), {
      target: { value: 'StrongPass#123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(mockSignUp).toHaveBeenCalledWith({
        email: 'ramesh@ledgr.app',
        password: 'StrongPass#123',
        options: {
          data: { full_name: 'Ramesh Sharma' },
          emailRedirectTo: `${window.location.origin}/app`,
        },
      });
    });

    expect(await screen.findByText(/check your email/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /resend confirmation email/i }));
    await waitFor(() => {
      expect(mockResend).toHaveBeenCalledWith({
        type: 'signup',
        email: 'ramesh@ledgr.app',
        options: {
          emailRedirectTo: `${window.location.origin}/app`,
        },
      });
    });
  });

  it('shows existing account error instead of fake email prompt when Supabase returns empty identities', async () => {
    mockSignUp.mockResolvedValueOnce({
      data: { user: { id: 'u1', identities: [] }, session: null },
      error: null,
    });

    render(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <MemoryRouter>
            <SignupPage />
          </MemoryRouter>
        </ThemeProvider>
      </I18nextProvider>,
    );

    fireEvent.input(screen.getByLabelText(/full name/i), {
      target: { value: 'Existing User' },
    });
    fireEvent.input(screen.getByLabelText(/email address/i), {
      target: { value: 'existing@ledgr.app' },
    });
    fireEvent.input(screen.getByLabelText(/password/i, { selector: 'input' }), {
      target: { value: 'StrongPass#123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /account with this email already exists/i,
    );
    expect(screen.queryByText(/check your email/i)).not.toBeInTheDocument();
  });
});

describe('ProtectedRoute', () => {
  it('preserves auth callback error search/hash when redirecting to login', () => {
    const authValue: AuthContextValue = {
      session: null,
      user: null,
      isLoading: false,
      isRecovery: false,
      clearRecovery: vi.fn(),
      signOut: vi.fn(),
    };

    function LoginSpy() {
      const location = useLocation();
      return (
        <div data-testid="login-location">
          {location.pathname}
          {location.search}
        </div>
      );
    }

    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter
          initialEntries={[
            '/app?error=access_denied&error_code=otp_expired&error_description=Expired',
          ]}
        >
          <Routes>
            <Route element={<ProtectedRoute />}>
              <Route path={WEB_ROUTES.APP} element={<div>App</div>} />
            </Route>
            <Route path={WEB_ROUTES.LOGIN} element={<LoginSpy />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(screen.getByTestId('login-location')).toHaveTextContent(
      '/login?error=access_denied&error_code=otp_expired&error_description=Expired',
    );
  });
});
