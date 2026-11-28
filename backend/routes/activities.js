import express from 'express';
import {
  activityBus,
  getActivityById,
  getActivitySummary,
  purgeOldActivities,
  queryActivities,
} from '../services/webhookService.js';
import { listAlerts } from '../services/alertService.js';

const router = express.Router();

function resolveTenantScope(req) {
  const scope = String(req.headers['x-tenant-scope'] || req.query.tenantScope || 'all').trim();
  const requestedStore = req.query.storeId ? String(req.query.storeId).trim() : null;

  if (scope !== 'all') {
    if (requestedStore && requestedStore !== 'all' && requestedStore !== scope) {
      const err = new Error('Forbidden: tenant scope does not permit viewing logs for this store.');
      err.statusCode = 403;
      throw err;
    }
    return scope;
  }
  return requestedStore || 'all';
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

router.get('/summary', (req, res, next) => {
  try {
    const effectiveStoreId = resolveTenantScope(req);
    res.json(getActivitySummary(effectiveStoreId));
  } catch (err) {
    next(err);
  }
});

router.get('/alerts', (req, res, next) => {
  try {
    const effectiveStoreId = resolveTenantScope(req);
    res.json({ alerts: listAlerts(effectiveStoreId, req.query.limit) });
  } catch (err) {
    next(err);
  }
});

router.post('/retention/purge', (req, res, next) => {
  try {
    const scope = String(req.headers['x-tenant-scope'] || 'all').trim();
    if (scope !== 'all') {
      return res.status(403).json({ error: 'Only global administrators can run retention purges.' });
    }
    const result = purgeOldActivities(req.body?.retentionDays ?? 90);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

router.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, time: new Date().toISOString() })}\n\n`);

  const onActivity = (activity) => {
    res.write(`event: activity\ndata: ${JSON.stringify(activity)}\n\n`);
  };

  activityBus.on('activity', onActivity);
  const keepAlive = setInterval(() => {
    res.write(': keep-alive\n\n');
  }, 25_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    activityBus.off('activity', onActivity);
  });
});

router.get('/export', (req, res, next) => {
  try {
    const effectiveStoreId = resolveTenantScope(req);
    const { activities } = queryActivities({
      storeId: effectiveStoreId,
      category: req.query.category,
      action: req.query.action,
      actorType: req.query.actorType,
      from: req.query.from,
      to: req.query.to,
      search: req.query.search,
      limit: 100,
      offset: 0,
    });

    const headers = [
      'ID',
      'Store',
      'Shop Domain',
      'Category',
      'Action',
      'Resource Type',
      'Resource ID',
      'Resource Name',
      'Actor Name',
      'Actor Type',
      'Source',
      'Changed Fields',
      'Event Time (IST)',
      'Received Time (IST)',
      'Late/Out-of-Order',
    ];

    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...activities.map((a) =>
        [
          a.id,
          a.storeName,
          a.shopDomain,
          a.category,
          a.action,
          a.resourceType,
          a.resourceId,
          a.resourceName,
          a.actorName,
          a.actorType,
          a.source,
          a.changedFields.join('; '),
          a.eventTimestampIst,
          a.receivedAtIst,
          a.isLateOrOutOfOrder ? 'Yes' : 'No',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="shopify-master-logs.csv"');
    res.send(lines.join('\r\n'));
  } catch (err) {
    next(err);
  }
});

router.get('/', (req, res, next) => {
  try {
    const effectiveStoreId = resolveTenantScope(req);
    const result = queryActivities({
      storeId: effectiveStoreId,
      category: req.query.category,
      action: req.query.action,
      actorType: req.query.actorType,
      from: req.query.from,
      to: req.query.to,
      search: req.query.search,
      limit: req.query.limit,
      offset: req.query.offset,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', (req, res, next) => {
  try {
    const scope = String(req.headers['x-tenant-scope'] || req.query.tenantScope || 'all').trim();
    const activity = getActivityById(req.params.id);
    if (!activity) {
      return res.status(404).json({ error: 'Activity record not found.' });
    }
    if (scope !== 'all' && activity.storeId !== scope) {
      return res.status(403).json({ error: 'Forbidden: tenant scope does not permit viewing this activity.' });
    }
    return res.json({ activity });
  } catch (err) {
    return next(err);
  }
});

export default router;
