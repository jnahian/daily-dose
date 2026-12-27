# Deployment Guide - Hetzner VPS

This guide covers the setup and deployment of the Daily Dose bot to a Hetzner VPS using GitHub Actions.

## Table of Contents

- [Slack App Setup](#slack-app-setup)
- [Database Setup (Supabase)](#database-setup-supabase)
- [Environment Variables Reference](#environment-variables-reference)
- [Prerequisites](#prerequisites)
- [VPS Initial Setup](#vps-initial-setup)
- [SSH Key Setup](#ssh-key-setup)
- [Firewall Configuration](#firewall-configuration)
- [Nginx Reverse Proxy](#nginx-reverse-proxy)
- [Deployment Workflow](#deployment-workflow)
- [Running in Production (PM2)](#running-in-production-pm2)
- [Monitoring](#monitoring)
- [Troubleshooting](#troubleshooting)
- [Security Considerations](#security-considerations)
- [Backup Strategy](#backup-strategy)

---

## Slack App Setup

### 1. Create the Slack App

1. Go to [api.slack.com/apps](https://api.slack.com/apps) and click **Create New App**.
2. Choose **From an app manifest**.
3. Select your workspace and paste the manifest from `scripts/updateSlackManifest.js` (run `npm run manifest:dry-run` to preview it).

### 2. Required Bot Token Scopes

| Scope              | Purpose                 |
| ------------------ | ----------------------- |
| `channels:read`    | List public channels    |
| `chat:write`       | Post messages           |
| `commands`         | Register slash commands |
| `groups:read`      | List private channels   |
| `im:write`         | Send DMs                |
| `users:read`       | Look up user info       |
| `users:read.email` | Match users by email    |

### 3. Required User Token Scopes

| Scope           | Purpose               |
| --------------- | --------------------- |
| `channels:read` | Resolve channel names |

### 4. Disable Socket Mode

Daily Dose uses HTTP endpoints, not Socket Mode. Make sure **Socket Mode is off** in your app settings (Features → Socket Mode).

### 5. Collect Your Tokens

After installing the app to your workspace, collect:

| Token                  | Where to find it                                        |
| ---------------------- | ------------------------------------------------------- |
| `SLACK_BOT_TOKEN`      | OAuth & Permissions → Bot User OAuth Token (`xoxb-...`) |
| `SLACK_SIGNING_SECRET` | Basic Information → Signing Secret                      |
| `SLACK_USER_TOKEN`     | OAuth & Permissions → User OAuth Token (`xoxp-...`)     |

---

## Database Setup (Supabase)

### 1. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Wait for provisioning to complete.

### 2. Get connection strings

In your Supabase project: **Settings → Database → Connection string**

- **`DATABASE_URL`**: Use the **URI** (pooled connection, port 6543) — used by Prisma at runtime.
- **`DIRECT_URL`**: Use the **direct connection** string (port 5432) — used by Prisma for migrations.

### 3. Push the schema

```bash
npx prisma db push
```

This creates all tables defined in `prisma/schema.prisma`.

### 4. Baseline committed migrations (one-time, required)

The version deploy workflow (`.github/workflows/deploy-version.yml`) runs
`npx prisma migrate deploy`, which applies the committed migrations in
`prisma/migrations/`. On a database that was first provisioned with
`prisma db push` (step 3), the schema is already current but Prisma's
migration-history table does not record those migrations as applied — so
`migrate deploy` tries to run them against the already-current schema and
fails (e.g. `DROP INDEX ... does not exist`, error `P3018`).

Baseline the database **once** so the history matches reality. First see
what's recorded:

```bash
npx prisma migrate status
```

If a migration is reported as **failed** (a partial `migrate deploy` got
recorded), clear it before baselining — `resolve` runs no DDL, it only
updates the history table:

```bash
# clear the failed record (only if migrate status shows one)
npx prisma migrate resolve --rolled-back 20260318061742_
```

Then mark every migration whose changes are already present as applied
(run against the production `DATABASE_URL`; skip any `migrate status`
already lists as applied):

```bash
npx prisma migrate resolve --applied 20250903182624_initial_setup
npx prisma migrate resolve --applied 20260318061742_
npx prisma migrate resolve --applied 20260520044120_standup_response_team_date_index
npx prisma migrate resolve --applied 20260616131600_team_status
npx prisma migrate resolve --applied 20260616140000_add_soft_delete_columns
```

Confirm with `npx prisma migrate status` — it should report
"Database schema is up to date!". After baselining, future releases apply
only genuinely new migrations automatically. List the names with
`ls prisma/migrations/`; mark each one created on or before the currently
deployed version as `--applied`.

---

## Environment Variables Reference

Create a `.env` file at the project root and fill in the values below.

| Variable                | Required | Description                                                                                    |
| ----------------------- | -------- | ---------------------------------------------------------------------------------------------- |
| `SLACK_BOT_TOKEN`       | Yes      | Bot OAuth token (`xoxb-...`)                                                                   |
| `SLACK_SIGNING_SECRET`  | Yes      | Slack app signing secret                                                                       |
| `SLACK_APP_TOKEN`       | No       | App-level token — not required for HTTP mode                                                   |
| `SLACK_USER_TOKEN`      | Yes      | User OAuth token (`xoxp-...`)                                                                  |
| `DATABASE_URL`          | Yes      | Supabase pooled connection URL                                                                 |
| `DIRECT_URL`            | Yes      | Supabase direct connection URL                                                                 |
| `PORT`                  | No       | HTTP port (default: `3000`)                                                                    |
| `DEFAULT_TIMEZONE`      | No       | Fallback timezone (default: `America/New_York`)                                                |
| `APP_URL`               | Yes      | Public base URL of the app (e.g. `https://dd.example.com`)                                     |
| `LOG_LEVEL`             | No       | Log verbosity: `debug`, `info`, `warn`, `error` (default: `info`)                              |
| `SENTRY_DSN`            | No       | Sentry DSN for error tracking (optional)                                                       |
| `SCRIPTS_AUTH_USERNAME` | **Yes**  | Username for `/scripts` route — Required. The app will refuse to start without this.           |
| `SCRIPTS_AUTH_PASSWORD` | **Yes**  | Password for `/scripts` route — Required. The app will refuse to start without this.           |
| `CONTACT_SLACK_CHANNEL` | No       | Slack channel/user ID that receives website contact-form submissions (form disabled if unset). |

---

## Prerequisites

### VPS Requirements

- Ubuntu 20.04+ or similar Linux distribution
- Node.js 18+ installed
- PM2 process manager
- Git
- PostgreSQL or access to Supabase database

### GitHub Secrets Setup

Add these secrets to your GitHub repository (Settings → Secrets and Variables → Actions):

```
VPS_HOST=your-vps-ip-address
VPS_USERNAME=your-vps-username
VPS_SSH_KEY=your-private-ssh-key
VPS_PORT=22
APP_PORT=3000
```

## VPS Initial Setup

### 1. Connect to your VPS

```bash
ssh your-username@your-vps-ip
```

### 2. Install Node.js

```bash
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs
```

### 3. Install PM2 globally

```bash
sudo npm install -g pm2
```

### 4. Setup PM2 to start on boot

```bash
pm2 startup
# Follow the instructions displayed
```

### 5. Clone your repository

The deploy workflow `cd`s into `/var/www/html/daily-dose/`, so clone there, as the same user you put in `VPS_USERNAME`:

```bash
sudo mkdir -p /var/www/html/daily-dose
sudo chown "$USER": /var/www/html/daily-dose
git clone https://github.com/your-username/daily-dose.git /var/www/html/daily-dose
cd /var/www/html/daily-dose
```

### 6. Install dependencies

```bash
npm ci
```

### 7. Setup environment variables

```bash
nano .env
```

Fill in your environment variables (see [Environment Variables Reference](#environment-variables-reference) above).

### 8. Setup database

```bash
npx prisma generate
npx prisma db push
```

### 9. Create logs directory

```bash
mkdir -p logs
```

### 10. Start the application

```bash
pm2 start ecosystem.config.js --env production
pm2 save
```

## SSH Key Setup

### 1. Generate SSH key pair (on your local machine)

```bash
ssh-keygen -t rsa -b 4096 -C "github-actions@daily-dose"
```

### 2. Copy public key to VPS

```bash
ssh-copy-id -i ~/.ssh/id_rsa.pub your-username@your-vps-ip
```

### 3. Add private key to GitHub Secrets

- Copy the content of `~/.ssh/id_rsa` (private key)
- Add it as `VPS_SSH_KEY` secret in GitHub

## Firewall Configuration

Open necessary ports:

```bash
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 3000/tcp  # App port
sudo ufw enable
```

---

## Nginx Reverse Proxy

If you want to serve the bot behind a domain with HTTPS, install Nginx and Certbot:

```bash
sudo apt install nginx certbot python3-certbot-nginx -y
```

Create `/etc/nginx/sites-available/your-domain.conf`:

```nginx
server {
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Enable it and get a certificate:

```bash
sudo ln -s /etc/nginx/sites-available/your-domain.conf /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d your-domain.com
```

Update your `.env`:

```
APP_URL=https://your-domain.com
```

Update your Slack app's **Request URL** in Event Subscriptions and Slash Commands to `https://your-domain.com/slack/events`.

---

## Deployment Workflow

Production deploys run from `.github/workflows/deploy-version.yml` when a `v*.*.*` tag is pushed (`npm run release` pushes one). It:

1. Checks the tag matches `package.json`'s version, then runs lint and tests
2. SSHes into the VPS as `VPS_USERNAME` and stops `DAILY_DOSE_BOT`
3. Checks out the tag on a `release-<version>` branch
4. Installs dependencies, generates the Prisma client and applies committed migrations (`npx prisma migrate deploy`)
5. Builds the web app
6. Pushes the Slack manifest if manifest-related files changed
7. Starts the app with PM2 and runs `pm2 save`
8. Checks `/health`

### Web-only release

A change that only touches `web/` (the public site or the admin panel UI) can go out without a bot release or a restart, by pushing a `web-v*.*.*` tag:

```bash
git checkout main && git pull
git tag web-v1.0.0
git push origin web-v1.0.0
```

`.github/workflows/deploy-web.yml` then:

1. Builds `web/` from that tag on the GitHub runner
2. Uploads the build to `web/dist.new` on the VPS
3. Swaps it in as `web/dist` and checks `/` and `/admin` return 200

The bot keeps running: Express serves `web/dist` from disk. Only static files change; the bot's code, dependencies and database stay on the released `v*.*.*` tag. The workflow can also be run by hand from the Actions tab, which builds the branch it is run on.

A web release notifies nobody. The changelog announcement (org channels and user DMs) is sent by the bot when it starts, from the `changelog.json` in its own tagged checkout; a web release neither restarts the bot nor changes that checkout. A new `changelog.json` entry published by a web tag only appears on the public changelog page.

Web tags have their own numbering, independent of the bot's version. A normal `v*.*.*` release still rebuilds the web app from its own tag (step 5 above), so it never needs a web tag as well.

**A web release can run ahead of the bot.** The backend the web app talks to, including the admin API in `src/routes/admin.js`, only changes with a `v*.*.*` release. Don't web-tag a frontend change that needs a new or changed API: ship it with a full release.

`.github/workflows/deploy.yml` (deploy on every push to `main`) is disabled in GitHub. Leave it off: it runs `git pull origin main` and `prisma db push`, which fight the tag checkout and the migration history above.

## Running in Production (PM2)

The app runs under PM2 as **`DAILY_DOSE_BOT`** (defined in `ecosystem.config.js`) from `/var/www/html/daily-dose/`. SSH in as the user in `VPS_USERNAME` before running anything:

```bash
ssh your-username@your-vps-ip
cd /var/www/html/daily-dose
```

### Start the app

```bash
pm2 start ecosystem.config.js --env production
pm2 save   # remember the process list for reboots
```

`--env production` is required: without it PM2 uses the `env` block, which sets `NODE_ENV=development` and a different port.

After a reboot, `pm2 startup` (VPS setup step 4) brings it back. If it didn't, run `pm2 resurrect`.

### Everyday commands

```bash
pm2 status                            # up or down, restart count, memory
pm2 restart DAILY_DOSE_BOT            # restart; the app re-reads .env on boot
pm2 stop DAILY_DOSE_BOT
pm2 logs DAILY_DOSE_BOT               # live logs
pm2 logs DAILY_DOSE_BOT --lines 200   # recent history
pm2 monit                             # live CPU and memory
```

Logs are also written to `logs/out.log`, `logs/err.log` and `logs/combined.log`, so `tail -f logs/err.log` works too.

### Gotchas

- **Never use `sudo pm2`.** Each Linux user has its own PM2, so `sudo pm2 status` shows an empty list and the bot looks gone.
- **`PORT` in `.env` is ignored under PM2.** PM2 sets `PORT` from `env_production` in `ecosystem.config.js` (`3090`, unless `PORT` was exported in the shell that ran `pm2 start`), and dotenv doesn't override a variable that's already set. Check which port is live with `curl -s localhost:3090/health`; Nginx's `proxy_pass`, the firewall rule and the `APP_PORT` secret must all match it. To change the port, edit `ecosystem.config.js`, then run `pm2 delete DAILY_DOSE_BOT && pm2 start ecosystem.config.js --env production && pm2 save`. A plain `pm2 restart` keeps the old value.
- **The checkout sits on a `release-<version>` branch**, not `main`, after a tag deploy.

### Deploy a release by hand

Prefer pushing a tag. Use this only when the GitHub Action can't run; it repeats what the workflow does:

```bash
cd /var/www/html/daily-dose
pm2 stop DAILY_DOSE_BOT

# Replace v1.18.4 with the tag to deploy; the branch name drops the "v"
git fetch --all --tags --force
git checkout -B release-1.18.4 tags/v1.18.4

npm ci --production
npx prisma generate
npx prisma migrate deploy

cd web && npm ci && npm run build && cd ..

# Only if the release changed slash commands, scopes or OAuth redirect URLs
node scripts/updateSlackManifest.js

pm2 start ecosystem.config.js --env production || pm2 restart DAILY_DOSE_BOT
pm2 save
```

Don't swap in `git pull origin main` or `npx prisma db push`. `db push` changes the schema without recording a migration, so the next tag deploy's `migrate deploy` can fail on changes that are already there.

## Monitoring

### Check application status

```bash
pm2 status
pm2 logs DAILY_DOSE_BOT
```

### View health check

```bash
curl http://localhost:3000/health
```

### Monitor logs

```bash
pm2 logs DAILY_DOSE_BOT --lines 100
```

## Troubleshooting

### Common Issues

1. **Permission denied during deployment**
   - Ensure SSH key is properly added to `~/.ssh/authorized_keys`
   - Check file permissions: `chmod 600 ~/.ssh/authorized_keys`

2. **Port already in use**
   - Check if another process is using port 3000: `sudo lsof -i :3000`
   - Kill the process or change the PORT in environment variables

3. **Database connection errors**
   - Verify DATABASE_URL and DIRECT_URL in .env
   - Ensure database is accessible from VPS

4. **PM2 app not starting**
   - Check logs: `pm2 logs DAILY_DOSE_BOT`
   - Verify all environment variables are set
   - Ensure Prisma client is generated: `npx prisma generate`

### Health Check Endpoints

- `GET /health` - Returns application health status
- Response: `{"status": "healthy", "timestamp": "...", "service": "daily-dose"}`

## Security Considerations

1. Use environment variables for all sensitive data
2. Keep VPS and dependencies updated
3. Use firewall to restrict access
4. Regularly rotate SSH keys and tokens
5. Monitor logs for unusual activity

## Backup Strategy

1. Database backups (if using local PostgreSQL)
2. Environment configuration backup
3. Application logs retention policy
