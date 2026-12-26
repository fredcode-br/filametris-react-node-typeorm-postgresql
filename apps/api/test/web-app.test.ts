import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';

const dist = mkdtempSync(path.join(tmpdir(), 'filametris-web-'));
mkdirSync(path.join(dist, 'assets'));
writeFileSync(path.join(dist, 'index.html'), '<html><script>let a=1</script>app</html>');
writeFileSync(path.join(dist, 'assets', 'app-1.js'), 'console.log(1)');

describe('web app served by the API', () => {
  const app = createApp(dist);

  it('serves client-side routes and allows only the known inline script', async () => {
    const res = await request(app).get('/produtos/123').expect(200);
    expect(res.text).toContain('app</html>');
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.headers['content-security-policy']).toMatch(/script-src 'self' 'sha256-[^']+'/);
  });

  it('caches assets, and answers 404 for missing ones', async () => {
    const res = await request(app).get('/assets/app-1.js').expect(200);
    expect(res.headers['cache-control']).toContain('immutable');
    await request(app).get('/assets/old.js').expect(404);
  });

  it('keeps unknown API routes as JSON errors', async () => {
    const res = await request(app).get('/api/v1/nope').expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    await request(app).get('/health').expect(200, { status: 'ok' });
  });
});

describe('closed registration', () => {
  afterEach(() => {
    env.ALLOW_REGISTRATION = true;
  });

  it('rejects new accounts', async () => {
    env.ALLOW_REGISTRATION = false;
    const res = await request(createApp())
      .post('/api/v1/auth/register')
      .send({
        name: 'X',
        email: 'closed@example.com',
        password: 'Senha1234',
        organizationName: 'X',
      })
      .expect(403);
    expect(res.body.error.message).toContain('fechado');
  });
});
