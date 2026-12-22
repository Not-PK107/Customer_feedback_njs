# Feedback Analyzer

Stateless, in-memory Customer Feedback Analysis dashboard built with **Next.js (App Router, JavaScript)**, **Tailwind CSS**, and **Zoho Catalyst Zia Text Analytics**.

## Features

- **Import CSV:** Drag-and-drop CSV upload, empty-row & malformed-file validation, preview, feedback-column selection, exact-text deduplication, and 4× parallel batching.
- **Quick Text Analysis:** Real-time sentiment, confidence, keyword, and suggestion analysis for single feedback entries.
- **Dedicated Report (`/report`):** Executive Overview (KPIs, sentiment donut chart, themes, narrative summary) + searchable/paginated detailed records.

## Local Setup

```bash
npm install
cp .env.example .env.local   # Add your Zoho OAuth & Catalyst credentials
npm run dev
```

Run checks:
```bash
node --test tests/pipeline.test.mjs && npm run lint && npm run build
```

## Environment Variables (Server-Side Only)

| Variable | Required | Description |
|----------|----------|-------------|
| `ZOHO_DC` | Yes | Zoho Data Center (`com`, `in`, `eu`, `au`, `jp`, `ca`, `sa`, `ae`) |
| `ZOHO_CLIENT_ID` | Yes | Zoho OAuth 2.0 Client ID |
| `ZOHO_CLIENT_SECRET` | Yes | Zoho OAuth 2.0 Client Secret |
| `ZOHO_REFRESH_TOKEN` | Yes | Refresh Token with scope `ZohoCatalyst.mlkit.READ` |
| `PROJECT_ID` | Yes | Numeric Catalyst Project ID |
| `ORG_ID` | Yes | Numeric Catalyst Org ID (required if project is in a non-default Org) |
| `API_DOMAIN` | Yes | Catalyst API base URL (e.g. `https://api.catalyst.zoho.in`) |

> Never prefix these with `NEXT_PUBLIC_`. All Zoho credentials stay strictly on the server in Next.js Route Handlers.

## Deploying via Zoho Catalyst Slate UI

1. **Push to Git:** Push this project to your GitHub / GitLab / Bitbucket repository (ensure `.env.local` is gitignored).
2. **Open Slate in Catalyst Console:** Go to your Catalyst project → **Slate** (left sidebar) → click **Start Exploring** (if first time) → **Create Slate App** / **New Deployment**.
3. **Connect Repository:** Authorize your Git provider, select this repository and branch, and set **Framework** to **Next.js** (Build command: `npm run build`).
4. **Add Environment Variables:** Under **Environment Variables** in the Slate setup/settings UI, add `ZOHO_DC`, `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, `PROJECT_ID`, `ORG_ID`, and `API_DOMAIN`.
5. **Deploy:** Click **Deploy** — Slate will build and publish your app to `https://<your-app>.onslate.<dc>` (auto-redeploying on future pushes).
