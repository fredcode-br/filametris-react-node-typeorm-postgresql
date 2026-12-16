import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { sentMails } from '../src/lib/mailer.js';
import { app, registerUser } from './helpers.js';

describe('authentication', () => {
  it('registers with organization defaults and returns the profile', async () => {
    const user = await registerUser('Ana');
    const me = await user.api.get('/auth/me').expect(200);
    expect(me.body.user.email).toBe(user.email);
    expect(me.body.organization.role).toBe('owner');
    const settings = await user.api.get('/settings').expect(200);
    expect(settings.body.defaultDirectProfileId).toBeTruthy();
    const categories = await user.api.get('/expense-categories').expect(200);
    expect(categories.body.data).toHaveLength(14);
  });

  it('rejects duplicate e-mail (case-insensitive) and weak passwords', async () => {
    const user = await registerUser('Bia');
    await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'X',
        email: user.email.toUpperCase(),
        password: 'Senha1234',
        organizationName: 'X',
      })
      .expect(409);
    const weak = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'X', email: 'weak@example.com', password: '123', organizationName: 'X' })
      .expect(422);
    expect(weak.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in, rejects wrong password and protects routes', async () => {
    const user = await registerUser('Caio');
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'errada123' })
      .expect(401);
    const ok = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    expect(ok.body.accessToken).toBeTruthy();
    await request(app).get('/api/v1/filaments').expect(401);
    await request(app).get('/api/v1/filaments').set('Authorization', 'Bearer invalid').expect(401);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const user = await registerUser('Duda');
    const first = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', user.cookie)
      .expect(200);
    const newCookie = (first.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    expect(newCookie).not.toBe(user.cookie);
    // Reusing the old token: rejected and the whole family is revoked.
    await request(app).post('/api/v1/auth/refresh').set('Cookie', user.cookie).expect(401);
    await request(app).post('/api/v1/auth/refresh').set('Cookie', newCookie).expect(401);
  });

  it('logout revokes the session', async () => {
    const user = await registerUser('Edu');
    await request(app).post('/api/v1/auth/logout').set('Cookie', user.cookie).expect(204);
    await request(app).post('/api/v1/auth/refresh').set('Cookie', user.cookie).expect(401);
  });

  it('resets the password with a single-use e-mailed token', async () => {
    const user = await registerUser('Fabi');
    await request(app).post('/api/v1/auth/forgot-password').send({ email: user.email }).expect(202);
    await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'ninguem@example.com' })
      .expect(202);
    const mail = sentMails.filter((m) => m.to === user.email).pop();
    const token = decodeURIComponent(/token=([^\s]+)/.exec(mail!.text)![1]!);
    await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token, password: 'NovaSenha9' })
      .expect(204);
    await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token, password: 'OutraSenha9' })
      .expect(400);
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'NovaSenha9' })
      .expect(200);
    // Sessions opened before the reset are revoked.
    await request(app).post('/api/v1/auth/refresh').set('Cookie', user.cookie).expect(401);
  });

  it('changes the password only with the current one', async () => {
    const user = await registerUser('Gabi');
    await user.api
      .post('/auth/change-password', { currentPassword: 'errada123', newPassword: 'Outra1234' })
      .expect(422);
    await user.api
      .post('/auth/change-password', { currentPassword: user.password, newPassword: 'Outra1234' })
      .expect(204);
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'Outra1234' })
      .expect(200);
  });

  it('signs out other devices when the password changes', async () => {
    const user = await registerUser('Iara');
    const other = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    const otherCookie = (other.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    await user.api
      .post('/auth/change-password', { currentPassword: user.password, newPassword: 'Outra1234' })
      .set('Cookie', user.cookie)
      .expect(204);
    await request(app).post('/api/v1/auth/refresh').set('Cookie', otherCookie).expect(401);
    await request(app).post('/api/v1/auth/refresh').set('Cookie', user.cookie).expect(200);
  });

  it('updates the profile', async () => {
    const user = await registerUser('Hugo');
    const res = await user.api
      .patch('/auth/me', { name: 'Hugo Silva', organizationName: 'Hugo Prints' })
      .expect(200);
    expect(res.body.user.name).toBe('Hugo Silva');
    expect(res.body.organization.name).toBe('Hugo Prints');
  });
});
