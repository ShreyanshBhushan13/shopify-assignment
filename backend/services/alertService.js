import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { getDb } from '../db/database.js';
import { formatIstDisplay } from '../utils/time.js';

function classifyHighRiskRule(activity) {
  if (!activity) return null;
  if (activity.action === 'deleted') {
    return { severity: 'critical', rule: 'Resource Deletion' };
  }
  if (activity.outsideDeploymentWindow) {
    return { severity: 'high', rule: 'Off-Hours Change (Outside 09:00–21:00 IST)' };
  }
  if (activity.category === 'themes' && (activity.action === 'deployed' || activity.action === 'published')) {
    return { severity: 'high', rule: 'Theme / Code Deployment' };
  }
  if (activity.category === 'discounts') {
    return { severity: 'medium', rule: 'Discount Rule Change' };
  }
  return null;
}

async function sendSlackWebhook(url, payload) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

/**
 * Evaluates an ingested activity against high-risk rules and dispatches/logs
 * Slack and Email alerts without blocking webhook acknowledgement.
 */
export function evaluateAndDispatchAlerts(activity) {
  const match = classifyHighRiskRule(activity);
  if (!match) return [];

  const db = getDb();
  const nowIso = new Date().toISOString();
  const summaryText = `[${match.severity.toUpperCase()}] ${match.rule}: ${activity.storeName} — ${activity.resourceName} (${activity.category}/${activity.action}) at ${activity.eventTimestampIst}`;

  const slackPayload = {
    text: summaryText,
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*${match.rule}* (${match.severity.toUpperCase()})\n*Store:* ${activity.storeName} (\`${activity.shopDomain}\`)\n*Resource:* ${activity.resourceName}\n*Actor:* ${activity.actorName}\n*Time (IST):* ${activity.eventTimestampIst}`,
        },
      },
    ],
  };

  const emailPayload = {
    to: config.alerts.emailTo,
    subject: `[Shopify Audit Alert - ${match.severity.toUpperCase()}] ${match.rule} on ${activity.storeName}`,
    body: `${summaryText}\nActor: ${activity.actorName}\nSource: ${activity.source}`,
  };

  const insertAlert = db.prepare(`
    INSERT INTO activity_alerts (
      id, activity_id, store_id, severity, rule_matched, channel, recipient, delivery_status, payload_json, created_at_utc
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const slackAlertId = `alt_${crypto.randomUUID().slice(0, 10)}`;
  const slackHasUrl = Boolean(config.alerts.slackWebhookUrl);
  const initialSlackStatus = slackHasUrl ? 'queued' : 'simulated_local';

  insertAlert.run(
    slackAlertId,
    activity.id,
    activity.storeId,
    match.severity,
    match.rule,
    'slack',
    slackHasUrl ? 'configured_slack_webhook' : '#shopify-audit-alerts (simulated)',
    initialSlackStatus,
    JSON.stringify(slackPayload),
    nowIso
  );

  if (slackHasUrl) {
    setImmediate(() => {
      sendSlackWebhook(config.alerts.slackWebhookUrl, slackPayload).then((status) => {
        db.prepare('UPDATE activity_alerts SET delivery_status = ? WHERE id = ?').run(status, slackAlertId);
      });
    });
  }

  const emailAlertId = `alt_${crypto.randomUUID().slice(0, 10)}`;
  insertAlert.run(
    emailAlertId,
    activity.id,
    activity.storeId,
    match.severity,
    match.rule,
    'email',
    config.alerts.emailTo,
    'simulated_local',
    JSON.stringify(emailPayload),
    nowIso
  );

  return [slackAlertId, emailAlertId];
}

export function listAlerts(storeId = 'all', limit = 30) {
  const db = getDb();
  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);
  const hasFilter = storeId && storeId !== 'all';
  const whereSql = hasFilter ? 'WHERE al.store_id = ?' : '';
  const params = hasFilter ? [storeId] : [];

  const rows = db
    .prepare(`
      SELECT al.*, s.store_name AS storeName, s.shop_domain AS shopDomain,
             a.resource_name AS resourceName, a.category, a.action
      FROM activity_alerts al
      JOIN stores s ON s.id = al.store_id
      JOIN activities a ON a.id = al.activity_id
      ${whereSql}
      ORDER BY al.created_at_utc DESC
      LIMIT ?
    `)
    .all(...params, safeLimit);

  return rows.map((r) => ({
    id: r.id,
    activityId: r.activity_id,
    storeId: r.store_id,
    storeName: r.storeName,
    shopDomain: r.shopDomain,
    resourceName: r.resourceName,
    category: r.category,
    action: r.action,
    severity: r.severity,
    ruleMatched: r.rule_matched,
    channel: r.channel,
    recipient: r.recipient,
    deliveryStatus: r.delivery_status,
    payload: JSON.parse(r.payload_json || '{}'),
    createdAtUtc: r.created_at_utc,
    createdAtIst: formatIstDisplay(r.created_at_utc),
  }));
}
