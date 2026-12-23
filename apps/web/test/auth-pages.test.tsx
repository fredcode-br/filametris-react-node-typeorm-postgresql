import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../src/lib/auth';
import { LoginPage } from '../src/pages/auth/auth-pages';

afterEach(() => vi.restoreAllMocks());

describe('LoginPage', () => {
  it('validates the form in Portuguese before calling the API', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 401 }));
    const router = createMemoryRouter([{ path: '/', element: <LoginPage /> }]);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Informe um e-mail válido.')).toBeInTheDocument();
    expect(screen.getByText('Informe a senha.')).toBeInTheDocument();
    // Only the session restore call happened; no login request with invalid data.
    expect(fetchMock.mock.calls.every(([url]) => String(url).endsWith('/auth/refresh'))).toBe(true);
  });
});
