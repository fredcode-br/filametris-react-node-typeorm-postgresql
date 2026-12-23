import { createReadStream } from 'node:fs';
import { copyFile, mkdir, rename, rm, rmdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env.js';

export interface StorageDriver {
  put(key: string, sourcePath: string, mimeType: string): Promise<void>;
  /** Short-lived URL to download the object. Null when the API must stream it itself. */
  signedUrl(key: string, fileName: string, ttlSeconds: number): Promise<string | null>;
  read(key: string): Promise<Readable>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  copy(fromKey: string, toKey: string): Promise<void>;
  /** Moves an object; with the local driver, empty folders left behind are removed. */
  move(fromKey: string, toKey: string): Promise<void>;
}

class LocalStorage implements StorageDriver {
  private readonly root = path.resolve(env.STORAGE_LOCAL_DIR);

  private resolve(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) throw new Error('Invalid storage key');
    return full;
  }

  async put(key: string, sourcePath: string): Promise<void> {
    const target = this.resolve(key);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(sourcePath, target);
  }

  async signedUrl(): Promise<string | null> {
    return null;
  }

  async read(key: string): Promise<Readable> {
    const target = this.resolve(key);
    await stat(target);
    return createReadStream(target);
  }

  async delete(key: string): Promise<void> {
    const target = this.resolve(key);
    await rm(target, { force: true });
    await this.pruneEmptyDirs(path.dirname(target));
  }

  async exists(key: string): Promise<boolean> {
    try {
      await stat(this.resolve(key));
      return true;
    } catch {
      return false;
    }
  }

  async copy(fromKey: string, toKey: string): Promise<void> {
    const target = this.resolve(toKey);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(this.resolve(fromKey), target);
  }

  async move(fromKey: string, toKey: string): Promise<void> {
    const source = this.resolve(fromKey);
    const target = this.resolve(toKey);
    await mkdir(path.dirname(target), { recursive: true });
    try {
      await rename(source, target);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EXDEV') throw err;
      await copyFile(source, target);
      await rm(source, { force: true });
    }
    await this.pruneEmptyDirs(path.dirname(source));
  }

  /** Removes empty folders up to (not including) the storage root. */
  private async pruneEmptyDirs(dir: string) {
    let current = dir;
    while (current.startsWith(this.root + path.sep)) {
      try {
        await rmdir(current);
      } catch {
        return; // not empty (or already gone)
      }
      current = path.dirname(current);
    }
  }
}

class S3Storage implements StorageDriver {
  private readonly client: S3Client;
  private readonly publicClient: S3Client;

  constructor() {
    const base = {
      region: env.S3_REGION,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY ?? '',
        secretAccessKey: env.S3_SECRET_KEY ?? '',
      },
    };
    this.client = new S3Client({ ...base, endpoint: env.S3_ENDPOINT });
    // Presigned URLs must use the host the browser can reach (e.g. a public hostname instead of an internal Docker one).
    this.publicClient = new S3Client({
      ...base,
      endpoint: env.S3_PUBLIC_ENDPOINT ?? env.S3_ENDPOINT,
    });
  }

  async put(key: string, sourcePath: string, mimeType: string): Promise<void> {
    const { size } = await stat(sourcePath);
    await this.client.send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
        Body: createReadStream(sourcePath),
        ContentLength: size,
        ContentType: mimeType,
      }),
    );
  }

  signedUrl(key: string, fileName: string, ttlSeconds: number): Promise<string | null> {
    return getSignedUrl(
      this.publicClient,
      new GetObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
        ResponseContentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      }),
      { expiresIn: ttlSeconds },
    );
  }

  async read(key: string): Promise<Readable> {
    const out = await this.client.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    return out.Body as Readable;
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
      return true;
    } catch {
      return false;
    }
  }

  async copy(fromKey: string, toKey: string): Promise<void> {
    await this.client.send(
      new CopyObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: toKey,
        CopySource: `${env.S3_BUCKET}/${fromKey.split('/').map(encodeURIComponent).join('/')}`,
      }),
    );
  }

  async move(fromKey: string, toKey: string): Promise<void> {
    await this.copy(fromKey, toKey);
    await this.delete(fromKey);
  }
}

let driver: StorageDriver | null = null;

export function storage(): StorageDriver {
  driver ??= env.STORAGE_DRIVER === 's3' ? new S3Storage() : new LocalStorage();
  return driver;
}
