import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/theme';
import i18n from '@/lib/i18n';
import { LoginPage } from './LoginPage';
import { mapAuthErrorKey } from './auth-errors';

const mockSignInWithPassword = vi.fn();

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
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
    expect(mapAuthErrorKey({ status: 429 })).toBe('auth.errors.rateLimited');
    expect(mapAuthErrorKey({ message: 'Unknown failure' })).toBe('auth.errors.generic');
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
});
