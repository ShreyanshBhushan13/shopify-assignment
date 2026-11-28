import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config/env.js';
import { getDb } from './db/database.js';
import productsRouter from './routes/products.js';
import webhooksRouter from './routes/webhooks.js';
import storesRouter from './routes/stores.js';
import activitiesRouter from './routes/activities.js';

export function createApp() {
  getDb();

  const app = express();
  app.use(cors());

  // Webhook routes MUST be mounted before express.json() so raw request Buffers stay intact for HMAC verification.
  app.use('/api/webhooks', webhooksRouter);

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: config.appMode,
      hasRealCredentials: config.hasRealCredentials,
      apiVersion: config.shopify.apiVersion,
      storeDomain: config.shopify.storeDomain,
      requiredScopes: config.shopify.requiredScopes,
      timezoneDisplay: 'Asia/Kolkata (IST)',
    });
  });

  app.use('/api/products', productsRouter);
  app.use('/api/stores', storesRouter);
  app.use('/api/activities', activitiesRouter);

  // Serve Part 1 theme assets directly so the live Storefront Preview uses the exact Shopify Liquid asset files.
  app.use('/part1-assets', express.static(path.join(config.projectRoot, 'part1-theme', 'assets')));
  app.use(express.static(path.join(config.projectRoot, 'public')));

  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: `API endpoint ${req.method} ${req.path} not found.` });
    }
    return res.sendFile(path.join(config.projectRoot, 'public', 'index.html'));
  });

  app.use((err, _req, res, _next) => {
    const status = err.statusCode || 500;
    const message = err.message || 'Internal server error';
    res.status(status).json({
      error: message,
      details: err.details || undefined,
    });
  });

  return app;
}

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  const app = createApp();
  app.listen(config.port, () => {
    console.log(
      `Shopify Assignment Hub running at http://localhost:${config.port} [mode=${config.appMode}, apiVersion=${config.shopify.apiVersion}]`
    );
  });
}
