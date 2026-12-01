# V4.6 mobile update

Responsive public navigation, left-side modal workspace drawer on phones, touch-sized controls, scrollable user tables with search and filters, and mobile-friendly forms. Desktop sidebar remains. No new backend changes, secrets, or database migration from V4.5. If upgrading from V4.4, run upgrade-v4.4-to-v4.5.sql first.

Validation: 27 existing tests and syntax checks passed. Browser navigation was blocked by the test environment; verify mobile layout and drawer interactions on deployed staging before release.

# Genesis Transport V4.5
Cloudflare Worker + Neon PostgreSQL + Gmail API (optional Resend fallback). V4.3 retains the V4.2 logo and features, and moves expensive password hashing to PostgreSQL pgcrypto. Reuses V3 static assets, with a new Worker backend and dashboard. No maps, no GPS tracking, no API key for addresses. No existing website or database has been modified.

## Deploy to a new staging database first
1. Install Node.js 22+ and npm. In this folder run `npm install`, `npm run check`, `npm test`.
2. Create a Neon project at https://console.neon.tech/; create a staging database/branch and run the entire `schema.sql` in its SQL Editor. Use the Neon connection string with SSL. Do not commit it. This schema is NOT a V3 data migration; export existing data separately and plan an approved migration before replacing a live site.
3. Configure Gmail OAuth as described in GMAIL_SETUP.md. No purchased domain is needed for a personal Gmail sender. The Wrangler configuration preserves dashboard variables with keep_vars; no sender or developer email is embedded.
4. Run `npx wrangler login`. The Worker name is `genesis` to match the existing deployment; check the name before deploying, or change it for a staging Worker. Create or update the intended Worker with `npx wrangler deploy` (temporarily returns setup-incomplete on API routes until secrets exist). Set each secret with `npx wrangler secret put DATABASE_URL`, `npx wrangler secret put OTP_SECRET`, `npx wrangler secret put BOOTSTRAP_SECRET`, `npx wrangler secret put GMAIL_CLIENT_SECRET`, `npx wrangler secret put GMAIL_REFRESH_TOKEN`. Generate two distinct random secrets (e.g. `openssl rand -hex 32`, twice). Never share these in chat or store in Git. For local dev copy `.dev.vars.example` to `.dev.vars` and use staging credentials only; `npm run dev`.
5. Open the HTTPS Worker URL plus `/setup`. Enter the private bootstrap secret (at least 32 characters), your name, your chosen email and a strong password (12–128 characters) twice. Verify the emailed OTP. If sending fails after provisioning, the setup form redirects to `/verify`; resend after correcting the sender configuration. An existing developer cannot be replaced via setup, including an unverified one. After successful verification and login run `npx wrangler secret delete BOOTSTRAP_SECRET` to disable initial setup. No developer email environment variable is required.
6. Register a staging admin using another email; verify OTP, sign in as developer and approve the admin role request. Admin then approves delivery staff role requests; customers only need OTP. Test with distinct accounts. Configure custom domain in Cloudflare Workers & Pages settings only after testing.

## Upgrade an existing V4 installation without deleting data
1. Back up the existing Neon database, preferably using a staging branch for testing. Keep the same DATABASE_URL and OTP_SECRET. Do not drop or recreate tables.
2. For an existing V4.2 database, run `upgrade-v4.2-to-v4.3.sql` in the same Neon database used by DATABASE_URL. It enables pgcrypto and returns password_hash_ready = true when bcrypt works. No accounts or data are changed. For installations older than V4.1, also run `upgrade-v4-to-v4.1.sql`. For an empty database run the full `schema.sql`.
3. Replace the previous project files with this entire package, check that the Worker name in `wrangler.jsonc` is the intended one (`genesis` by default), and deploy with `npm install`, `npm run check`, `npm test`, and `npx wrangler deploy`. Preserve the database and OTP secrets, then configure the Gmail variables in GMAIL_SETUP.md; remove the obsolete DEVELOPER_EMAIL dashboard variable if present. Never commit credentials.
4. Existing developer accounts, password hashes, users, deliveries, and blogs are retained. V4.2 and older PBKDF2 passwords require a one-time email-OTP password reset before login. If a developer already exists, `/setup` is closed. Use `/forgot` (the Forgot password link on the login page) to reset a legacy verified account; for an unverified account use `/verify` and resend first, then reset the password. If no developer exists, initialize using the new setup form. Public registration is held until a verified active developer exists to prevent someone reserving the intended developer email first.
5. OTP digests now bind the email address as well as account ID and purpose. Any outstanding V4 verification or reset codes must be resent after the upgrade (60-second cooldown still applies). Legacy password hashes are retained but cannot authenticate until an email-OTP reset replaces them with the new format.
6. The developer can change their email in Developer Settings using the current password and a code sent to the new email. Successful change revokes sessions, clears old codes, logs the event and queues a notice to the old email. If you previously initialized the developer with the old address, use this feature after verifying and signing in; do not delete that account to rerun setup.

