# Feedback Analyzer (`custm_fdbck`)

An in-memory Customer Feedback Analysis SaaS application built from scratch with **Next.js (JavaScript, App Router)**, **Tailwind CSS**, and **Zoho Catalyst Zia Text Analytics**, designed for **Zoho Catalyst Slate**.

## Architecture

- **Frontend:** Next.js App Router (`app/page.js`, `components/*`)
- **Server-side Logic:** Next.js Route Handlers (`app/api/analyze/route.js`, `app/api/parse-csv/route.js`, `app/api/health/route.js`)
- **CSV Pipeline (`lib/csv/*`):**
  - Validates `.csv` files (extension, MIME, non-empty, 10 MB safety limit).
  - Parses CSV with `papaparse`, skips empty rows, and rejects malformed quotes/headers.
  - Deduplicates identical feedback text (`lib/csv/dedupe.js`) and extracts normalized records before sending to Zia Text Analytics.
- **AI Layer (`lib/ai/*`):**
  - **Zia Text Analytics (`lib/ai/ziaService.js`):** Calls `{CATALYST_API_DOMAIN}/baas/v1/project/{CATALYST_PROJECT_ID}/ml/text-analytics`, splits texts exceeding Zia's 1,500-character limit into chunks without silent truncation, and aggregates sentiment, confidence scores, and keywords.
- **Stateless & In-Memory:** No database, no Catalyst Data Store, no Redis, and no persistent storage of uploaded CSVs.

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill in your Zoho OAuth & Catalyst values:
   ```bash
   cp .env.example .env.local
   ```

3. Run tests, lint, and production build:
   ```bash
   node --test tests/pipeline.test.mjs
   npm run lint
   npm run build
   ```

4. Start the local server:
   ```bash
   npm run dev
   ```
   *(Or `catalyst serve` once linked to a Catalyst project.)*

## Required Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ZOHO_DC` | Yes | Zoho data center (`com`, `eu`, `in`, `au`, `jp`, `ca`, `sa`, `ae`) |
| `ZOHO_CLIENT_ID` | Yes | Zoho OAuth 2.0 Client ID |
| `ZOHO_CLIENT_SECRET` | Yes | Zoho OAuth 2.0 Client Secret |
| `ZOHO_REFRESH_TOKEN` | Yes | Zoho OAuth 2.0 Refresh Token (scope: `ZohoCatalyst.mlkit.READ`) |
| `ZOHO_ACCESS_TOKEN` | Optional | Direct short-lived OAuth token (overrides refresh flow for testing) |
| `CATALYST_PROJECT_ID` | Yes | Numeric Catalyst Project ID |
| `CATALYST_ENVIRONMENT` | Optional | Catalyst environment header (`Development` or `Production`) |
| `CATALYST_API_DOMAIN` | Optional | Override Catalyst API base URL (defaults to `https://api.catalyst.zoho.<DC>`) |
| `ZIA_TEXT_ANALYTICS_PATH` | Optional | Override Zia path (defaults to `ml/text-analytics`) |
| `CATALYST_ORG_ID` | Optional | Numeric Catalyst Org ID if the project is in a non-default Org |
| `ZIA_BATCH_CONCURRENCY` | Optional | Concurrent Zia requests (default `5`) |

> **Security Note:** Never prefix any of these variables with `NEXT_PUBLIC_`. All Zoho credentials remain strictly on the server inside Next.js Route Handlers.

## Zoho Catalyst Slate Deployment Readiness

1. Ensure your Catalyst project has **Slate** activated in the Catalyst Console.
2. Link this Next.js app as a Slate app (do not set `basePath` in `next.config.mjs` so Slate serves from `/`):
   ```bash
   catalyst slate:link --source /Users/pritesh-si3809/ideaprojects/custm_fdbck --name custm-fdbck --framework nextjs -ni
   ```
3. Configure your server-side environment variables (`ZOHO_DC`, `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, `CATALYST_PROJECT_ID`, etc.) in your Catalyst Slate deployment environment.
4. Test locally with `catalyst serve`, then deploy to Development when ready:
   ```bash
   catalyst deploy slate custm-fdbck -ni
   ```
