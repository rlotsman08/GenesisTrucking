# V4.2 branding update

This package retains the V4.1 backend, schema, secrets and Worker name. It replaces the global header wordmark with the supplied logo and adds browser icons. No database migration is needed when upgrading from V4.1. Existing V4-to-V4.1 migration instructions still apply for older installations.

# Genesis Transport V4.1
Cloudflare Worker + Neon PostgreSQL + Resend. Reuses V3 static assets, with a new Worker backend and dashboard. No maps, no GPS tracking, no API key for addresses. No existing website or database has been modified.

## Deploy to a new staging database first
1. Install Node.js 22+ and npm. In this folder run `npm install`, `npm run check`, `npm test`.
2. Create a Neon project at https://console.neon.tech/; create a staging database/branch and run the entire `schema.sql` in its SQL Editor. Use the Neon connection string with SSL. Do not commit it. This schema is NOT a V3 data migration; export existing data separately and plan an approved migration before replacing a live site.
3. Create an account at https://resend.com/ and verify your own sending domain (DNS). Create a sending API key. Set MAIL_FROM as a plain Text variable in Cloudflare to a real sender on that verified domain (for example, Genesis Transport <noreply@example.com>, replacing example.com). The Wrangler configuration preserves dashboard variables with keep_vars; no sender or developer email is embedded.
4. Run `npx wrangler login`. The Worker name is `genesis` to match the existing deployment; check the name before deploying, or change it for a staging Worker. Create or update the intended Worker with `npx wrangler deploy` (temporarily returns setup-incomplete on API routes until secrets exist). Set each secret with `npx wrangler secret put DATABASE_URL`, `npx wrangler secret put OTP_SECRET`, `npx wrangler secret put BOOTSTRAP_SECRET`, `npx wrangler secret put RESEND_API_KEY`. Generate two distinct random secrets (e.g. `openssl rand -hex 32`, twice). Never share these in chat or store in Git. For local dev copy `.dev.vars.example` to `.dev.vars` and use staging credentials only; `npm run dev`.
5. Open the HTTPS Worker URL plus `/setup`. Enter the private bootstrap secret (at least 32 characters), your name, your chosen email and a strong password (12–128 characters) twice. Verify the emailed OTP. If sending fails after provisioning, the setup form redirects to `/verify`; resend after correcting the sender configuration. An existing developer cannot be replaced via setup, including an unverified one. After successful verification and login run `npx wrangler secret delete BOOTSTRAP_SECRET` to disable initial setup. No developer email environment variable is required.
6. Register a staging admin using another email; verify OTP, sign in as developer and approve the admin role request. Admin then approves delivery staff role requests; customers only need OTP. Test with distinct accounts. Configure custom domain in Cloudflare Workers & Pages settings only after testing.

## Upgrade an existing V4 installation without deleting data
1. Back up the existing Neon database, preferably using a staging branch for testing. Keep the same DATABASE_URL and OTP_SECRET. Do not drop or recreate tables.
2. Run `upgrade-v4-to-v4.1.sql` in the correct database. It only ensures that the single-developer unique index exists. For an empty/new database, run the full `schema.sql` instead. Missing tables or incompatible columns require diagnosis before deployment.
3. Replace the previous project files with this entire package, check that the Worker name in `wrangler.jsonc` is the intended one (`genesis` by default), and deploy with `npm install`, `npm run check`, `npm test`, and `npx wrangler deploy`. Preserve the existing secrets and MAIL_FROM; remove the obsolete DEVELOPER_EMAIL dashboard variable if present. Never commit credentials.
4. Existing developer accounts, password hashes, users, deliveries, and blogs are retained. If a developer already exists, `/setup` is closed. Log in or use `/verify` and resend for an unverified account. If no developer exists, initialize using the new setup form. Public registration is held until a verified active developer exists to prevent someone reserving the intended developer email first.
5. OTP digests now bind the email address as well as account ID and purpose. Any outstanding V4 verification or reset codes must be resent after the upgrade (60-second cooldown still applies). Existing passwords remain compatible.
6. The developer can change their email in Developer Settings using the current password and a code sent to the new email. Successful change revokes sessions, clears old codes, logs the event and queues a notice to the old email. If you previously initialized the developer with the old address, use this feature after verifying and signing in; do not delete that account to rerun setup.

