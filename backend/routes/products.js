import express from 'express';
import {
  bulkUpdateProducts,
  createProduct,
  listProducts,
  updateProduct,
} from '../services/productService.js';
import { recordAppApiActivity } from '../services/webhookService.js';
import { PRODUCTS_QUERY, LOCATIONS_QUERY } from '../graphql/queries.js';
import {
  PRODUCT_CREATE_MUTATION,
  PRODUCT_UPDATE_MUTATION,
  VARIANTS_BULK_UPDATE_MUTATION,
  INVENTORY_SET_QUANTITIES_MUTATION,
} from '../graphql/mutations.js';

const router = express.Router();

router.get('/graphql-reference', (_req, res) => {
  res.json({
    apiVersion: '2025-01',
    queries: { PRODUCTS_QUERY, LOCATIONS_QUERY },
    mutations: {
      PRODUCT_CREATE_MUTATION,
      PRODUCT_UPDATE_MUTATION,
      VARIANTS_BULK_UPDATE_MUTATION,
      INVENTORY_SET_QUANTITIES_MUTATION,
    },
  });
});

router.get('/', async (req, res, next) => {
  try {
    const result = await listProducts({
      limit: req.query.limit,
      after: req.query.after || null,
      status: req.query.status || null,
      search: req.query.search || null,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const result = await createProduct(req.body);
    const activity = recordAppApiActivity({
      action: 'created',
      product: result.product,
    });
    res.status(201).json({ ...result, auditActivityId: activity.id });
  } catch (err) {
    next(err);
  }
});

router.post('/bulk', async (req, res, next) => {
  try {
    const bulkResult = await bulkUpdateProducts(req.body || {});
    const auditIds = bulkResult.results.map((r) =>
      recordAppApiActivity({
        action: 'updated',
        product: r.product,
        previous: r.previous || null,
      }).id
    );
    res.json({
      updatedCount: bulkResult.updatedCount,
      failedCount: bulkResult.failedCount,
      products: bulkResult.results.map((r) => r.product),
      errors: bulkResult.errors,
      auditActivityIds: auditIds,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const result = await updateProduct(req.params.id, req.body);
    const activity = recordAppApiActivity({
      action: 'updated',
      product: result.product,
      previous: result.previous || null,
    });
    res.json({ ...result, auditActivityId: activity.id });
  } catch (err) {
    next(err);
  }
});

export default router;