## Troubleshooting the prior setup error
The V4.2 Worker logged `API error 9`, consistent with an unsupported crypto operation. The new code removes PBKDF2 from every authentication path; the original exception was not captured in full, so the root cause remains a hypothesis. V4.3 logs sanitized error categories, exception type, code and route, not request bodies or credentials.

After applying the migration, query `SELECT email, role, verified, enabled FROM accounts WHERE role = 'developer';`. If a developer already exists, do not initialize another account. If no developer exists, wait for the prior bootstrap limit to expire; inspect `SELECT count, expires FROM limits WHERE key LIKE 'bootstrap:%';` to see expiration times. Keep rate limits enabled. Then try setup once while watching Cloudflare live logs. A missing database password function returns a specific migration hint. If OTP delivery fails after the account is created, use the verification page and resend rather than starting over. Do not delete the account or database to clear a setup error.

Cloudflare Git builds: leave Build command empty, Deploy command `npx wrangler deploy`, and root directory pointing to the folder containing `wrangler.jsonc` and `package.json`. Node 22+. Existing secrets are preserved with `keep_vars`. The Worker name remains `genesis`.

## Required configuration
| Name | Type | Purpose |
|---|---|---|
| DATABASE_URL | Secret | Neon connection string |
| OTP_SECRET | Secret | Random 32-byte hex secret for OTP HMAC |
| BOOTSTRAP_SECRET | Secret, initial setup only | Separate random 32-byte hex setup key |
| EMAIL_PROVIDER | Text | gmail (default) or resend |
| GMAIL_CLIENT_ID | Text | OAuth client ID |
| GMAIL_CLIENT_SECRET | Secret | OAuth client secret |
| GMAIL_REFRESH_TOKEN | Secret | OAuth refresh token |
| GMAIL_FROM | Text | Authorized Gmail sender address |
| RESEND_API_KEY / MAIL_FROM | Optional | Only when EMAIL_PROVIDER=resend |

## Access model
- User: verified email grants access immediately; personal/company type; own quotes and history, accept/reject provided quote, request staff role.
- Delivery staff: approved by admin or developer; assigned shipments and forward delivery status only. No account management.
- Administrator: manages User and Delivery staff accounts (enable, disable, demote), role requests for delivery staff, quotes, deliveries and blogs. Cannot manage or approve admins/developer.
- Developer: manages admin/customer/delivery accounts, all staff requests and operations, blog publishing and audit records. Reserved account; cannot be disabled through UI.
- All permissions checked on Worker; active role is read from database each request. Pending/declined request leaves verified customer access intact. Roles are not taken from client session payloads.

## Workflow
Quote requested → Under review → Quote provided (staff enters price) → Quote accepted (customer) → Delivery assigned (staff selects verified active delivery account) → Pickup scheduled → Picked up → In transit → Delivered → Completed. Staff can cancel/reject or mark appropriate deliveries delayed with reason. Quote history contains timestamps. No live GPS or automated pricing. Address format checks do not prove physical address existence. Public resources show only published articles; no category filter or search bar. Homepage deleted phrase remains absent.

## Email
Verification and password reset codes are generated server-side, six digits, HMAC digest, 10-minute expiration, 5 attempts, 60-second resend cooldown, 5 sends/hour/email plus IP limits. Gmail API sends codes synchronously (or optional Resend). Transactional notifications are enqueued in Neon via triggers, delivered by Worker cron every five minutes with bounded retries. Resend supports idempotency keys; Gmail does not guarantee idempotency, so ambiguous delivery failures can cause duplicate non-OTP notifications. Inspect mail_outbox for unsent rows; production monitoring/dead-letter handling must be configured. Mail is not delivered until credentials are configured. Gmail quotas, anti-abuse policies and OAuth token expiration apply. OTPs never printed to logs. Email service limits and hosting costs may apply. New passwords use a versioned per-password salted SHA-256 prehash followed by PostgreSQL pgcrypto bcrypt at cost 12. The prehash is 64 ASCII hex characters, so long Unicode passwords are not silently truncated at bcrypt’s 72-byte limit. The Worker sends only the prehash to Neon as a bound parameter over HTTPS; do not enable logging of SQL parameter values. Expensive hashing is offloaded to Neon to avoid the Worker PBKDF2 restriction and reduce Worker CPU load. The application does not claim that all routes are guaranteed to remain within free-tier quotas. The legacy password reset flow is mandatory for old PBKDF2 hashes. Secure HttpOnly session cookies require HTTPS (localhost generally accepted by browsers).

