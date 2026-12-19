# Noeul Orders

Korean order dashboard for local use. Run `node server.mjs` with Node.js 24 and open http://127.0.0.1:5189/. No install is required. Demo and local modes work without credentials. Run `node build.mjs` for an offline HTML file. It uses separate browser storage.

## Private setup

Vercel runs `node deploy.mjs` and serves only the four browser files in `dist`. With no settings, the hosted dashboard supports demo and device storage. For cloud login, set the two public Supabase settings below in Vercel and allow the exact production origin with a trailing slash in Supabase Auth. Browser users can see these public settings. The Noeul Web Chrome bridge remains local. Naver and Coupang can be linked separately in Production using their dedicated seller API forms. Seller APIs must allow the deployment network. Local credentials are never transferred automatically. Refresh the hosted dashboard to see changes synced from that computer after cloud login.

Configure the following variable names outside the repository using your environment or a private secret manager. No configuration values ship with this project.

- For Supabase, apply `schema.sql` and `preferences.sql` once to an empty project. Configure Google OAuth in Supabase and allow the exact local redirect above. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Only the publishable key belongs on the client. Keep OAuth secrets in the provider console.
- For Naver Smart Store, use 채널 관리 after signing in. App credentials entered here are retained in server memory for up to eight hours. The first session import checks seven days of changes. Later checks cover the last 24 hours.
- For server-managed connections, set `NOEUL_OWNER_ID` to the designated Supabase user UUID. Naver uses `NAVER_CLIENT_ID` and `NAVER_CLIENT_SECRET`. Coupang uses `COUPANG_VENDOR_ID`, `COUPANG_ACCESS_KEY` and `COUPANG_SECRET_KEY`. Verify Coupang against an authorized seller account before relying on it.
- Noeul Web auto-sync requires a separately maintained local extension. Its administrator scripts are excluded from this repository. The hosted dashboard reads already synced orders from the signed-in account.
- ABLY, Zigzag and personal purchases use manual entry. Select channels in 채널 관리. Hiding a channel preserves its records.

## Safety and verification

Keep the server on loopback. Use a trusted device. Local mode stores orders in the browser without encryption. Keep exports private. Do not commit customer data, credentials, configuration files or generated output. Before loading customer data, verify account isolation with two test accounts.

Run `node --test markets.test.mjs security.test.mjs`. Bundled dependencies are Supabase JS 2.57.4 and bcryptjs 3.0.2. See the corresponding LICENSE files.

## Custom website orders

On the production dashboard, sign in and open 채널 관리 → 웹사이트 추가. Use a read-only key for a public HTTPS JSON endpoint on port 443. Choose Bearer, X-API-Key with optional X-API-Secret, or Basic with an API key and secret. Do not use a login password. Redirects, query strings and paginated feeds are unsupported. Only connect sites you own. Test checks data before import. Connecting stores an authenticated encrypted credential in your Supabase preferences, bound to the signed-in user. Configure SITE_ENCRYPTION_KEY as a persistent 32-byte random hex secret in Vercel Production only. Rotating it requires reconnecting sites.

Return a JSON array or an orders property containing up to 100 recent orders. Each order needs a stable string order_number, date (YYYY-MM-DD), customer_name, total_amount (whole KRW), status, and product or an items array with product, size, color, quantity per item. See the in-app example. Opening the dashboard and each five-minute interval while visible with no modal open refreshes the feed. No background worker runs with the browser closed. Disconnect stops polling and retains existing orders. No store writes are made.
