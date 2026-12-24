import { Hono } from 'hono';
import { handle } from 'hono/cloudflare-pages';

export interface Env {
  DB: D1Database;
  ADMIN_PASSWORD: string;
  JWT_SECRET: string;
  INTERNAL_SYNC_SECRET: string;
  GITHUB_PAT?: string;
  GITHUB_REPO?: string;
}

const app = new Hono<{ Bindings: Env }>().basePath('/api');

app.get('/health', async (c) => {
  try {
    const dbCheck = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
    return c.json({
      status: 'ok',
      service: 'nullgate-api',
      database: dbCheck?.ok === 1 ? 'connected' : 'degraded',
      timestamp: Math.floor(Date.now() / 1000),
    });
  } catch (err) {
    return c.json(
      {
        status: 'error',
        service: 'nullgate-api',
        database: 'unreachable',
        error: err instanceof Error ? err.message : 'Unknown error',
      },
      500
    );
  }
});

export const onRequest = handle(app);