## Acceptance checklist (run before production)
- Sign up personal and business; invalid email/password/phone/company validation. Verify correct OTP, wrong code, expired code, resend throttling, email failure; reset password and confirm old sessions revoked.
- Verify role elevation request remains pending until correct reviewer approves, declined leaves customer role. Try direct API calls as admin against admin/developer IDs and as customer against other customer quotes. Test disabled accounts and session expiry.
- Submit complete manual addresses, reject invalid ZIP/state, provide quote, accept as customer, assign driver and progress delivery; check status history and notification delivery.
- Publish, edit, unpublish and delete blog; verify public rendering and access controls. Verify mobile navigation, keyboard accessibility and error states.
- Inspect Cloudflare logs and Neon outbox, rotate secrets, configure rate limiting/WAF, backups and retention, monitor costs, verify domain and legal/privacy text. Test concurrency, load and security independently before using real customer information.

## Known limitations / validation
The code was syntax-checked and 27 local tests passed (8 policy, 8 setup, 4 password and 7 email tests; SQL and mail HTTP requests are mocked, not live integrations). Live Neon SQL execution, package installation/Worker deployment, actual email sending, developer email-change end-to-end testing, visual browser and complete integration testing were not performed in the build environment. This is a deployment candidate, not a certified production system. Full original CMS (arbitrary page editing, revisions, SEO controls), saved addresses, driver reassignment and live tracking are not implemented. Basic role/account management does not include customer/staff email editing or account deletion; developer email change is included. V4 data is retained when reusing its existing Neon database; V3 SQLite data is not migrated. Legal text and company imagery remain subject to owner approval. Setup is deliberately external; no real secrets included.

References: https://www.postgresql.org/docs/current/pgcrypto.html ; https://developers.cloudflare.com/workers/platform/limits/ ; https://developers.cloudflare.com/workers/databases/third-party-integrations/neon/ ; https://developers.cloudflare.com/workers/static-assets/binding/ ; https://developers.google.com/workspace/gmail/api/guides/sending ; https://developers.google.com/identity/protocols/oauth2

## V4.4 update
No database migration is needed from V4.3. Gmail is the default mail transport; see GMAIL_SETUP.md. The header now shows a keyboard-accessible initials avatar and dropdown with dashboard and logout links. The OTP page has separate, full-width actions, visual spacing, positive feedback, numeric input and duplicate-click prevention. Existing features and logo are retained. No live Gmail authorization or browser testing has been performed.

## V4.5 upgrade (required before deploy)
Back up the existing Neon database. Run `upgrade-v4.4-to-v4.5.sql` in the same Neon branch/database that the Worker uses. Fresh deployments use `schema.sql`. No destructive changes or new secrets. Keep Gmail configuration and existing security secrets; no changes to the email transport. Replace repository files, run `npm install`, `npm run check`, `npm test`, then `npx wrangler deploy`. Cloudflare build command remains empty; deploy command is `npx wrangler deploy`.

The left sidebar contains role-specific navigation, Public Blogs, Community, Appearance. The Users directory shows authorized accounts only (developer self-account remains protected), role avatars, counts of all quote requests, completed/assigned deliveries and average verified-shipment ratings with counts. Search, role/status filters, sorting and pagination operate locally on the authorized response. Customers may leave one rating and optional comment per delivered/completed shipment they own with an assigned driver. Delivery staff can read their own feedback; staff can read delivery feedback. Community is visible only to authenticated verified/enabled accounts; everyone can post plain text, with role at time of posting. Authors can hide their posts; staff can moderate only accounts within their management scope. Feed displays latest 100 visible posts. Themes and palette are browser-local, not synchronized. Public blog publishing remains admin/developer only.

Design references: IBM Carbon Data Table https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines ; Atlassian design tokens https://atlassian.design/foundations/design-tokens ; GitHub Discussions categories and moderation https://docs.github.com/en/discussions/managing-discussions-for-your-community/moderating-discussions .

Live database migration, API tests against Neon and Cloudflare deployment, and actual Gmail delivery must be verified before launch. No change to the Gmail OAuth implementation or its token expiry restrictions.
