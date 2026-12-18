# Noeul Orders

Korean order dashboard for local use. Run `node server.mjs` with Node.js 24 and open http://127.0.0.1:5189/. No install is required. Demo and local modes work without credentials. Run `node build.mjs` for an offline HTML file. It uses separate browser storage.

## Private setup

Vercel runs `node deploy.mjs` and serves only the four browser files in `dist`. With no settings, the hosted dashboard supports demo and device storage. For cloud login, set the two public Supabase settings below in Vercel and allow the exact production origin with a trailing slash in Supabase Auth. Browser users can see these public settings. Keep seller credentials and the Chrome bridge on the local computer. Refresh the hosted dashboard to see changes synced from that computer after cloud login.

Configure the following variable names outside the repository using your environment or a private secret manager. No configuration values ship with this project.

- For Supabase, apply `schema.sql` and `preferences.sql` once to an empty project. Configure Google OAuth in Supabase and allow the exact local redirect above. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Only the publishable key belongs on the client. Keep OAuth secrets in the provider console.
- For Naver Smart Store, use 채널 관리 after signing in. App credentials entered here are retained in server memory for up to eight hours. The first session import checks seven days of changes. Later checks cover the last 24 hours.
- For server-managed connections, set `NOEUL_OWNER_ID` to the designated Supabase user UUID. Naver uses `NAVER_CLIENT_ID` and `NAVER_CLIENT_SECRET`. Coupang uses `COUPANG_VENDOR_ID`, `COUPANG_ACCESS_KEY` and `COUPANG_SECRET_KEY`. Verify Coupang against an authorized seller account before relying on it.
- For Noeul Web, load `NoeulSync` as an unpacked Chrome extension. Sign in, open 노을 웹, and approve the destination in the store admin tab. Keep both tabs open for five-minute polling. Pair again after a reload. The dashboard reads orders and stores them in the signed-in user's Supabase account. It does not write changes back to stores.
- ABLY, Zigzag and personal purchases use manual entry. Select channels in 채널 관리. Hiding a channel preserves its records.

## Safety and verification

Keep the server on loopback. Use a trusted device. Local mode stores orders in the browser without encryption. Keep exports private. Do not commit customer data, credentials, configuration files or generated output. Before loading customer data, verify account isolation with two test accounts.

Run `node --test markets.test.mjs security.test.mjs`. Bundled dependencies are Supabase JS 2.57.4 and bcryptjs 3.0.2. See the corresponding LICENSE files.
