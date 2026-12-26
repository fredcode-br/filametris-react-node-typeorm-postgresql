import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';

/** CSP hashes of the inline scripts in index.html (e.g. the one that applies the theme early). */
export function inlineScriptHashes(html: string): string[] {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    (m) => `'sha256-${createHash('sha256').update(m[1]!).digest('base64')}'`,
  );
}

export function readIndexHtml(distDir: string): string {
  return readFileSync(path.resolve(distDir, 'index.html'), 'utf8');
}

/** Serves the built web app; any other page path gets index.html (client-side routes). */
export function serveWebApp(app: Express, distDir: string, indexHtml: string): void {
  const root = path.resolve(distDir);
  app.use(
    '/assets',
    express.static(path.join(root, 'assets'), {
      immutable: true,
      maxAge: '1y',
      index: false,
    }),
    // A missing asset must be a 404, not the HTML page.
    (_req, res) => {
      res.status(404).end();
    },
  );
  app.use(express.static(root, { index: false }));
  app.use((req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method) || /^\/api(\/|$)/.test(req.path)) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.type('html').send(indexHtml);
  });
}
