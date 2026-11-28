import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');

function normalizeDomain(domain) {
  if (!domain) return '';
  return domain.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
}

const rawMode = (process.env.APP_MODE || 'auto').toLowerCase();
const shopDomain = normalizeDomain(process.env.SHOPIFY_STORE_DOMAIN);
const accessToken = (process.env.SHOPIFY_ADMIN_ACCESS_TOKEN || '').trim();
const hasRealCredentials =
  Boolean(shopDomain) &&
  Boolean(accessToken) &&
  !shopDomain.includes('your-dev-store') &&
  !accessToken.includes('xxxxxxxx');

const effectiveMode =
  rawMode === 'live'
    ? 'live'
    : rawMode === 'sandbox'
      ? 'sandbox'
      : hasRealCredentials
        ? 'live'
        : 'sandbox';

export const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  appMode: effectiveMode,
  hasRealCredentials,
  shopify: {
    storeDomain: shopDomain || 'sandbox-atelier.myshopify.com',
    accessToken,
    apiVersion: process.env.SHOPIFY_API_VERSION || '2025-01',
    webhookSecret: process.env.SHOPIFY_WEBHOOK_SECRET || 'sandbox_dev_webhook_secret_change_me',
    defaultLocationId: process.env.SHOPIFY_DEFAULT_LOCATION_ID || 'gid://shopify/Location/9001001',
    requiredScopes: [
      'read_products',
      'write_products',
      'read_inventory',
      'write_inventory',
      'read_locations',
      'read_discounts',
      'read_themes',
      'read_content',
    ],
  },
  themeDeploySecret: process.env.THEME_DEPLOY_WEBHOOK_SECRET || 'sandbox_ci_deploy_secret',
  tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY || 'local-dev-encryption-key-32-bytes!',
  alerts: {
    slackWebhookUrl: (process.env.SLACK_WEBHOOK_URL || '').trim(),
    emailTo: (process.env.ALERT_EMAIL_TO || 'security-ops@example.com').trim(),
  },
  databasePath: path.resolve(projectRoot, process.env.DATABASE_PATH || './backend/db/master_logs.sqlite'),
  projectRoot,
};
