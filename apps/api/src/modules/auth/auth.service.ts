import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { IsNull, Not, type EntityManager } from 'typeorm';
import type { z } from 'zod';
import type {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '@filametris/shared';
import { env } from '../../config/env.js';
import { dataSource } from '../../database/data-source.js';
import type { AuthInfo } from '../../lib/context.js';
import { isValidTimeZone } from '../../lib/dates.js';
import { AppError, badRequest, conflict, unauthorized } from '../../lib/errors.js';
import { sendMail } from '../../lib/mailer.js';
import { OrganizationMember } from '../organizations/organization-member.entity.js';
import { Organization } from '../organizations/organization.entity.js';
import { createOrganization } from '../organizations/organizations.service.js';
import { AuthSession } from './auth-session.entity.js';
import { PasswordResetToken } from './password-reset-token.entity.js';
import { generateOpaqueToken, hashToken, signAccessToken } from './tokens.js';
import { User } from './user.entity.js';

type Out<S extends z.ZodType> = z.output<S>;

const ARGON_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}

export interface IssuedSession {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  auth: AuthInfo;
}

let dummy: Promise<string> | null = null;
const dummyHash = () => (dummy ??= hashPassword(randomUUID()));

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON_OPTIONS);
}

async function membershipFor(manager: EntityManager, userId: string) {
  const member = await manager.getRepository(OrganizationMember).findOne({
    where: { userId },
    relations: { organization: true },
    order: { createdAt: 'ASC' },
  });
  if (!member) throw unauthorized('Usuário sem empresa vinculada.');
  return member;
}

async function issueSession(
  manager: EntityManager,
  auth: AuthInfo,
  client: ClientInfo,
  familyId: string = randomUUID(),
): Promise<IssuedSession> {
  const { token, hash } = generateOpaqueToken();
  const refreshExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  await manager.getRepository(AuthSession).insert({
    userId: auth.userId,
    organizationId: auth.organizationId,
    refreshTokenHash: hash,
    familyId,
    expiresAt: refreshExpiresAt,
    userAgent: client.userAgent?.slice(0, 300) ?? null,
    ip: client.ip,
  });
  return { accessToken: signAccessToken(auth), refreshToken: token, refreshExpiresAt, auth };
}

export async function register(
  input: Out<typeof registerSchema>,
  client: ClientInfo,
): Promise<IssuedSession> {
  return dataSource.transaction(async (manager) => {
    const users = manager.getRepository(User);
    const exists = await users
      .createQueryBuilder('u')
      .where('lower(u.email) = lower(:email)', { email: input.email })
      .getExists();
    if (exists) throw conflict('Já existe uma conta com este e-mail.');
    const user = await users.save(
      users.create({
        name: input.name,
        email: input.email,
        passwordHash: await hashPassword(input.password),
      }),
    );
    const org = await createOrganization(manager, input.organizationName, user.id);
    return issueSession(
      manager,
      { userId: user.id, organizationId: org.id, role: 'owner', timezone: org.timezone },
      client,
    );
  });
}

export async function login(
  input: Out<typeof loginSchema>,
  client: ClientInfo,
): Promise<IssuedSession> {
  const manager = dataSource.manager;
  const user = await manager
    .getRepository(User)
    .createQueryBuilder('u')
    .addSelect('u.passwordHash')
    .where('lower(u.email) = lower(:email)', { email: input.email })
    .getOne();
  // Always verify a hash to keep response time similar for unknown e-mails.
  const hash = user?.passwordHash ?? (await dummyHash());
  const valid = await argon2.verify(hash, input.password).catch(() => false);
  if (!user || !valid)
    throw new AppError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha incorretos.');
  const member = await membershipFor(manager, user.id);
  await manager.getRepository(User).update(user.id, { lastLoginAt: new Date() });
  return issueSession(
    manager,
    {
      userId: user.id,
      organizationId: member.organizationId,
      role: member.role,
      timezone: member.organization.timezone,
    },
    client,
  );
}

