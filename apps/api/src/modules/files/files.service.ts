import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  ALLOWED_MIME_TYPES,
  FILE_LIMITS,
  type FilePurpose,
  PRODUCT_FILE_FORMATS,
} from '@filametris/shared';
import jwt from 'jsonwebtoken';
import sharp from 'sharp';
import { In } from 'typeorm';
import { env } from '../../config/env.js';
import { dataSource } from '../../database/data-source.js';
import type { RequestContext } from '../../lib/context.js';
import { AppError, badRequest, notFound } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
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
    if (purpose === 'product_image') void ensureThumbnail(saved);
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

export type FileSize = 'full' | 'thumb';
const THUMB_PX = 480;
const DAY = 86_400;

/** Small WebP copy of an image, regenerated whenever missing (cache, safe to delete). */
export function thumbnailKey(file: Pick<StoredFile, 'id'>) {
  return `.cache/miniaturas/${file.id}-${THUMB_PX}.webp`;
}

const pendingThumbs = new Map<string, Promise<string | null>>();

/** Creates the thumbnail of an image if needed; null when it is not an image or fails. */
export function ensureThumbnail(file: StoredFile): Promise<string | null> {
  if (!file.mimeType.startsWith('image/')) return Promise.resolve(null);
  const key = thumbnailKey(file);
  let pending = pendingThumbs.get(key);
  if (!pending) {
    pending = (async () => {
      if (await storage().exists(key)) return key;
      const tmp = path.join(tmpdir(), `thumb-${randomUUID()}.webp`);
      try {
        const chunks: Buffer[] = [];
        for await (const c of await storage().read(file.storageKey)) chunks.push(c as Buffer);
        await sharp(Buffer.concat(chunks))
          .rotate()
          .resize(THUMB_PX, THUMB_PX, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 78 })
          .toFile(tmp);
        await storage().put(key, tmp, 'image/webp');
        return key;
      } catch (err) {
        logger.warn({ err, fileId: file.id }, 'Não foi possível gerar a miniatura.');
        return null;
      } finally {
        await rm(tmp, { force: true });
      }
    })().finally(() => pendingThumbs.delete(key));
    pendingThumbs.set(key, pending);
  }
  return pending;
}

/** Creates missing thumbnails of every product image (startup; one at a time). */
export async function warmThumbnails(): Promise<number> {
  const images = await dataSource
    .getRepository(StoredFile)
    .find({ where: { purpose: 'product_image' }, order: { createdAt: 'DESC' } });
  let made = 0;
  for (const f of images) {
    if (await storage().exists(thumbnailKey(f))) continue;
    if (await ensureThumbnail(f)) made++;
  }
  return made;
}

/**
 * Link to a file. Images get a link that stays the same for the whole day, so the browser can
 * keep them in its cache; other files get a link valid for FILE_URL_TTL_SECONDS.
 */
async function urlFor(file: StoredFile, size: FileSize) {
  const image = file.mimeType.startsWith('image/');
  const thumb = image && size === 'thumb' && (await ensureThumbnail(file)) !== null;
  const now = Math.floor(Date.now() / 1000);
  const ttl = env.FILE_URL_TTL_SECONDS;
  const iat = image ? now - (now % DAY) : now;
  const exp = image ? iat + 2 * DAY : now + ttl;
  if (!thumb) {
    const signed = await storage().signedUrl(file.storageKey, file.originalName, exp - now);
    if (signed) return { url: signed, expiresAt: new Date(exp * 1000).toISOString() };
  } else {
    const signed = await storage().signedUrl(thumbnailKey(file), 'miniatura.webp', exp - now);
    if (signed) return { url: signed, expiresAt: new Date(exp * 1000).toISOString() };
  }
  const token = jwt.sign(
    { fid: file.id, org: file.organizationId, ...(thumb ? { v: 'thumb' } : {}), iat, exp },
    env.JWT_ACCESS_SECRET,
    { audience: 'filametris-file' },
  );
  return {
    url: `${env.API_PUBLIC_URL}/api/v1/files/${file.id}/raw?token=${token}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export async function fileUrl(ctx: RequestContext, id: string, size: FileSize = 'full') {
  const file = await getOwnedFile(ctx, id);
  return { ...(await urlFor(file, size)), file: serializeFile(file) };
}

/** Links for many files at once (lists of product images: one request instead of one per image). */
export async function fileUrls(ctx: RequestContext, ids: string[], size: FileSize) {
  const files = await ctx.manager
    .getRepository(StoredFile)
    .find({ where: { id: In([...new Set(ids)]), organizationId: ctx.organizationId } });
  const entries = await Promise.all(
    files.map(async (f) => [f.id, (await urlFor(f, size)).url] as const),
  );
  return { data: Object.fromEntries(entries) as Record<string, string> };
}

/** Resolves a raw-download token (local storage driver). */
export async function fileFromToken(
  id: string,
  token: string,
): Promise<{ file: StoredFile; thumb: boolean }> {
  try {
    const claims = jwt.verify(token, env.JWT_ACCESS_SECRET, { audience: 'filametris-file' }) as {
      fid: string;
      org: string;
      v?: string;
    };
    if (claims.fid !== id) throw new Error('mismatch');
    const file = await dataSource
      .getRepository(StoredFile)
      .findOne({ where: { id, organizationId: claims.org } });
    if (!file) throw new Error('not found');
    return { file, thumb: claims.v === 'thumb' };
  } catch {
    throw notFound('Link expirado ou inválido.');
  }
}
