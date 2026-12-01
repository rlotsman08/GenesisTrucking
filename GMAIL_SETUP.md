# Gmail API setup (V4.4)
Use a dedicated Gmail account for the website. The email account authorizes only the server, not each customer. The website's own email-code verification and role rules are unchanged. Gmail can send to external recipients, subject to Google policies, quotas and account restrictions. No domain purchase is required. Do not put credentials in Git or share them in chat.

## Google Cloud
1. Sign in to https://console.cloud.google.com/ and choose or create a project. Enable Gmail API: https://console.cloud.google.com/apis/library/gmail.googleapis.com.
2. In Google Auth Platform configure Branding and Audience (External for personal Gmail). Add the sender Gmail account as a test user if using Testing. In Data Access request only `https://www.googleapis.com/auth/gmail.send` (sensitive scope). Google may require additional consent or verification steps depending on your account and publishing status.
3. In Clients create a Web application OAuth client, name it Genesis Transport Mail, and add the exact authorized redirect URI `https://developers.google.com/oauthplayground` (for this one-time setup method). Save the client ID and client secret securely.
4. Open https://developers.google.com/oauthplayground/. Click the gear icon, enable Use your own OAuth credentials, enter that client ID and secret. Choose Gmail API v1 / `https://www.googleapis.com/auth/gmail.send` only (or type the scope), click Authorize APIs, and sign in as the dedicated sender. Grant the send-only permission. Exchange authorization code for tokens. Copy the refresh token securely. Do not use the Playground's default OAuth credentials. The access token is short-lived and is not needed in Worker settings.
5. In External Testing mode, Google refresh tokens for Gmail scopes generally expire after seven days. Re-authorize and replace the refresh token when needed. For longer-running deployment, review Google's publishing and sensitive-scope verification requirements before switching to Production; publishing does not guarantee approval or indefinite token validity. Do not bypass Google's consent warnings or account restrictions. A revoked token also needs reauthorization.

## Cloudflare Worker runtime settings
Workers & Pages → genesis → Settings → Variables and Secrets. Keep existing DATABASE_URL, OTP_SECRET, and BOOTSTRAP_SECRET only if initial setup is still necessary. Add:

| Name | Type | Value |
|---|---|---|
| EMAIL_PROVIDER | Text | gmail |
| GMAIL_CLIENT_ID | Text | Your Google OAuth client ID |
| GMAIL_CLIENT_SECRET | Secret | Your OAuth client secret |
| GMAIL_REFRESH_TOKEN | Secret | Refresh token from your own OAuth client |
| GMAIL_FROM | Text | The exact Gmail address that authorized the client |

Deploy changes. No new npm package needed. Gmail API refreshes an access token on each send and uses `users/me/messages/send`. Existing RESEND_API_KEY and MAIL_FROM are unused in gmail mode; remove them if no longer needed. To revert to Resend, configure a verified sender and its key and set EMAIL_PROVIDER=resend.

## Deploy the project
Replace V4.3 project files with V4.4, run `npm install`, `npm run check`, `npm test`, and `npx wrangler deploy`. Git deployment: leave build command empty, deploy command `npx wrangler deploy`, root directory containing package.json and wrangler.jsonc. No schema migration from V4.3. Keep the same Neon database and OTP secret. Do not run initial setup again if a developer exists. Existing OTP cooldowns still apply.

## Verify
Open /verify for an existing unverified account and click Resend code. Check the inbox/spam and Gmail Sent folder. Enter the fresh code in the website. Test a second recipient, password recovery, and a shipment notification. OTP emails are synchronous; queued notices are processed every five minutes. Gmail has no guaranteed idempotency for send calls; retries after ambiguous failures can duplicate notices.

Worker logs show sanitized status codes and OAuth error categories, never request bodies, tokens or OTPs. `invalid_grant` usually means expired/revoked refresh token or incorrect client pairing. 401/403 may mean missing permission, disabled Gmail API or account policy. 429 may mean quota/rate limits. Gmail sending is not guaranteed to remain free at arbitrary traffic levels. Use a dedicated account, monitor its sending limits and keep the website's existing abuse controls. Do not use a personal primary inbox for production transactional mail. Production use should be reviewed for Google policy compliance and reliability.

Official docs:
- https://developers.google.com/workspace/gmail/api/guides/sending
- https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send
- https://developers.google.com/identity/protocols/oauth2