/** Rotates the refresh token. Reusing an already rotated token revokes the whole family. */
export async function refresh(
  refreshToken: string | undefined,
  client: ClientInfo,
): Promise<IssuedSession> {
  if (!refreshToken) throw unauthorized();
  const result = await dataSource.transaction(async (manager) => {
    const sessions = manager.getRepository(AuthSession);
    const session = await sessions.findOne({
      where: { refreshTokenHash: hashToken(refreshToken) },
      lock: { mode: 'pessimistic_write' },
    });
    if (!session) return { error: unauthorized() };
    if (session.revokedAt || session.rotatedAt) {
      // Reuse of an old token: revoke the whole family (committed before answering 401).
      await sessions.update(
        { familyId: session.familyId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
      return { error: unauthorized('Sessão encerrada por segurança. Entre novamente.') };
    }
    if (session.expiresAt.getTime() <= Date.now()) return { error: unauthorized() };
    await sessions.update(session.id, { rotatedAt: new Date() });
    const member = await manager.getRepository(OrganizationMember).findOne({
      where: { userId: session.userId, organizationId: session.organizationId },
      relations: { organization: true },
    });
    if (!member) return { error: unauthorized() };
    const issued = await issueSession(
      manager,
      {
        userId: session.userId,
        organizationId: session.organizationId,
        role: member.role,
        timezone: member.organization.timezone,
      },
      client,
      session.familyId,
    );
    return { issued };
  });
  if ('error' in result && result.error) throw result.error;
  return (result as { issued: IssuedSession }).issued;
}

export async function logout(refreshToken: string | undefined): Promise<void> {
  if (!refreshToken) return;
  const sessions = dataSource.getRepository(AuthSession);
  const session = await sessions.findOne({ where: { refreshTokenHash: hashToken(refreshToken) } });
  if (session)
    await sessions.update(
      { familyId: session.familyId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
}

export async function forgotPassword(input: Out<typeof forgotPasswordSchema>): Promise<void> {
  const manager = dataSource.manager;
  const user = await manager
    .getRepository(User)
    .createQueryBuilder('u')
    .where('lower(u.email) = lower(:email)', { email: input.email })
    .getOne();
  if (!user) return; // Same response for unknown e-mails.
  const tokens = manager.getRepository(PasswordResetToken);
  await tokens.update({ userId: user.id, usedAt: IsNull() }, { usedAt: new Date() });
  const { token, hash } = generateOpaqueToken();
  await tokens.insert({
    userId: user.id,
    tokenHash: hash,
    expiresAt: new Date(Date.now() + env.PASSWORD_RESET_TTL_MINUTES * 60_000),
  });
  const link = `${env.WEB_URL}/redefinir-senha?token=${encodeURIComponent(token)}`;
  await sendMail(
    user.email,
    'Filametris — redefinição de senha',
    `Olá, ${user.name}.\n\nRecebemos um pedido para redefinir sua senha. Use o link abaixo em até ${env.PASSWORD_RESET_TTL_MINUTES} minutos:\n\n${link}\n\nSe você não fez esse pedido, ignore este e-mail.`,
    `<p>Olá, ${escapeHtml(user.name)}.</p><p>Recebemos um pedido para redefinir sua senha. Use o link abaixo em até ${env.PASSWORD_RESET_TTL_MINUTES} minutos:</p><p><a href="${link}">Redefinir senha</a></p><p>Se você não fez esse pedido, ignore este e-mail.</p>`,
  );
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
}

export async function resetPassword(input: Out<typeof resetPasswordSchema>): Promise<void> {
  await dataSource.transaction(async (manager) => {
    const tokens = manager.getRepository(PasswordResetToken);
    const record = await tokens.findOne({
      where: { tokenHash: hashToken(input.token) },
      lock: { mode: 'pessimistic_write' },
    });
    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw badRequest('Link de recuperação inválido ou expirado. Solicite um novo.');
    }
    await tokens.update(record.id, { usedAt: new Date() });
    await manager
      .getRepository(User)
      .update(record.userId, { passwordHash: await hashPassword(input.password) });
    await manager
      .getRepository(AuthSession)
      .update({ userId: record.userId, revokedAt: IsNull() }, { revokedAt: new Date() });
  });
}

/**
 * Changes the password and signs out every other device: sessions of other refresh-token
 * families are revoked; the family of the current cookie (if any) stays valid.
 */
export async function changePassword(
  auth: AuthInfo,
  input: Out<typeof changePasswordSchema>,
  currentRefreshToken?: string,
): Promise<void> {
  const users = dataSource.getRepository(User);
  const user = await users
    .createQueryBuilder('u')
    .addSelect('u.passwordHash')
    .where('u.id = :id', { id: auth.userId })
    .getOne();
  if (!user) throw unauthorized();
  const valid = await argon2.verify(user.passwordHash, input.currentPassword).catch(() => false);
  if (!valid)
    throw new AppError(422, 'INVALID_PASSWORD', 'A senha atual está incorreta.', [
      { path: 'currentPassword', message: 'A senha atual está incorreta.' },
    ]);
  const passwordHash = await hashPassword(input.newPassword);
  await dataSource.transaction(async (manager) => {
    await manager.getRepository(User).update(user.id, { passwordHash });
    const sessions = manager.getRepository(AuthSession);
    const current = currentRefreshToken
      ? await sessions.findOne({
          where: { refreshTokenHash: hashToken(currentRefreshToken), userId: user.id },
        })
      : null;
    await sessions.update(
      current
        ? { userId: user.id, revokedAt: IsNull(), familyId: Not(current.familyId) }
        : { userId: user.id, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  });
}

export async function me(auth: AuthInfo) {
  const user = await dataSource.getRepository(User).findOneBy({ id: auth.userId });
  const org = await dataSource.getRepository(Organization).findOneBy({ id: auth.organizationId });
  if (!user || !org) throw unauthorized();
  return {
    user: { id: user.id, name: user.name, email: user.email, timezone: user.timezone },
    organization: {
      id: org.id,
      name: org.name,
      currency: org.currency,
      timezone: org.timezone,
      role: auth.role,
    },
  };
}

export async function updateProfile(auth: AuthInfo, input: Out<typeof updateProfileSchema>) {
  if (input.timezone && !isValidTimeZone(input.timezone))
    throw badRequest('Fuso horário inválido.');
  await dataSource.transaction(async (manager) => {
    await manager.getRepository(User).update(auth.userId, {
      name: input.name,
      ...(input.timezone ? { timezone: input.timezone } : {}),
    });
    if (input.organizationName && ['owner', 'admin'].includes(auth.role)) {
      await manager
        .getRepository(Organization)
        .update(auth.organizationId, { name: input.organizationName });
    }
  });
  return me(auth);
}
