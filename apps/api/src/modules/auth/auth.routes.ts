import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '@filametris/shared';
import { Router, type CookieOptions, type Request, type Response } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { env, isTest } from '../../config/env.js';
import { clientIp } from '../../lib/client-ip.js';
import { forbidden } from '../../lib/errors.js';
import { route } from '../../lib/http.js';
import * as auth from './auth.service.js';
import type { IssuedSession } from './auth.service.js';

export const REFRESH_COOKIE = 'fm_rt';
const COOKIE_PATH = '/api/v1/auth';

const cookieOptions = (expires?: Date): CookieOptions => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'lax',
  path: COOKIE_PATH,
  domain: env.COOKIE_DOMAIN,
  ...(expires ? { expires } : {}),
});

const client = (req: Request) => ({ ip: clientIp(req), userAgent: req.get('user-agent') ?? null });

async function respondWithSession(res: Response, session: IssuedSession) {
  res.cookie(REFRESH_COOKIE, session.refreshToken, cookieOptions(session.refreshExpiresAt));
  const profile = await auth.me(session.auth);
  return { accessToken: session.accessToken, expiresIn: env.JWT_ACCESS_TTL_SECONDS, ...profile };
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 10_000 : env.RATE_LIMIT_AUTH_MAX,
  keyGenerator: (req) => ipKeyGenerator(clientIp(req) ?? ''),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: { code: 'TOO_MANY_REQUESTS', message: 'Muitas tentativas. Aguarde alguns minutos.' },
  },
});

export const authRouter = Router();
const tag = 'Autenticação';

route(authRouter, {
  method: 'post',
  path: '/auth/register',
  tag,
  summary: 'Criar conta (usuário e empresa)',
  auth: false,
  status: 201,
  body: registerSchema,
  middlewares: [authLimiter],
  handler: async ({ req, res, body }) => {
    if (!env.ALLOW_REGISTRATION) throw forbidden('O cadastro de novas contas está fechado.');
    return respondWithSession(res, await auth.register(body, client(req)));
  },
});

route(authRouter, {
  method: 'post',
  path: '/auth/login',
  tag,
  summary: 'Entrar',
  auth: false,
  body: loginSchema,
  middlewares: [authLimiter],
  handler: async ({ req, res, body }) =>
    respondWithSession(res, await auth.login(body, client(req))),
});

route(authRouter, {
  method: 'post',
  path: '/auth/refresh',
  tag,
  summary: 'Renovar o token de acesso (cookie httpOnly com rotação)',
  auth: false,
  handler: async ({ req, res }) => {
    try {
      return await respondWithSession(
        res,
        await auth.refresh(req.cookies?.[REFRESH_COOKIE], client(req)),
      );
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE, cookieOptions());
      throw err;
    }
  },
});

route(authRouter, {
  method: 'post',
  path: '/auth/logout',
  tag,
  summary: 'Sair (revoga a sessão)',
  auth: false,
  status: 204,
  handler: async ({ req, res }) => {
    await auth.logout(req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, cookieOptions());
  },
});

route(authRouter, {
  method: 'post',
  path: '/auth/forgot-password',
  tag,
  summary: 'Solicitar e-mail de recuperação de senha',
  auth: false,
  status: 202,
  body: forgotPasswordSchema,
  middlewares: [authLimiter],
  handler: async ({ body }) => {
    await auth.forgotPassword(body);
    return {
      message: 'Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.',
    };
  },
});

route(authRouter, {
  method: 'post',
  path: '/auth/reset-password',
  tag,
  summary: 'Redefinir senha com o token recebido por e-mail',
  auth: false,
  status: 204,
  body: resetPasswordSchema,
  middlewares: [authLimiter],
  handler: async ({ body }) => {
    await auth.resetPassword(body);
  },
});

route(authRouter, {
  method: 'get',
  path: '/auth/me',
  tag,
  summary: 'Usuário e empresa da sessão',
  handler: ({ ctx }) => auth.me(ctx.auth),
});

route(authRouter, {
  method: 'patch',
  path: '/auth/me',
  tag,
  summary: 'Atualizar perfil',
  body: updateProfileSchema,
  handler: ({ ctx, body }) => auth.updateProfile(ctx.auth, body),
});

route(authRouter, {
  method: 'post',
  path: '/auth/change-password',
  tag,
  summary: 'Alterar senha (encerra as sessões dos outros dispositivos)',
  status: 204,
  body: changePasswordSchema,
  handler: async ({ ctx, req, body }) => {
    await auth.changePassword(ctx.auth, body, req.cookies?.[REFRESH_COOKIE]);
  },
});
