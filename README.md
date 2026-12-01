# Genesis Transport V4
Cloudflare Worker + Neon PostgreSQL + Resend. Reuses V3 static assets, with a new Worker backend and dashboard. No maps, no GPS tracking, no API key for addresses. No existing website or database has been modified.

## Deploy to a new staging database first
1. Install Node.js 22+ and npm. In this folder run `npm install`, `npm run check`, `npm test`.
2. Create a Neon project at https://console.neon.tech/; create a staging database/branch and run the entire `schema.sql` in its SQL Editor. Use the Neon connection string with SSL. Do not commit it. This schema is NOT a V3 data migration; export existing data separately and plan an approved migration before replacing a live site.
3. Create an account at https://resend.com/ and verify your own sending domain (DNS). Create a sending API key. Replace MAIL_FROM in wrangler.jsonc with a real address on that domain. The default placeholder cannot send mail.
4. Run `npx wrangler login`. Create the Worker with `npx wrangler deploy` (temporarily returns setup-incomplete on API routes until secrets exist). Set each secret with `npx wrangler secret put DATABASE_URL`, `npx wrangler secret put OTP_SECRET`, `npx wrangler secret put BOOTSTRAP_SECRET`, `npx wrangler secret put RESEND_API_KEY`. Generate two distinct random secrets (e.g. `openssl rand -hex 32`, twice). Never share these in chat or store in Git. For local dev copy `.dev.vars.example` to `.dev.vars` and use staging credentials only; `npm run dev`.
5. Open the HTTPS Worker URL plus `/setup`. Enter the private bootstrap secret and a strong password (12–128 characters). The only developer email is romanlotsman22@gmail.com. Enter the emailed OTP. If sending fails after provisioning, visit `/verify`, enter the developer email and resend. After successful developer setup run `npx wrangler secret delete BOOTSTRAP_SECRET` to disable the bootstrap endpoint. Public signup cannot claim the developer email. Do not change DEVELOPER_EMAIL after provisioning without a deliberate secure migration.
6. Register a staging admin using another email; verify OTP, sign in as developer and approve the admin role request. Admin then approves delivery staff role requests; customers only need OTP. Test with distinct accounts. Configure custom domain in Cloudflare Workers & Pages settings only after testing.

## Access model
- User: verified email grants access immediately; personal/company type; own quotes and history, accept/reject provided quote, request staff role.
- Delivery staff: approved by admin or developer; assigned shipments and forward delivery status only. No account management.
- Administrator: manages User and Delivery staff accounts (enable, disable, demote), role requests for delivery staff, quotes, deliveries and blogs. Cannot manage or approve admins/developer.
- Developer: manages admin/customer/delivery accounts, all staff requests and operations, blog publishing and audit records. Reserved account; cannot be disabled through UI.
- All permissions checked on Worker; active role is read from database each request. Pending/declined request leaves verified customer access intact. Roles are not taken from client session payloads.

## Workflow
Quote requested → Under review → Quote provided (staff enters price) → Quote accepted (customer) → Delivery assigned (staff selects verified active delivery account) → Pickup scheduled → Picked up → In transit → Delivered → Completed. Staff can cancel/reject or mark appropriate deliveries delayed with reason. Quote history contains timestamps. No live GPS or automated pricing. Address format checks do not prove physical address existence. Public resources show only published articles; no category filter or search bar. Homepage deleted phrase remains absent.

## Email
Verification and password reset codes are generated server-side, six digits, HMAC digest, 10-minute expiration, 5 attempts, 60-second resend cooldown, 5 sends/hour/email plus IP limits. Resend sends codes synchronously. Transactional notifications are enqueued in Neon via triggers, delivered by Worker cron every five minutes with bounded retries and idempotency keys. Inspect mail_outbox for unsent rows; production monitoring/dead-letter handling must be configured. Mail is not delivered until credentials/domain are configured. OTPs never printed to logs. Email service limits and hosting costs may apply. Password hashes use PBKDF2-SHA256 600,000 iterations; test CPU limits on Cloudflare (paid Workers may be required). Secure HttpOnly session cookies require HTTPS (localhost generally accepted by browsers).

## Acceptance checklist (run before production)
- Sign up personal and business; invalid email/password/phone/company validation. Verify correct OTP, wrong code, expired code, resend throttling, email failure; reset password and confirm old sessions revoked.
- Verify role elevation request remains pending until correct reviewer approves, declined leaves customer role. Try direct API calls as admin against admin/developer IDs and as customer against other customer quotes. Test disabled accounts and session expiry.
- Submit complete manual addresses, reject invalid ZIP/state, provide quote, accept as customer, assign driver and progress delivery; check status history and notification delivery.
- Publish, edit, unpublish and delete blog; verify public rendering and access controls. Verify mobile navigation, keyboard accessibility and error states.
- Inspect Cloudflare logs and Neon outbox, rotate secrets, configure rate limiting/WAF, backups and retention, monitor costs, verify domain and legal/privacy text. Test concurrency, load and security independently before using real customer information.

## Known limitations / validation
The code was syntax-checked and eight pure policy tests passed; live Neon SQL execution, package installation/Worker deployment, actual email sending, visual browser and complete integration testing were not performed in the build environment. This is a deployment candidate, not a certified production system. Full original CMS (arbitrary page editing, revisions, SEO controls), saved addresses, driver reassignment and live tracking are not implemented. Basic role/account management does not include email editing or account deletion. Existing customer/quote data is not migrated. Legal text and company imagery remain subject to owner approval. Setup is deliberately external; no real secrets included.

References: https://developers.cloudflare.com/workers/databases/third-party-integrations/neon/ ; https://developers.cloudflare.com/workers/static-assets/binding/ ; https://resend.com/docs/api-reference/emails/send-email
