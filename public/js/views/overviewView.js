export async function renderArchitectureView(container) {
  container.innerHTML = `
    <div class="panel-header">
      <div>
        <h2>System Architecture &amp; Walkthrough</h2>
        <p>Multi-store event-driven architecture, platform coverage, and design decisions.</p>
      </div>
    </div>

    <div class="card" style="margin-bottom:16px;">
      <h3 class="card__title">Multi-Store Event-Driven Architecture Flow</h3>
      <div style="overflow-x:auto;padding:8px 0;">
        <svg viewBox="0 0 980 210" style="width:100%;min-width:740px;height:auto;" role="img" aria-label="Multi-store audit architecture diagram">
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#008060"></path>
            </marker>
          </defs>
          <g font-family="Inter, sans-serif" font-size="12">
            <rect x="10" y="25" width="150" height="72" rx="10" fill="rgba(0,128,96,0.1)" stroke="#008060" stroke-width="1.5"/>
            <text x="85" y="55" text-anchor="middle" font-weight="700" fill="currentColor">Connected Stores</text>
            <text x="85" y="75" text-anchor="middle" fill="#64748b">OAuth / Token Vault</text>

            <rect x="10" y="118" width="150" height="65" rx="10" fill="rgba(37,99,235,0.1)" stroke="#2563eb" stroke-width="1.5"/>
            <text x="85" y="146" text-anchor="middle" font-weight="700" fill="currentColor">Git / CI-CD Pipeline</text>
            <text x="85" y="165" text-anchor="middle" fill="#64748b">Theme Deploy Hooks</text>

            <line x1="160" y1="61" x2="215" y2="95" stroke="#008060" stroke-width="2" marker-end="url(#arrow)"/>
            <line x1="160" y1="150" x2="215" y2="115" stroke="#008060" stroke-width="2" marker-end="url(#arrow)"/>

            <rect x="220" y="60" width="165" height="90" rx="10" fill="rgba(0,128,96,0.08)" stroke="#008060" stroke-width="1.5"/>
            <text x="302" y="92" text-anchor="middle" font-weight="700" fill="currentColor">Ingestion Gateway</text>
            <text x="302" y="111" text-anchor="middle" fill="#64748b">Raw Body HMAC-SHA256</text>
            <text x="302" y="128" text-anchor="middle" fill="#64748b">Delivery Idempotency</text>

            <line x1="385" y1="105" x2="435" y2="105" stroke="#008060" stroke-width="2" marker-end="url(#arrow)"/>

            <rect x="440" y="60" width="165" height="90" rx="10" fill="rgba(245,158,11,0.12)" stroke="#d97706" stroke-width="1.5"/>
            <text x="522" y="92" text-anchor="middle" font-weight="700" fill="currentColor">Queue &amp; Normalizer</text>
            <text x="522" y="111" text-anchor="middle" fill="#64748b">Retry / DLQ (Prod)</text>
            <text x="522" y="128" text-anchor="middle" fill="#64748b">Snapshot Diff + Actor</text>

            <line x1="605" y1="105" x2="655" y2="105" stroke="#008060" stroke-width="2" marker-end="url(#arrow)"/>

            <rect x="660" y="60" width="140" height="90" rx="10" fill="rgba(0,128,96,0.08)" stroke="#008060" stroke-width="1.5"/>
            <text x="730" y="92" text-anchor="middle" font-weight="700" fill="currentColor">Central DB</text>
            <text x="730" y="111" text-anchor="middle" fill="#64748b">UTC Timestamps</text>
            <text x="730" y="128" text-anchor="middle" fill="#64748b">Tenant-Scoped Rows</text>

            <line x1="800" y1="105" x2="845" y2="105" stroke="#008060" stroke-width="2" marker-end="url(#arrow)"/>

            <rect x="850" y="60" width="120" height="90" rx="10" fill="rgba(37,99,235,0.1)" stroke="#2563eb" stroke-width="1.5"/>
            <text x="910" y="92" text-anchor="middle" font-weight="700" fill="currentColor">Dashboard</text>
            <text x="910" y="111" text-anchor="middle" fill="#64748b">IST Display</text>
            <text x="910" y="128" text-anchor="middle" fill="#64748b">SSE + CSV Export</text>
          </g>
        </svg>
      </div>
    </div>

    <div class="arch-grid">
      <div class="card">
        <h3 class="card__title">Platform Limitations &amp; Coverage Matrix (Section 3.10)</h3>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Category / Area</th>
                <th>MVP Status &amp; Honest Platform Gap</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Products, Collections, Discounts</strong></td>
                <td><span class="badge badge--active">Implemented</span> Verified webhooks + GraphQL API instrumentation.</td>
              </tr>
              <tr>
                <td><strong>Staff / Collaborator Attribution</strong></td>
                <td><span class="badge badge--warn">Partial</span> Ordinary webhooks omit <code>user_id</code>; labeled explicitly as <code>Unknown / not supplied by event source</code> unless enriched via Events API.</td>
              </tr>
              <tr>
                <td><strong>Before / After Values</strong></td>
                <td><span class="badge badge--info">Snapshot-assisted</span> Computed from prior snapshots or internal API calls; deleted/unseen items show unavailable before-values honestly.</td>
              </tr>
              <tr>
                <td><strong>Themes &amp; Git/CI Deployments</strong></td>
                <td><span class="badge badge--active">Separated</span> Shopify Admin theme edits vs Git/CI deployment webhook (<code>/api/webhooks/theme-deploy</code>) tracked as distinct sources.</td>
              </tr>
              <tr>
                <td><strong>Staff Invitations / Settings</strong></td>
                <td><span class="badge">Proposed</span> Limited Shopify Admin webhook coverage; requires Shopify Plus Audit Logs / Events API polling where permitted.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3 class="card__title">Architecture Walkthrough — Key Decisions (Section 3.11)</h3>
        <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:10px;font-size:0.86rem;">
          <li><strong>Multi-store Onboarding:</strong> Each shop registers via OAuth / token vault; tokens are AES-256-GCM encrypted in <code>token_reference</code> and never returned in API responses or logs.</li>
          <li><strong>Webhook Verification &amp; Idempotency:</strong> Raw request <code>Buffer</code> is verified with timing-safe HMAC-SHA256 before JSON parsing; <code>X-Shopify-Webhook-Id</code> (or payload digest) deduplicates retries in <code>webhook_deliveries</code>.</li>
          <li><strong>Late / Out-of-Order Events:</strong> Both <code>event_timestamp_utc</code> and <code>received_at_utc</code> are stored separately; delays &gt; 60s or older-than-latest resource events are flagged automatically.</li>
          <li><strong>Scaling Ingestion:</strong> MVP writes synchronously to SQLite; production swaps in Redis/BullMQ or SQS between the 200 OK webhook ack and worker normalizers with a dead-letter queue (DLQ) and PostgreSQL monthly partitions.</li>
          <li><strong>Retention &amp; Tenant Isolation:</strong> Queries filter strictly by authorized <code>store_id</code>; recommended 90-day hot DB retention + S3/Glacier cold archive and PII minimization.</li>
        </ul>
      </div>
    </div>
  `;
}
