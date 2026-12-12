# Free deployment

| Part | Service | Free-tier limits to know (checked December 2026) |
|---|---|---|
| Frontend | Vercel Hobby | **Personal, non-commercial use only** |
| API + ML scoring | Render free web service | Sleeps after 15 min idle; about 1 min to wake; 750 instance hours per month per workspace; may restart any time |
| Database | TiDB Cloud Starter (MySQL-compatible) | 5 GiB row storage and 50M request units per month; when used up, it throttles or refuses connections until next month or a spend limit is set |
| Sign-in | Google Identity Services | Free |

Why not others: Aiven stopped offering new free MySQL services on 6 November 2026, and Render's free database is Postgres that expires after 30 days.

The ML model needs no separate service: the API scores the exported JSON file.

Free plans change. Check each pricing page before you start, and do not add a payment method or spend limit if you want a hard zero.

## 0. Push to GitHub
Create a repository and push this folder (`.env` files are already ignored).

## 1. Database (TiDB Cloud)
1. Sign up at https://tidbcloud.com and create a **Starter** instance in Singapore (closest to Nepal). Leave the spending limit unset.
2. Open **Connect** and note host, port (4000), user (it has a prefix) and password.
3. In the SQL editor run `CREATE DATABASE finance; USE finance;`, then paste all of `server/db/schema.sql` and run it.
4. Run `SHOW CREATE TABLE transactions;` and check that `fk_tx_user` is listed.

TiDB ignores `CHECK` constraints unless enabled. The API validates amounts, so this is fine.

## 2. Google OAuth client ID
1. In https://console.cloud.google.com create a project.
2. Configure the **OAuth consent screen** (Google Auth Platform): External, app name, your email.
3. **Credentials > Create > OAuth client ID > Web application.**
4. Authorized JavaScript origins: `http://localhost` and `http://localhost:5173`. No redirect URI or client secret is needed.
5. While the app is in "Testing", only the test users you add can sign in. Publish it to let anyone sign in.

## 3. API (Render)
1. At https://render.com choose **New > Blueprint** and select your repository (it reads `render.yaml`).
2. Fill in `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `GOOGLE_CLIENT_ID`. Set `CLIENT_ORIGIN` to `http://localhost:5173` for now.
3. After deploy, open `https://YOUR-SERVICE.onrender.com/api/health`, then `/api/health/db`. Both should say `ok`.

## 4. Frontend (Vercel)
1. Edit `client/vercel.json`: replace `YOUR-SERVICE.onrender.com` with your Render host. Commit and push.
2. At https://vercel.com import the repository. Set **Root Directory** to `client` (framework: Vite).
3. Add `VITE_GOOGLE_CLIENT_ID` and `VITE_CURRENCY=NPR`. Leave `VITE_API_URL` unset. Deploy.

The rewrite makes `/api` come from the same site as the page, so the sign-in cookie is not treated as third-party (which Safari and others block). Do not point `VITE_API_URL` at `onrender.com`: sign-in would not persist.

## 5. Connect the two
1. In Render set `CLIENT_ORIGIN` to your Vercel URL, with no trailing slash (comma-separate several).
2. In Google Cloud add the same URL to Authorized JavaScript origins. Changes can take a few minutes.

Only your production URL will work for sign-in, not Vercel preview URLs.

## 6. Verify end to end
- [ ] `https://YOUR-APP.vercel.app/api/health` returns `"status":"ok"` and a model date (tests the rewrite)
- [ ] Sign in with Google; your name appears
- [ ] Add one income and one expense; dashboard totals match
- [ ] Edit, filter and delete a transaction
- [ ] Refresh the page: still signed in
- [ ] Savings insights shows baseline mode on a new account
- [ ] Optional: `npm run seed -- you@gmail.com` from `server/` with a local `.env` pointing at TiDB; insights switches to model mode
- [ ] A second Google account sees none of the first account's data
- [ ] Sign out returns to the login page

## Troubleshooting
| Symptom | Fix |
|---|---|
| First load is very slow | Render is waking. Wait a minute. |
| Google button says origin not allowed | Add the exact URL in Google Cloud (step 5). |
| `/api/health/db` fails | Check `DB_*`, the user prefix, `DB_SSL=true`. |
| `/api/...` returns the HTML page or 404 | Check the Render host in `vercel.json`. |
| Deploy fails on missing variables | Fill every variable listed in `server/.env.example`. |
