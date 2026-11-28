import { config } from '../config/env.js';

export class ShopifyApiError extends Error {
  constructor(message, statusCode = 502, details = null) {
    super(message);
    this.name = 'ShopifyApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Executes a Shopify Admin GraphQL request with throttling detection (HTTP 429 & THROTTLED)
 * and exponential backoff retries for transient failures.
 */
export async function executeShopifyGraphQL(query, variables = {}, storeOverride = null) {
  const storeDomain = storeOverride?.storeDomain || config.shopify.storeDomain;
  const accessToken = storeOverride?.accessToken || config.shopify.accessToken;
  const apiVersion = storeOverride?.apiVersion || config.shopify.apiVersion;

  if (!accessToken || !storeDomain) {
    throw new ShopifyApiError('Missing Shopify store domain or Admin API access token.', 500);
  }

  const endpoint = `https://${storeDomain}/admin/api/${apiVersion}/graphql.json`;
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Shopify-Access-Token': accessToken,
        },
        body: JSON.stringify({ query, variables }),
      });
    } catch (networkErr) {
      if (attempt < maxAttempts) {
        await sleep(350 * 2 ** (attempt - 1));
        continue;
      }
      throw new ShopifyApiError(`Network error contacting Shopify: ${networkErr.message}`, 503);
    }

    if (response.status === 429 || response.status >= 500) {
      if (attempt < maxAttempts) {
        const retryAfterSec = Number(response.headers.get('Retry-After')) || 0;
        const backoffMs = retryAfterSec > 0 ? retryAfterSec * 1000 : 500 * 2 ** (attempt - 1);
        await sleep(backoffMs);
        continue;
      }
      throw new ShopifyApiError(`Shopify API HTTP ${response.status}`, response.status);
    }

    const payload = await response.json();
    const isThrottled = payload.errors?.some((e) => e.extensions?.code === 'THROTTLED');

    if (isThrottled && attempt < maxAttempts) {
      await sleep(750 * 2 ** (attempt - 1));
      continue;
    }

    if (payload.errors?.length) {
      throw new ShopifyApiError('Shopify GraphQL returned errors.', 502, payload.errors);
    }

    if (!response.ok) {
      throw new ShopifyApiError(`Unexpected HTTP ${response.status} from Shopify.`, response.status, payload);
    }

    return {
      data: payload.data,
      extensions: payload.extensions || null,
    };
  }

  throw new ShopifyApiError('Exhausted retries communicating with Shopify.', 503);
}
