import { Hono } from 'hono';
import { handle } from 'hono/cloudflare-pages';
import { createAdminRoutes } from '../_lib/routes/admin';
import { createPublicRoutes } from '../_lib/routes/public';
import type { Env } from '../_lib/types';

const app = new Hono<{ Bindings: Env }>().basePath('/api');

app.route('/', createPublicRoutes());
app.route('/admin', createAdminRoutes());

app.notFound((c) => c.json({ error: 'Endpoint not found.' }, 404));

app.onError((err, c) => {
  console.error('[NULLGATE API Error]', err);
  return c.json(
    {
      error: 'Internal server error.',
      detail: err instanceof Error ? err.message : undefined,
    },
    500
  );
});

export const onRequest = handle(app);
