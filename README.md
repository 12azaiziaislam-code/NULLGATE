# NULLGATE

Stealth VLESS REALITY subscription platform engineered for TSPU/DPI bypass and Google Gemini egress, running on a $0/month Cloudflare + GitHub Actions stack.

## Architecture
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 (Cloudflare Pages)
- **Backend API & Happ Subscription Engine:** Cloudflare Pages Functions (`functions/api/[[route]].ts`)
- **Database:** Cloudflare D1 (`nullgate-db`, schema in `db/schema.sql`)
- **Automated Harvester & Verifier:** Python 3.11 + Xray-core on GitHub Actions (`.github/workflows/auto-rotate.yml`)
- **Source Registry:** `data/sources.json`

## Required Production Secrets (Stage 5 Deployment)

### Cloudflare Pages Encrypted Secrets
Configure in Cloudflare Pages (`Settings -> Environment variables` or `wrangler pages secret put`):
- `ADMIN_PASSWORD` — Admin dashboard login password
- `JWT_SECRET` — HMAC-SHA256 signing secret for admin/user session tokens
- `INTERNAL_SYNC_SECRET` — Bearer secret authenticating GitHub Actions node sync payloads
- `GITHUB_TOKEN` — GitHub PAT for triggering `workflow_dispatch` and updating `data/sources.json` from the Admin Panel
- `GITHUB_REPO` — Target repository slug (`12azaiziaislam-code/NULLGATE`)

### GitHub Actions Repository Secrets
Configure in GitHub (`Settings -> Secrets and variables -> Actions`):
- `SYNC_API_URL` — Production Cloudflare Pages base URL (e.g. `https://nullgate.pages.dev`)
- `INTERNAL_SYNC_SECRET` — Must match the Cloudflare Pages `INTERNAL_SYNC_SECRET`
