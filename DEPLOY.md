# Deploying Rebel Budget

The live app runs as one free Render web service with a free Supabase Postgres database.

- **Render** builds the root `Dockerfile`. The React frontend and the FastAPI backend run together on one port.
- **Supabase** holds the data. The backend creates its tables on startup, so you do not need to run any migrations.
- **GitHub Actions** runs a small query every day, so the free Supabase project does not pause.

Render redeploys automatically each time you push to the connected branch.

## 1. Create the Supabase database

1. Create a project at [supabase.com](https://supabase.com). Save the database password.
2. Pick a region near your Render region (see step 2). The Blueprint uses `virginia`, which pairs with Supabase `us-east-1`.
3. In the project dashboard, open **Connect** and copy the **Session pooler** connection string (port `5432`):

   ```
   postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
   ```

   Put your database password in place of `<password>`.

> Use the **Session pooler**, not the direct connection. On the free plan, the direct connection is IPv6-only, and Render cannot reach it.

The backend turns on SSL (`sslmode=require`) on its own and checks each pooled connection before it uses it. Do not add anything to the URL.

## 2. Create the Render service

1. Sign in at [render.com](https://render.com) and connect your GitHub account.
2. Click **New > Blueprint** and select this repository. Render reads `render.yaml`.
3. If your Supabase region is not `us-east-1`, change `region` in `render.yaml` first. The comments in that file list each Render region with its Supabase region.
4. Render asks for the two secrets:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | The Session pooler string from step 1 |
   | `OPENAI_API_KEY` | Your OpenAI API key |

5. Click **Apply**. The first build takes several minutes.

The app runs at `https://rebel-budget.onrender.com`. If that name is taken, Render picks a different address.

### Environment variables

`render.yaml` sets these variables. You only change them in the Render dashboard (**Environment** tab).

| Variable | Set by | Purpose |
|---|---|---|
| `DATABASE_URL` | You | Supabase connection string |
| `OPENAI_API_KEY` | You | AI chat and categorization |
| `SECRET_KEY` | Render (random, once) | Signs login tokens. A change signs out every user. |
| `USE_HTTPS` | `render.yaml` (`true`) | HTTPS redirect, security headers, trusted hosts |
| `OPENAI_MODEL` | `render.yaml` (`gpt-6-luna`) | Model for chat and categorization |
| `AI_REQUESTS_PER_HOUR` | `render.yaml` (`30`) | AI request limit per user per hour |
| `ALLOWED_HOSTS` | Optional | Comma-separated hosts. Default: the Render hostname. |
| `CORS_ORIGINS` | Optional | Comma-separated origins. Default: the Render URL. |

Set `ALLOWED_HOSTS` and `CORS_ORIGINS` only if you add a custom domain. Include the Render address in both lists as well as your domain.

## 3. Keep the Supabase project awake

Supabase pauses a free project after 7 days without activity. The workflow `.github/workflows/supabase-keepalive.yml` runs `select now();` every day at 09:17 UTC.

1. In GitHub, open **Settings > Secrets and variables > Actions**.
2. Add a repository secret named `SUPABASE_DB_URL`. Use the same Session pooler string as `DATABASE_URL`.
3. Open the **Actions** tab, select **Supabase keep-alive**, and click **Run workflow** to test it.

GitHub turns off scheduled workflows in a repository that has no commits for 60 days. If that happens, turn the workflow on again from the **Actions** tab.

## 4. Check the deploy

- Open `https://<your-app>.onrender.com/api/health`. The response is `{"status": "healthy", ...}`.
- Open the app, create an account, and add an expense. Then check that the row is in the Supabase **Table Editor**.

## 5. Make yourself admin

Admin access comes only from the `is_admin` column in the `users` table. No email address is an admin by default.

1. Create your account in the app.
2. In Supabase, open **SQL Editor** and run:

   ```sql
   update users set is_admin = true where email = 'you@example.com';
   ```

3. Sign out and sign in again. The login token carries `is_admin`, so the old token does not have it.

After that, you can give admin to other users from the app's admin routes.

## Free plan behaviour

- **Sleep:** Render stops a free service after about 15 minutes without requests. The first request after that can take up to a minute. While it waits, the app shows a "waking up" notice and keeps you signed in.
- **AI replies** do not trigger the waking-up notice, because they are often slow even when the server is awake.
- **Data** is in Supabase, not on the Render container. Redeploys and sleeps do not lose data.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Build fails at `yarn install --frozen-lockfile` | `frontend/yarn.lock` is out of date. Run `yarn install` in `frontend/` and commit the lockfile. |
| `could not translate host name` or a connection timeout on startup | `DATABASE_URL` uses the direct connection. Change it to the Session pooler string. |
| `password authentication failed` | The password in `DATABASE_URL` is wrong, or it has special characters that need URL encoding (for example `@` becomes `%40`). |
| `400 Invalid host header` | The address is not in `ALLOWED_HOSTS`. Add it, or clear `ALLOWED_HOSTS` to use the Render default. |
| Redirect loop | The start command lost `--proxy-headers`. See the `CMD` line in `Dockerfile`. |
| Everyone was signed out after a deploy | `SECRET_KEY` changed. Do not change it after launch. |
| Old version still shows after a deploy | The service worker serves cached files. Reload the page twice, or close and reopen the home screen app. |

## Running on your own server

To run the same image without Render, see **Docker Production Setup** in [README.md](README.md). Set the same environment variables. `PORT` defaults to `8000`.
