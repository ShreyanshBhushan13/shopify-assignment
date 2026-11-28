import express from 'express';
import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { signShopifyHmac } from '../utils/crypto.js';
import {
  ingestShopifyWebhook,
  ingestThemeDeployEvent,
  listWebhookDeliveries,
  retryWebhookDelivery,
} from '../services/webhookService.js';

const router = express.Router();
const rawJson = express.raw({ type: 'application/json', limit: '2mb' });

/**
 * Part 2 Required Endpoint: POST /api/webhooks/products-update
 * Uses raw request Buffer for HMAC-SHA256 verification and guarantees idempotent processing.
 */
router.post('/products-update', rawJson, (req, res, next) => {
  try {
    if (!Buffer.isBuffer(req.body)) {
      return res.status(400).json({ error: 'Expected raw JSON payload.' });
    }
    const result = ingestShopifyWebhook({
      rawBody: req.body,
      headers: req.headers,
      topicOverride: 'products/update',
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

/**
 * Part 3 Unified Ingestion Endpoint: POST /api/webhooks/shopify
 * Supports products/*, collections/*, discounts/*, themes/* topics across multiple stores.
 */
router.post('/shopify', rawJson, (req, res, next) => {
  try {
    if (!Buffer.isBuffer(req.body)) {
      return res.status(400).json({ error: 'Expected raw JSON payload.' });
    }
    const result = ingestShopifyWebhook({
      rawBody: req.body,
      headers: req.headers,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

/**
 * Part 3.6 Theme / CI Deployment Event Source: POST /api/webhooks/theme-deploy
 */
router.post('/theme-deploy', rawJson, (req, res, next) => {
  try {
    if (!Buffer.isBuffer(req.body)) {
      return res.status(400).json({ error: 'Expected raw JSON payload.' });
    }
    const result = ingestThemeDeployEvent({
      rawBody: req.body,
      signatureHeader: req.headers['x-deploy-signature'],
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

/**
 * Frontend Webhook Simulator helper:
 * Signs the test payload with the real server secret and routes it through the exact
 * same HMAC verification + deduplication + normalization pipeline (never bypasses verification).
 */
router.post('/simulate', express.json(), (req, res, next) => {
  try {
    const {
      kind = 'shopify',
      topic = 'products/update',
      shopDomain = config.shopify.storeDomain,
      deliveryId = `sim_${crypto.randomUUID().slice(0, 10)}`,
      payload = {},
    } = req.body || {};

    const rawBuffer = Buffer.from(JSON.stringify(payload), 'utf8');

    if (kind === 'theme-deploy') {
      const signature = signShopifyHmac(rawBuffer, config.themeDeploySecret);
      const result = ingestThemeDeployEvent({
        rawBody: rawBuffer,
        signatureHeader: signature,
      });
      return res.status(200).json({ ...result, simulated: true, signatureVerified: true });
    }

    const hmac = signShopifyHmac(rawBuffer, config.shopify.webhookSecret);
    const result = ingestShopifyWebhook({
      rawBody: rawBuffer,
      headers: {
        'x-shopify-hmac-sha256': hmac,
        'x-shopify-topic': topic,
        'x-shopify-shop-domain': shopDomain,
        'x-shopify-webhook-id': deliveryId,
      },
    });
    return res.status(200).json({ ...result, simulated: true, hmacVerified: true });
  } catch (err) {
    return next(err);
  }
});

router.get('/deliveries', (req, res, next) => {
  try {
    res.json({ deliveries: listWebhookDeliveries(req.query.limit) });
  } catch (err) {
    next(err);
  }
});

router.post('/deliveries/:id/retry', (req, res, next) => {
  try {
    res.json({ delivery: retryWebhookDelivery(req.params.id) });
  } catch (err) {
    next(err);
  }
});

export default router;
