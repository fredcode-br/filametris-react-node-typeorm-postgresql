import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, http, setAccessToken } from '../src/lib/api';

afterEach(() => {
  vi.restoreAllMocks();
  setAccessToken(null);
});

describe('api client', () => {
  it('sends the bearer token and parses JSON', async () => {
    setAccessToken('abc');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
    await expect(http.get('/units', { archived: false, empty: '' })).resolves.toEqual({ ok: 1 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/v1/units?archived=false');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer abc');
  });

  it('turns API errors into ApiError with field errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Inválido',
            details: [{ path: 'name', message: 'Informe o nome.' }],
          },
        }),
        { status: 422 },
      ),
    );
    const err = await http.post('/units', {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).fieldErrors).toEqual({ name: 'Informe o nome.' });
  });

  it('refreshes the session once on 401 and retries', async () => {
    const session = { accessToken: 'new', expiresIn: 900, user: {}, organization: {} };
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(session), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: 2 }), { status: 200 }));
    await expect(http.get('/settings')).resolves.toEqual({ ok: 2 });
    expect(fetchMock.mock.calls[1]![0]).toBe('/api/v1/auth/refresh');
    expect((fetchMock.mock.calls[2]![1]?.headers as Record<string, string>).Authorization).toBe(
      'Bearer new',
    );
  });
});
