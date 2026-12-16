# Step-by-Step Guide: Deploy Ledgr to Render + Supabase

This guide walks through deploying **Ledgr** from scratch on **Render**:

1. **Supabase** (Postgres database + Auth)
2. **Backend API (`ledgr-api`)** — Render Web Service
3. **Frontend (`ledgr-web`)** — Render Static Site
4. **Final Wiring & Smoke Verification**

> **Shortcut:** The repository also includes [`render.yaml`](../render.yaml) (Render Blueprint) if you prefer creating both services together via **New + → Blueprint**. The manual steps below explain every screen and setting in detail.

---

## Step 1: Prepare Supabase (Database & Auth Keys)

1. Go to [Supabase Dashboard](https://supabase.com/dashboard) and open your target project (recommended: create a dedicated `ledgr-prod` project rather than reusing dev).
2. Ensure all SQL migrations in `supabase/migrations/*.sql` are pushed to that project:
   - Either push from your machine using Supabase CLI (`pnpm supabase link --project-ref <PROD_REF>` then `pnpm db:push`), **or**
   - Trigger the manual GitHub Action [`.github/workflows/deploy-migrations.yml`](../.github/workflows/deploy-migrations.yml).
3. In **Supabase Dashboard → Settings → API Keys**, copy and keep these values ready _(Ledgr works seamlessly with both Supabase's new `sb_publishable_...` / `sb_secret_...` keys and legacy keys)_:
   - **Project URL:** `https://xfuljaytreaoqesoupmn.supabase.co`
   - **Publishable Key (`sb_publishable_...`):** map to `VITE_SUPABASE_ANON_KEY` (web) and `SUPABASE_ANON_KEY` (API)
   - **Secret Key (`sb_secret_...`):** map to `SUPABASE_SERVICE_ROLE_KEY` _(secret — **API only**, never commit to Git or add to `ledgr-web`!)_
4. In **Authentication → Providers → Email**:
   - Confirm Email + Password sign-in is enabled.
   - Set **Minimum password length** to **`10`** (matches `MIN_PASSWORD_LENGTH` in `@ledgr/shared`).

---

## Step 2: Create the Backend Web Service (`ledgr-api`) on Render

Deploy the API **first** so you have its live URL ready when building the frontend.

1. Log in to [Render Dashboard](https://dashboard.render.com) and click **New +** → **Web Service**.
2. Connect your GitHub account and select the **`Ledgr`** repository.
3. Configure the **Web Service** settings:
   - **Name:** `ledgr-api`
   - **Region:** **Singapore** _(closest Render region to India)_
   - **Branch:** `main`
   - **Runtime:** Choose **Docker** _(recommended)_ or **Node**:
     - **Option A — Docker (Recommended, uses repo Dockerfile):**
       - **Language / Runtime:** `Docker`
       - **Root Directory:** _(leave blank)_
       - **Dockerfile Path:** `./apps/api/Dockerfile`
       - **Docker Build Context Directory:** `.`
     - **Option B — Native Node (if not using Docker):**
       - **Language / Runtime:** `Node`
       - **Build Command:**
         ```bash
         pnpm install --frozen-lockfile && pnpm --filter @ledgr/shared build && pnpm --filter @ledgr/api build
         ```
       - **Start Command:**
         ```bash
         node apps/api/dist/server.js
         ```
   - **Instance Type:** `Free` _(for testing)_ or `Starter` _(recommended for always-on production with zero 50s sleep cold-starts)_.
4. Under **Advanced** → **Health Check Path**:
   - Set **Health Check Path** to: **`/health`**
5. Under **Environment Variables**, click **Add Environment Variable** for each key:

   | Key                         | Value                                      | Notes                                            |
   | :-------------------------- | :----------------------------------------- | :----------------------------------------------- |
   | `NODE_ENV`                  | `production`                               | Required                                         |
   | `PORT`                      | `4000`                                     | Matches `Dockerfile` (`EXPOSE 4000`)             |
   | `SUPABASE_URL`              | `https://xfuljaytreaoqesoupmn.supabase.co` | From Step 1                                      |
   | `SUPABASE_ANON_KEY`         | `<your-sb_publishable_...-key>`            | Supabase Publishable key                         |
   | `SUPABASE_SERVICE_ROLE_KEY` | `<your-sb_secret_...-key>`                 | Supabase Secret key (API only)                   |
   | `CORS_ORIGINS`              | `http://localhost:5173`                    | **Temporary** until Step 3 gives you the web URL |

6. Click **Create Web Service** (or **Deploy Web Service**).
7. Wait for the build logs to show `Your service is live 🎉` and verify the API in your browser:
   - Copy the service URL at the top of the page (for example: `https://ledgr-api.onrender.com`).
   - Open `https://ledgr-api.onrender.com/health`.
   - Confirm it returns JSON:
     ```json
     { "status": "ok", "service": "ledgr-api", "timestamp": "...", "db": "ok" }
     ```

---

## Step 3: Create the Frontend Static Site (`ledgr-web`) on Render

1. In [Render Dashboard](https://dashboard.render.com), click **New +** → **Static Site**.
2. Select the same **`Ledgr`** GitHub repository.
3. Configure the **Static Site** settings:
   - **Name:** `ledgr-web`
   - **Branch:** `main`
   - **Root Directory:** _(leave blank)_
   - **Build Command:**
     ```bash
     pnpm install --frozen-lockfile && pnpm --filter @ledgr/shared build && pnpm --filter web build
     ```
   - **Publish Directory:**
     ```text
     apps/web/dist
     ```
4. Under **Environment Variables**, add these **3** public variables _(never add `SUPABASE_SERVICE_ROLE_KEY` here!)_:

   | Key                      | Value                                                                                |
   | :----------------------- | :----------------------------------------------------------------------------------- |
   | `VITE_SUPABASE_URL`      | `https://xfuljaytreaoqesoupmn.supabase.co`                                           |
   | `VITE_SUPABASE_ANON_KEY` | `<your-sb_publishable_...-key>`                                                      |
   | `VITE_API_URL`           | `https://ledgr-api.onrender.com` _(exact URL copied from Step 2, no trailing slash)_ |

5. Click **Create Static Site** and wait for the build to complete.
6. **Add SPA Routing Rewrite Rule (Mandatory for React Router!):**
   - Inside `ledgr-web`, open **Redirects/Rewrites** in the left sidebar.
   - Click **Add Rule**:
     - **Source:** `/*`
     - **Destination:** `/index.html`
     - **Action:** **`Rewrite`** _(not Redirect!)_
   - Click **Save Changes**.
7. Copy your live frontend URL (for example: `https://ledgr-web.onrender.com`).

---

## Step 4: Connect Production Origins (CORS & Supabase Auth)

Now that `ledgr-web` has its final HTTPS domain (`https://ledgr-web.onrender.com`), wire it into **both** the API and Supabase:

1. **Update API CORS on Render (`ledgr-api`):**
   - Open `ledgr-api` → **Environment** in the left sidebar.
   - Edit **`CORS_ORIGINS`** and set it to your exact frontend URL (comma-separated if you also have a custom domain):
     ```text
     https://ledgr-web.onrender.com
     ```
     _(No trailing slash, e.g., never `https://ledgr-web.onrender.com/`.)_
   - Save changes — Render will automatically redeploy `ledgr-api` with the updated CORS allowlist.

2. **Update Auth URLs on Supabase:**
   - Open Supabase Dashboard → **Authentication → URL Configuration**.
   - Set **Site URL** to:
     ```text
     https://ledgr-web.onrender.com
     ```
   - Under **Redirect URLs**, click **Add URL** and add:
     ```text
     https://ledgr-web.onrender.com/reset-password
     ```
   - Click **Save**.

---

## Step 5: Alternative One-Click Blueprint Setup (`render.yaml`)

Instead of Steps 2–3 manually:

1. In Render Dashboard, click **New +** → **Blueprint**.
2. Select the **`Ledgr`** repository (Render auto-detects `render.yaml`).
3. Render prompts you only for the `sync: false` fields (`SUPABASE_SERVICE_ROLE_KEY` → paste your `sb_secret_...` key, `CORS_ORIGINS` → your `https://ledgr-web....onrender.com` URL, and `VITE_API_URL` → your `https://ledgr-api....onrender.com` URL).
4. Once both services deploy cleanly, verify the exact assigned Render URLs match (`CORS_ORIGINS` on `ledgr-api` matches `ledgr-web`, and `VITE_API_URL` on `ledgr-web` matches `ledgr-api` — if you update `VITE_API_URL`, click **Manual Deploy → Clear build cache & deploy** on `ledgr-web`), then update Supabase Auth URLs per **Step 4**.

---

## Step 6: Post-Deploy Verification Checklist

Open `https://ledgr-web.onrender.com` and verify:

- [ ] Sign up / sign in works without console CORS errors.
- [ ] Onboarding creates workspace (`POST /api/me` + `create_workspace` RPC).
- [ ] Quick-Add transaction saves cleanly (Online & Offline PWA queue).
- [ ] Daily Book close-day works (`close_day` RPC).
- [ ] **Download Excel (`.xlsx`)** and **Download PDF (`.pdf`)** trigger downloads from `https://ledgr-api.onrender.com`.

---

## Common Issues & Fixes

| Symptom                                                | Cause                                                 | Fix                                                                                                              |
| :----------------------------------------------------- | :---------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------- |
| Refreshing `/app/transactions` shows **404 Not Found** | Missing SPA rewrite on Static Site                    | In `ledgr-web` → **Redirects/Rewrites**, add `/*` → `/index.html` with action **Rewrite**.                       |
| Export PDF/Excel fails with **CORS error** in DevTools | `CORS_ORIGINS` missing or has trailing slash          | Set `CORS_ORIGINS=https://ledgr-web.onrender.com` on `ledgr-api` (exact origin, plural key name `CORS_ORIGINS`). |
| Frontend still calls `http://localhost:4000`           | `VITE_API_URL` added after build                      | Set `VITE_API_URL` on `ledgr-web` and click **Manual Deploy → Clear build cache & deploy**.                      |
| First API request takes ~30–50 seconds                 | Render **Free** Web Service spins down after 15m idle | Normal on Free tier; upgrade `ledgr-api` to **Starter** for always-on instant responses.                         |
| `/health` returns `{"status":"ok","db":"error"}`       | Wrong Supabase URL or `SUPABASE_SERVICE_ROLE_KEY`     | Verify `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` on `ledgr-api`.                      |
