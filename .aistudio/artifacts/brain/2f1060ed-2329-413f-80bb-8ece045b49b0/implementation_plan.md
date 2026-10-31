# Cloudflare Pages & Edge API Deployment Architecture Plan

## 1. Architectural Vision & Compatibility Goals

This plan equips **Shivaji College (University of Delhi) ERP Pro** to deploy cleanly to **Cloudflare Pages with Edge API Functions** while preserving 100% compatibility with the Google AI Studio Build Node.js development/preview runtime (`npm run dev` on port 3000 via `tsx server.ts` and `npm run build` via `vite build`).

### Dual-Runtime Architecture
1. **Google AI Studio Build & Local Node Runtime (Unchanged)**:
   - Continues running `tsx server.ts` on port `3000` with Express + Vite middleware in development and compiled static assets in production.
2. **Cloudflare Pages + Pages Functions Edge Runtime (New)**:
   - **Static Frontend Assets (`dist/`)**: Built by `vite build` with SPA fallback routing (`public/_redirects`) and institutional enterprise security headers (`public/_headers`) copied automatically into `dist/`.
   - **Cloudflare Pages Functions (`functions/api/[[route]].ts`)**: A Web-Standard (`Request`/`Response` + Web Crypto SHA-256) catch-all Edge Function that handles all `/api/*` endpoints (`/api/health`, `/api/cloudflare/readiness`, `/api/student-portal/*`, `/api/attendance/*`, `/api/fees/*`, `/api/exams/*`, `/api/admin/*`, `/api/courses/*`, `/api/governance/codebase-scan`, `/api/governance/batch-remediate`, `/api/governance/batch-rollback`, and `/api/ai/assistant` via Gemini REST/Edge fetch) with zero Node-only binary dependencies.
   - **Wrangler & CI/CD Tooling**: Includes `wrangler.toml`, `package.json` Cloudflare scripts (`cf:build`, `cf:preview`, `cf:deploy`, `cf:typecheck`), `.env.example` documentation for Cloudflare environment variables, and `.github/workflows/cloudflare-deploy.yml` for automated GitHub Actions deployments.
   - **In-App Cloudflare Deployment Readiness & Edge Diagnostics Panel**: A dedicated interactive view inside the **Governance Module** (`cloudflare_deploy` sub-tab) that inspects runtime environment detection (AI Studio Cloud Run vs. Cloudflare Pages Edge vs. Local Node), verifies all Cloudflare deployment artifacts (`wrangler.toml`, `_redirects`, `_headers`, Edge Functions parity, Firebase Firestore binding, and Gemini API proxy status), runs live Edge endpoint latency/health probes, and provides copyable Wrangler CLI / GitHub Actions configuration snippets and downloadable deployment reports.

---

## 2. Planned Files & Codebase Additions

### A. Cloudflare Configuration, Redirects, Headers & CI/CD
1. **`/wrangler.toml`**:
   - Configures Cloudflare Pages project name (`shivaji-college-erp-pro`), `pages_build_output_dir = "dist"`, `compatibility_date = "2025-02-01"`, and `compatibility_flags = ["nodejs_compat"]`.
   - Defines non-secret `[vars]` defaults (`ERP_ENV = "cloudflare-pages"`, `INSTITUTION_CODE = "DU-SHIVAJI-065"`).
2. **`/public/_redirects`**:
   - Ensures Cloudflare Pages routes `/api/*` to Pages Functions and falls back all SPA client routes (`/* /index.html 200`) without 404s on deep links.
