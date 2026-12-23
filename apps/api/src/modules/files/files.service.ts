import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import {
  ALLOWED_MIME_TYPES,
  FILE_LIMITS,
  type FilePurpose,
  PRODUCT_FILE_FORMATS,
} from '@filametris/shared';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { dataSource } from '../../database/data-source.js';
import type { RequestContext } from '../../lib/context.js';
import { AppError, badRequest, notFound } from '../../lib/errors.js';
import { safeName, uploadFolder } from './file-folders.js';
import { StoredFile } from './stored-file.entity.js';
import { storage } from './storage.js';

function sha256File(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(filePath)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')))
      .on('error', reject);
  });
}

export function serializeFile(f: StoredFile) {
  return {
    id: f.id,
    originalName: f.originalName,
    mimeType: f.mimeType,
    sizeBytes: Number(f.sizeBytes),
    purpose: f.purpose,
    createdAt: f.createdAt,
  };
}

/**
 * Multipart file names arrive decoded as Latin-1 ("TrÃªs.png"); browsers send UTF-8.
 * Re-decode when the bytes are valid UTF-8, otherwise keep the name as is.
 */
export function fixFileName(name: string): string {
  if (!/[\u0080-\u00ff]/.test(name) || [...name].some((c) => c.charCodeAt(0) > 0xff)) return name;
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('\ufffd') ? name : decoded;
}

function validate(purpose: FilePurpose, file: Express.Multer.File) {
  if (file.size > FILE_LIMITS[purpose]) {
    throw new AppError(
      413,
      'FILE_TOO_LARGE',
      `Arquivo maior que ${FILE_LIMITS[purpose] / 1024 / 1024} MB.`,
    );
  }
  const ext = path.extname(file.originalname).slice(1).toLowerCase();
  if (purpose === 'product_file') {
    if (!(PRODUCT_FILE_FORMATS as readonly string[]).includes(ext)) {
      throw badRequest('Formato não aceito. Use STL, 3MF, OBJ, GCODE, STEP ou STP.');
    }
    return;
  }
  const allowed = ALLOWED_MIME_TYPES[purpose] as readonly string[];
  if (!allowed.includes(file.mimetype)) {
    throw badRequest(
      purpose === 'receipt'
        ? 'Envie um PDF ou imagem (JPG, PNG, WEBP).'
        : 'Envie uma imagem JPG, PNG ou WEBP.',
    );
  }
}

export async function uploadFile(
  ctx: RequestContext,
  purpose: FilePurpose,
  file: Express.Multer.File | undefined,
) {
  if (!file) throw badRequest('Selecione um arquivo.');
  file.originalname = fixFileName(file.originalname);
  try {
    validate(purpose, file);
    const ext = path
      .extname(file.originalname)
      .toLowerCase()
      .replace(/[^a-z0-9.]/g, '');
    // Temporary place; the file moves to its record's folder once a record uses it.
    const base = safeName(path.basename(file.originalname, path.extname(file.originalname)), 80);
    const key = `${await uploadFolder(ctx)}/${randomUUID().slice(0, 8)} ${base}${ext}`;
    const checksum = await sha256File(file.path);
    await storage().put(key, file.path, file.mimetype);
    const repo = ctx.manager.getRepository(StoredFile);
    const saved = await repo.save(
      repo.create({
        organizationId: ctx.organizationId,
        storageKey: key,
        originalName: file.originalname.slice(0, 255),
        mimeType: file.mimetype.slice(0, 120),
        sizeBytes: String(file.size),
        checksum,
        purpose,
        uploadedBy: ctx.userId,
      }),
    );
    return serializeFile(saved);
  } finally {
    await rm(file.path, { force: true });
  }
}

/** Physical copy of a stored file (used when duplicating records). */
export async function cloneStoredFile(ctx: RequestContext, id: string): Promise<StoredFile> {
  const src = await getOwnedFile(ctx, id);
  const ext = path
    .extname(src.originalName)
    .toLowerCase()
    .replace(/[^a-z0-9.]/g, '');
  const base = safeName(path.basename(src.originalName, path.extname(src.originalName)), 80);
  const key = `${await uploadFolder(ctx)}/${randomUUID().slice(0, 8)} ${base}${ext}`;
  await storage().copy(src.storageKey, key);
  const repo = ctx.manager.getRepository(StoredFile);
  const { id: _id, createdAt: _c, ...data } = src;
  return repo.save(repo.create({ ...data, storageKey: key, uploadedBy: ctx.userId }));
}

export async function getOwnedFile(
  ctx: RequestContext,
  id: string,
  purpose?: FilePurpose,
): Promise<StoredFile> {
  const file = await ctx.manager
    .getRepository(StoredFile)
    .findOne({ where: { id, organizationId: ctx.organizationId } });
  if (!file || (purpose && file.purpose !== purpose)) throw notFound('Arquivo não encontrado.');
  return file;
}

/** Signed URL valid for FILE_URL_TTL_SECONDS. */
export async function fileUrl(ctx: RequestContext, id: string) {
  const file = await getOwnedFile(ctx, id);
  const ttl = env.FILE_URL_TTL_SECONDS;
  const signed = await storage().signedUrl(file.storageKey, file.originalName, ttl);
  const url =
    signed ??
    `${env.API_PUBLIC_URL}/api/v1/files/${file.id}/raw?token=${jwt.sign(
      { fid: file.id, org: file.organizationId },
      env.JWT_ACCESS_SECRET,
      { expiresIn: ttl, audience: 'filametris-file' },
    )}`;
  return {
    url,
    expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
    file: serializeFile(file),
  };
}

/** Resolves a raw-download token (local storage driver). */
export async function fileFromToken(id: string, token: string): Promise<StoredFile> {
  try {
    const claims = jwt.verify(token, env.JWT_ACCESS_SECRET, { audience: 'filametris-file' }) as {
      fid: string;
      org: string;
    };
    if (claims.fid !== id) throw new Error('mismatch');
    const file = await dataSource
      .getRepository(StoredFile)
      .findOne({ where: { id, organizationId: claims.org } });
    if (!file) throw new Error('not found');
    return file;
  } catch {
    throw notFound('Link expirado ou inválido.');
  }
}