## Required configuration
| Name | Type | Purpose |
|---|---|---|
| DATABASE_URL | Secret | Neon connection string |
| OTP_SECRET | Secret | Random 32-byte hex secret for OTP HMAC |
| BOOTSTRAP_SECRET | Secret, initial setup only | Separate random 32-byte hex setup key |
| RESEND_API_KEY | Secret | Transactional email |
| MAIL_FROM | Text | Sender on verified Resend domain |

## Access model
- User: verified email grants access immediately; personal/company type; own quotes and history, accept/reject provided quote, request staff role.
- Delivery staff: approved by admin or developer; assigned shipments and forward delivery status only. No account management.
- Administrator: manages User and Delivery staff accounts (enable, disable, demote), role requests for delivery staff, quotes, deliveries and blogs. Cannot manage or approve admins/developer.
- Developer: manages admin/customer/delivery accounts, all staff requests and operations, blog publishing and audit records. Reserved account; cannot be disabled through UI.
- All permissions checked on Worker; active role is read from database each request. Pending/declined request leaves verified customer access intact. Roles are not taken from client session payloads.

## Workflow
Quote requested → Under review → Quote provided (staff enters price) → Quote accepted (customer) → Delivery assigned (staff selects verified active delivery account) → Pickup scheduled → Picked up → In transit → Delivered → Completed. Staff can cancel/reject or mark appropriate deliveries delayed with reason. Quote history contains timestamps. No live GPS or automated pricing. Address format checks do not prove physical address existence. Public resources show only published articles; no category filter or search bar. Homepage deleted phrase remains absent.

## Email
Verification and password reset codes are generated server-side, six digits, HMAC digest, 10-minute expiration, 5 attempts, 60-second resend cooldown, 5 sends/hour/email plus IP limits. Resend sends codes synchronously. Transactional notifications are enqueued in Neon via triggers, delivered by Worker cron every five minutes with bounded retries and idempotency keys. Inspect mail_outbox for unsent rows; production monitoring/dead-letter handling must be configured. Mail is not delivered until credentials/domain are configured. OTPs never printed to logs. Email service limits and hosting costs may apply. Password hashes use Node-compatible PBKDF2-SHA256 at 600,000 iterations, preserving V4 hashes. Cloudflare supports node:crypto on the configured compatibility date; validate runtime and CPU limits before launch (paid Workers may be required). Secure HttpOnly session cookies require HTTPS (localhost generally accepted by browsers).

## Acceptance checklist (run before production)
- Sign up personal and business; invalid email/password/phone/company validation. Verify correct OTP, wrong code, expired code, resend throttling, email failure; reset password and confirm old sessions revoked.
- Verify role elevation request remains pending until correct reviewer approves, declined leaves customer role. Try direct API calls as admin against admin/developer IDs and as customer against other customer quotes. Test disabled accounts and session expiry.
- Submit complete manual addresses, reject invalid ZIP/state, provide quote, accept as customer, assign driver and progress delivery; check status history and notification delivery.
- Publish, edit, unpublish and delete blog; verify public rendering and access controls. Verify mobile navigation, keyboard accessibility and error states.
- Inspect Cloudflare logs and Neon outbox, rotate secrets, configure rate limiting/WAF, backups and retention, monitor costs, verify domain and legal/privacy text. Test concurrency, load and security independently before using real customer information.

## Known limitations / validation
The code was syntax-checked and 17 local tests passed (8 policy tests and 9 setup/hash tests; setup uses a simulated SQL interface, not Neon). Live Neon SQL execution, package installation/Worker deployment, actual email sending, developer email-change end-to-end testing, visual browser and complete integration testing were not performed in the build environment. This is a deployment candidate, not a certified production system. Full original CMS (arbitrary page editing, revisions, SEO controls), saved addresses, driver reassignment and live tracking are not implemented. Basic role/account management does not include customer/staff email editing or account deletion; developer email change is included. V4 data is retained when reusing its existing Neon database; V3 SQLite data is not migrated. Legal text and company imagery remain subject to owner approval. Setup is deliberately external; no real secrets included.

References: https://developers.cloudflare.com/workers/databases/third-party-integrations/neon/ ; https://developers.cloudflare.com/workers/static-assets/binding/ ; https://resend.com/docs/api-reference/emails/send-email