3. **`/public/_headers`**:
   - Configures security headers (`X-Frame-Options`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`) and immutable caching for hashed Vite `/assets/*` bundles.
4. **`/.github/workflows/cloudflare-deploy.yml`**:
   - Automated GitHub Actions workflow triggered on `main` pushes and pull requests: runs TypeScript type-checking (`npm run lint`), runs the ERP acceptance suite (`ERP_TEST_MODE=true npx tsx tests/studentPortalAcceptance.test.ts`), builds the production bundle (`npm run build`), and deploys to Cloudflare Pages via `cloudflare/wrangler-action@v3`.
5. **`/.env.example` & `/package.json`**:
   - Documents `GEMINI_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_API_TOKEN` in `.env.example`.
   - Adds non-intrusive scripts (`"cf:build": "vite build"`, `"cf:preview": "npx wrangler pages dev dist"`, `"cf:deploy": "npm run build && npx wrangler pages deploy dist --project-name=shivaji-college-erp-pro"`) while keeping `"dev": "tsx server.ts"` and `"build": "vite build"` intact.

### B. Edge-Compatible API Layer (`/functions/api/[[route]].ts`)
- Implements a self-contained Cloudflare Pages Function (`onRequest`) using Web Standard `Request`, `Response`, `URL`, and `crypto.subtle.digest('SHA-256', ...)` so every backend API route in `/server.ts` works identically on Cloudflare's Edge network:
  - `GET /api/health` & `GET /api/cloudflare/readiness` (returns runtime edge telemetry, region/colo metadata from `request.cf`, and artifact readiness checks).
  - Full ERP domain endpoints (`/api/student-portal/*`, `/api/attendance/*`, `/api/fees/*`, `/api/exams/*`, `/api/admin/*`, `/api/courses/*`).
  - Governance & Scanner endpoints (`/api/governance/codebase-scan`, `/api/governance/batch-remediate`, `/api/governance/batch-rollback`).
  - `POST /api/ai/assistant` using `env.GEMINI_API_KEY` with Edge-safe Gemini REST API invocation and deterministic academic ERP fallback.

### C. Cloudflare Readiness Service & Governance UI Component
1. **`/src/services/cloudflareDeployService.ts`**:
   - Defines structured readiness checks across 6 deployment dimensions:
     1. *Wrangler & Pages Build Config (`wrangler.toml` & `dist/` output)*
     2. *SPA Routing & Asset Caching (`public/_redirects` & `public/_headers`)*
     3. *Edge API Functions Parity (`functions/api/[[route]].ts` — 18 routes)*
     4. *Web Crypto SHA-256 & Node Compatibility (`nodejs_compat`)*
     5. *Firebase Firestore & Auth Cross-Origin Edge Readiness*
     6. *GitHub Actions CI/CD & Secret Bindings (`GEMINI_API_KEY`)*
   - Provides live Edge API probe execution (`probeCloudflareEdgeReadiness()`), Wrangler CLI command generator, and one-click export of the Cloudflare Deployment Readiness Dossier (PDF/CSV).
2. **`/src/components/governance/CloudflareDeployPanel.tsx`** & **`/src/components/modules/GovernanceModule.tsx`**:
   - Adds a **"Cloudflare Edge Deploy"** sub-tab in the Governance Module adhering to the SaaS & Dashboard design constitution (single-elevation hairline cards, tabular numerals `tabular-nums`, unboxed metadata with `·` separators, live interactive Edge Probe runner, route parity table, and copyable configuration artifacts).
   - Adds matching `/api/cloudflare/readiness` route in `/server.ts` so both the local/Cloud Run server and Cloudflare Pages Functions respond with live readiness diagnostics.

---

## 3. Verification & Acceptance Testing

1. **Automated Acceptance Suite (`/tests/studentPortalAcceptance.test.ts`)**:
   - Add **Suite 9: Cloudflare Pages & Edge Functions Readiness Verification** testing:
     - Presence and validity of `wrangler.toml`, `public/_redirects`, `public/_headers`, `.github/workflows/cloudflare-deploy.yml`, and `functions/api/[[route]].ts`.
     - Direct invocation of the Cloudflare Pages Function `onRequest` handler with standard Web `Request` objects across `/api/health`, `/api/cloudflare/readiness`, `/api/student-portal/summary`, and `/api/governance/batch-remediate`.
     - Verification of `/api/cloudflare/readiness` on the Express server.
2. **Build & Type Verification**:
   - Run `npm run lint` (`tsc --noEmit`) and `compile_applet` (`vite build`) to verify zero TypeScript errors and confirm `dist/_redirects` and `dist/_headers` are emitted into the production build output.
