import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';

export const app = createApp();

export interface TestUser {
  token: string;
  cookie: string;
  email: string;
  password: string;
  organizationId: string;
  api: {
    get: (url: string) => request.Test;
    post: (url: string, body?: object) => request.Test;
    put: (url: string, body?: object) => request.Test;
    patch: (url: string, body?: object) => request.Test;
    delete: (url: string) => request.Test;
  };
}

export async function registerUser(name = 'Teste'): Promise<TestUser> {
  const email = `${name.toLowerCase().replace(/\W/g, '')}-${randomUUID().slice(0, 8)}@example.com`;
  const password = 'Senha1234';
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name, email, password, organizationName: `${name} 3D` })
    .expect(201);
  const token = res.body.accessToken as string;
  const cookie = (res.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
  const auth = (t: request.Test) => t.set('Authorization', `Bearer ${token}`);
  return {
    token,
    cookie,
    email,
    password,
    organizationId: res.body.organization.id,
    api: {
      get: (url) => auth(request(app).get(`/api/v1${url}`)),
      post: (url, body) => auth(request(app).post(`/api/v1${url}`)).send(body ?? {}),
      put: (url, body) => auth(request(app).put(`/api/v1${url}`)).send(body ?? {}),
      patch: (url, body) => auth(request(app).patch(`/api/v1${url}`)).send(body ?? {}),
      delete: (url) => auth(request(app).delete(`/api/v1${url}`)),
    },
  };
}

export async function unitId(user: TestUser, code: string): Promise<string> {
  const res = await user.api.get('/units').expect(200);
  const unit = (res.body.data as { id: string; code: string }[]).find((u) => u.code === code);
  if (!unit) throw new Error(`unit ${code} not found`);
  return unit.id;
}

export async function materialId(user: TestUser, name = 'PLA'): Promise<string> {
  const res = await user.api.get('/filament-materials').expect(200);
  return (res.body.data as { id: string; name: string }[]).find((m) => m.name === name)!.id;
}

export async function createFilament(user: TestUser, overrides: object = {}) {
  const res = await user.api
    .post('/filaments', {
      name: 'PLA Preto',
      materialId: await materialId(user),
      diameterMm: '1.75',
      spoolPrice: '90',
      netWeightKg: '1',
      ...overrides,
    })
    .expect(201);
  return res.body;
}

export async function createPrinter(user: TestUser, overrides: object = {}) {
  const res = await user.api
    .post('/printers', {
      name: 'Impressora A',
      acquisitionValue: '4000',
      residualValue: '1000',
      lifespanHours: '6000',
      lifetimeMaintenanceCost: '1200',
      powerWatts: '150',
      ...overrides,
    })
    .expect(201);
  return res.body;
}

/** Category (with a fresh 3-letter code) and color for creating products. */
export async function productRefs(user: TestUser, code?: string, colorCode = 'COL') {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const c =
    code ??
    Array.from({ length: 3 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
  const cat = await user.api
    .post('/product-categories', { name: `Categoria ${c}`, code: c })
    .expect(201);
  const colors = (await user.api.get('/product-colors')).body.data as {
    id: string;
    code: string;
  }[];
  return {
    categoryId: cat.body.id as string,
    colorId: colors.find((x) => x.code === colorCode)!.id,
  };
}
