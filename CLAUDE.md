# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Daily Dose is a Slack bot that automates daily standup meetings for teams. Built with Node.js, it uses Slack's Bolt framework, PostgreSQL/Supabase for data storage, and Prisma as the ORM.

## Don't

High-leverage footguns specific to this repo. Read before editing:

- **Don't inline Block Kit** at call sites — every block lives in `src/utils/blockHelper.js`. See `docs/slack-markdown-guidelines.md`.
- **Don't parallelize Slack calls across teams** — Slack rate-limits at ~1 req/sec/channel. Process teams sequentially.
- **Don't proxy Slack endpoints through Cloudflare** — must be DNS-only (orange cloud OFF). Edge buffering breaks the 3-second ack window and is the recurring source of `/dd-*` timeouts. See `DEPLOYMENT.md`.
- **Don't put internal refactors in `web/src/data/changelog.json`** — that file is user-facing. Internal changes go in `CHANGELOG.md` only.
- **Don't put admin-panel changes in `web/src/data/changelog.json`** — the admin panel (`/admin/*`, `src/routes/admin.js`) is an internal operator tool, not a user-facing bot feature, and that file feeds the public changelog page and the on-deploy Slack broadcast. It **does** belong in `CHANGELOG.md`, which is the complete technical audit trail: an admin-only release with an empty `CHANGELOG.md` leaves no record of what shipped.
- **Don't hand-roll date math** — dayjs is a dependency of both the backend (`package.json`) and the web app (`web/package.json`). No `new Date()` arithmetic, no `getUTCDate()`/`toISOString().slice()`, no month-name arrays. On the frontend, go through `web/src/utils/adminFormat.ts`, which is where `dayjs.extend(utc)` is registered.
- **Don't read modal rich_text values directly** — use `messageHelper.extractPlainText()` or `convertRichTextToSlack()`.
- **Don't bypass `permissionHelper`** — always check via `isTeamAdmin()` / `isOrgOwner()`. Admins resolve team from channel; owners must pass team name explicitly.
- **Don't gate org-scoped features behind `requireSuperAdmin`** — an org `OWNER`/`ADMIN` must be able to do everything to their own org's data. `requireSuperAdmin` is only for platform-wide operations that cross org boundaries (creating/deleting organizations, cross-org stats). Gating an org-scoped feature above org admin makes it unreachable for the people it's built for: the holiday import shipped super-admin-only and no org owner could use it. If a dependency or operation feels too risky for an org admin, that's an argument about the dependency, not the access tier — say so explicitly rather than quietly raising the gate.

## Development Commands

### Core Operations

- `npm run dev` - Start development server with nodemon
- `npm start` - Start production server
- `node src/app.js` - Direct app startup

### Database Operations

- `npx prisma generate` - Generate Prisma client after schema changes
- `npx prisma db push` - Push schema changes to database
- `npx prisma studio` - Open Prisma database GUI

**Migration policy:** `prisma/migrations/` is populated and committed — the repo uses real migrations, not pure `db push`. Confirm with the user before generating a new migration vs. pushing; don't mix the two workflows in the same change.

### Utility Scripts

- `npm run seed` - Seed organization data
- `npm run org:add-admin` - Add organization admin
- `npm run standup:trigger` - Manually trigger standup reminders/followups
  - Supports specific team: `node scripts/triggerStandup.js reminder "Team Name"`
  - Supports all teams: `node scripts/triggerStandup.js reminder --all` (with confirmation)
  - Followup reminders: `node scripts/triggerStandup.js followup "Team Name"` or `followup --all`
- `npm run standup:post` - Send manual standup posts
  - Post for specific team: `node scripts/sendManualStandup.js post "Team Name"`
  - Post for all teams: `node scripts/sendManualStandup.js post --all` (with confirmation)
  - Supports `--date YYYY-MM-DD` for specific dates
  - Supports `--dry-run` for previewing without sending
  - Remind specific team: `node scripts/sendManualStandup.js remind "Team Name"`
  - Remind all teams: `node scripts/sendManualStandup.js remind --all` (with confirmation)
- `npm run release:dm -- [active|mcp|all]` - One-off: DM a user-facing release note (a `changelog.json` entry) to users from the bot (the `--` separator is required so npm forwards the arguments)
  - Audiences: `active` (members of an active team), `mcp` (a live MCP connection or personal token), `all` (every user). Asks which one when omitted
  - Supports `--version X.Y.Z` for a specific entry (default: the latest)
  - Supports `--dry-run` to list the recipients without sending
  - Supports `--yes` / `-y` to skip the confirmation prompt
  - Records nothing, so a second run sends again. Every release is already DMed to all users automatically on deploy; this is for a re-send or a narrower audience
- `npm run slack:info` - View Slack team information
- `npm run team:members [team-name] [date]` - Check active team members and reminder eligibility
- `npm run team:promote` - Promote team member to admin
- `npm run team:migrate-members -- <source-team> <target-team> [options]` - Move all active members from one team to another (the `--` separator is required so npm forwards the arguments to the script)
  - Supports `--dry-run` to preview without making changes
  - Supports `--keep-source` to copy members instead of moving them (source membership stays active)
  - Supports `--reset-role` to add migrated members as `MEMBER` regardless of their source role
  - Supports `--allow-cross-org` to migrate between teams in different organizations (creates target org membership if missing)
  - Supports `--yes` / `-y` to skip the confirmation prompt
- `npm run debug:scheduler` - Debug scheduler jobs

### Slack Manifest Management

- `npm run manifest:create` - Create new Slack app manifest
- `npm run manifest:update` - Update existing Slack app manifest
- `npm run manifest:dry-run` - Preview manifest changes
- `npm run manifest:validate` - Validate the manifest with Slack's `apps.manifest.validate` and stop (the update path runs this first anyway)
- `npm run manifest:export` - Print the manifest Slack currently holds, to confirm an update landed

### Web Frontend (React SPA)

- `cd web && npm run dev` - Start Vite dev server (separate from bot)
- `cd web && npm run build` - Build React app to `web/dist/`
- `cd web && npm run preview` - Preview production build
- `cd web && npm run lint` - Lint frontend code
- `cd web && npm run format` - Format frontend code with Prettier

**Lint & format:** `npm run lint` / `npm run lint:fix` lint the backend `.js` files via the flat ESLint config at the repo root (`eslint.config.js`; `web/` and `public/` are ignored — they have their own tooling). `npm run format` / `npm run format:check` apply the root Prettier config. `web/` keeps its own `lint`/`format` commands.

### Version Management

- `npm run version:patch` - Bump patch version (bug fixes)
- `npm run version:minor` - Bump minor version (new features)
- `npm run version:major` - Bump major version (breaking changes)
- `npm run version:check` - Check version and git status
- `npm run release` - Tag and push release

### Web-Only Release (`web-v*.*.*`)

Deploys only the React app (public site and admin panel UI) via `.github/workflows/deploy-web.yml`. The bot is not restarted, no migration runs, and nobody is notified. Full reference: `DEPLOYMENT.md` → "Web-only release".

**Use it when** every change to ship is under `web/` and works against the backend that is already live.

**Don't use it when** the change needs anything outside `web/`: a new or changed endpoint (including the admin API in `src/routes/admin.js`), a migration, a slash command, or a Slack manifest change. Cut a full release (`/release`) instead; it rebuilds the web app too, so it never needs a web tag as well.

**Steps:**

1. Be on `main`, clean and in sync with origin, with the change already merged
2. Confirm nothing outside `web/` is waiting on a release for this change: `git diff --stat $(git describe --tags --abbrev=0 --match 'v*')..HEAD -- . ':!web'` lists what the live bot does not have yet
3. Pick the next web version. Web tags have their own numbering, independent of the bot's: `git tag -l 'web-v*' --sort=-v:refname | head -1` shows the last one (start at `web-v1.0.0`). Patch for fixes and copy, minor for new pages or features
4. Tag and push: `git tag web-vX.Y.Z && git push origin web-vX.Y.Z`. The tag must match `web-vX.Y.Z` exactly or the workflow rejects it
5. Watch it: `gh run watch $(gh run list --workflow deploy-web.yml --limit 1 --json databaseId -q '.[0].databaseId') --exit-status`. It builds on the runner, swaps `web/dist` on the VPS and checks `/` and `/admin` return 200

**Rules:**

- Pushing the tag deploys to production, so confirm with the user first, as with a full release
- No version bump, no `package.json` edit and no GitHub release are needed: the tag alone triggers the deploy
- `CHANGELOG.md` still gets an entry for the change; leave it under `[Unreleased]`, it is folded into the next full release's section
- A `web/src/data/changelog.json` entry shipped by a web tag only shows on the public changelog page. The Slack announcement for it goes out at the next full release, when the bot restarts on that version
- If the run fails before the swap step, production is untouched: fix and push the next patch tag. Don't move a web tag that has already been pushed

### Changelog Management

**Two separate changelog files serve different purposes:**

1. **CHANGELOG.md** - Development reference only
   - Technical details for developers
   - All implementation details (file names, function names, code changes)
   - Database schema changes and technical fixes
   - Complete audit trail of all changes
   - Follows Keep a Changelog format
   - Not visible to end users

2. **web/src/data/changelog.json** - User-facing changelog
   - Displayed on the web application changelog page
   - Written for end users (non-technical)
   - Focus on user-visible features and improvements
   - Highlight benefits and use cases, not implementation details
   - Use plain language, avoid technical jargon
   - Emphasize what users can do, not how it works internally
   - Include only changes that matter to users

**When to update each:**

- Always update CHANGELOG.md for all changes, admin panel included
- Only update changelog.json for user-visible features, major fixes, or improvements
- Skip technical refactors, dependency updates, internal fixes, and all admin-panel work from changelog.json
- For changelog.json, rewrite technical changes in user-friendly language

## Architecture Overview

### Core Structure

- **Entry Point**: `src/app.js` - Main application file with Slack Bolt setup and Express server
- **Commands**: `src/commands/` - Slack slash command handlers (team, leave, standup, preferences, holiday)
- **Workflows**: `src/workflows/` - Slack interactive component handlers (buttons, modals, actions)
- **Services**: `src/services/` - Business logic (scheduler, standup, team, user)
- **Routes**: `src/routes/` - Express routers (`admin.js` — admin panel API mounted at `/api/admin`)
- **Utilities**: `src/utils/` - Helper functions (date, message, command, user, logger, permission, team, blockHelper)
- **Database**: Prisma ORM with PostgreSQL via Supabase
- **Web Frontend**: React SPA in `web/` directory (served from `web/dist/`)
- **Scripts**: Administrative scripts in `scripts/` directory

### Key Services

- **SchedulerService**: Manages cron jobs for standup reminders and posting
- **StandupService**: Handles standup submission, formatting, and posting logic
- **TeamService**: Team creation, member management, and configuration
- **UserService**: User onboarding and organization membership

### Database Schema

Multi-tenant design with Organizations → Teams → Users hierarchy:

- **Organizations**: One per Slack workspace (slackWorkspaceId unique)
- **Teams**: Multiple per org, linked to Slack channels (slackChannelId unique)
- **Users**: Identified by slackUserId, can join multiple organizations and teams
- **Junction Tables**: OrganizationMember (with OrgRole), TeamMember (with TeamRole)
- **Leave System**: Leave table tracks user absences with date ranges
- **Holiday System**: Holiday table for organization-wide holidays
- **Standup Data**: StandupResponse (submissions), StandupPost (channel posts with thread tracking)

**Key Schema Patterns:**

- All IDs are UUIDs generated by Prisma
- Cascade deletes configured for organizational hierarchy
- Indexes on frequently queried fields (slackUserId, teamId, standupDate)
- TeamMember table has `receiveNotifications` and `hideFromNotResponded` flags for user preferences
- Team table stores times as strings (HH:MM format) with timezone
- Work days stored as JSON array in User table (e.g., [1,2,3,4,5] for Mon-Fri)

### Slack Integration

- Socket mode disabled - uses HTTP endpoints via ExpressReceiver
- Comprehensive slash commands with `/dd-` prefix
- Interactive components (buttons, modals) for standup submission
- Automated posting to team channels with formatting
- Block Kit UI components defined in `src/utils/blockHelper.js`
- All blocks must follow formatting guidelines from `docs/slack-markdown-guidelines.md`
- **Cloudflare gotcha**: Slack endpoints must be DNS-only on Cloudflare (proxy disabled). Cloudflare's edge buffering breaks Slack's 3-second ack window and causes recurring `/dd-*` command timeouts. See `DEPLOYMENT.md`.

### Web Frontend Architecture

- **Framework**: React 19 with TypeScript and Vite
- **Routing**: React Router 7 for client-side routing with SPA fallback
- **Styling**: Tailwind CSS v4 with custom theme support
- **Animations**: Framer Motion for transitions and interactive elements
- **Icons**: Lucide React + LordIcon for animated icons
- **Build Output**: Built to `web/dist/` and served by Express static middleware
- **Pages**: Home, Docs, Scripts (auth-protected), Changelog, Contact, Legal (Privacy, Terms)
- **Components**: Organized by feature (home, docs, scripts, changelog, auth)
- **Theme System**: Dark/light mode with context provider in `web/src/context/ThemeContext.tsx`

### Admin Panel

A web UI at `/admin/*` for operators (org admins, super admins) and, read-only for their own data, every member, served by the same React SPA but routed separately: `App.tsx` branches on `location.pathname.startsWith('/admin')` and renders a dedicated admin `Routes` tree under `AdminLayout` (no public `Navbar`/`ThemeProvider` wrapper). Full feature/API reference: `docs/admin-panel.md`.

- **Backend**: `src/routes/admin.js`, mounted at `/api/admin` in `src/app.js`.
- **Auth**: Slack OAuth (`/auth/slack` → `/auth/callback`), open to any registered user, with httpOnly cookie sessions stored in the `sessions` Prisma table; `requireAuth` middleware validates the `admin_session` cookie. Auth hook on the frontend is `web/src/hooks/useAdminAuth.ts`.
- **Access tiers**: `requireSuperAdmin` (backed by the `super_admins` table) gates **only** platform-wide routes that cross or create org boundaries (organizations CRUD, cross-org stats). Every org-scoped route uses `verifyOrgAccess`, which allows super admins **or** org `OWNER`/`ADMIN` members — org admins are expected to have full control of their own org's data. A plain member (neither tier) can sign in but only reaches the self-service routes (`/my/*`, `/tokens`, `/connections`), which read `req.adminUser` and nothing else; on the frontend `AdminOnly` redirects them from the admin pages to `/admin/my`. Grant super-admin access via `npm run super-admin:add`.
- **Pages/resources**: Login, Dashboard, Organizations, Teams, Approvals, Members, Standups, Holidays, Scheduler, Activity, MCP Usage, My Overview, Tokens (`web/src/pages/admin/`); shared components in `web/src/components/admin/` (`AdminLayout`, `AdminSidebar`, `DataTable`, `AdminModal`, `StatCard`, `StatusBadge`, `StandupHistory`, `ImportHolidaysModal`).

### Environment Configuration

Key environment variables in `.env`:

- **Slack tokens**: BOT_TOKEN, SIGNING_SECRET, APP_TOKEN, USER_TOKEN
- **Database URLs**: DATABASE_URL, DIRECT_URL
- **App settings**: PORT, DEFAULT_TIMEZONE, APP_URL
- **Changelog broadcast**: CHANGELOG_BROADCAST (optional) — controls the on-deploy changelog announcement: a post to each org's `daily-dose-bot` channel, and a DM to every user who hasn't been sent that version (`users.last_release_note_version`). `off` disables both; `dry` logs targets without posting; unset/anything else = live.
- **Logging**: LOG_LEVEL, SENTRY_DSN (optional)
- **Scripts Auth**: SCRIPTS_AUTH_USERNAME, SCRIPTS_AUTH_PASSWORD (for /scripts-docs route protection)
- **Admin Panel OAuth**: ADMIN_OAUTH_REDIRECT_URI (Slack OAuth callback for the admin panel; SLACK_CLIENT_ID/SLACK_CLIENT_SECRET double as the admin OAuth credentials)

## Development Notes

### Web Frontend Development Workflow

**Development Setup:**

1. Main bot runs on port 3000 (configured via PORT env var)
2. Web dev server runs separately: `cd web && npm run dev` (usually port 5173)
3. In development, test web UI via Vite dev server for hot reload
4. Before deployment, build web app: `cd web && npm run build`
5. Production serves built files from `web/dist/` via Express static middleware

**Key Frontend Conventions:**

- All routes use React Router with SPA fallback in `src/app.js`
- Theme switching via ThemeContext (localStorage persistence)
- Page transitions with Framer Motion via PageTransition component
- Protected routes (like /scripts-docs) should implement BasicAuth component
- Mobile-first responsive design with Tailwind breakpoints

**Adding New Web Pages:**

1. Create page component in `web/src/pages/`
2. Add route to `web/src/App.tsx`
3. Update Navbar component if needed
4. Build and test: `npm run build && npm start`
5. Verify SPA fallback works for direct URL access

### Middleware System

- Global logging middleware for all Slack interactions
- Command formatting removal middleware to handle Slack's automatic formatting
- Comprehensive request/response logging for debugging

### Scheduling Architecture

Uses node-cron for:

- Daily standup reminders at configured team times
- Automatic standup posting after collection period
- Daily schedule refresh at midnight
- Timezone-aware scheduling per team

### Data Flow

1. Users join organizations automatically via Slack workspace (OrganizationMember created)
2. Teams created in specific channels with configured times (Team + TeamMember records)
3. Scheduler sends DM reminders at standup time (via schedulerService cron jobs)
4. User clicks button → opens modal (action handler in workflows/)
5. Responses collected via modal submission (StandupResponse created/updated)
6. Summary posted to team channel at posting time (StandupPost record tracks thread)
7. Late submissions added as thread replies (using slackMessageTs from StandupPost)

### Common Development Patterns

**Command Parameter Parsing:**

- Use `commandHelper.parseCommandText()` for consistent parsing
- Support both channel-based (no team name) and name-based (explicit team) commands
- Use `teamHelper.resolveTeamFromContext()` for context-aware team resolution

**Permission Checking:**

- Use `permissionHelper.isTeamAdmin()` and `permissionHelper.isOrgOwner()`
- Context-aware commands allow admins in team channel or owners from anywhere
- Always check permissions before executing admin-only operations

**Date Handling:**

- Use dayjs for all date operations with timezone support — on the frontend too, via `web/src/utils/adminFormat.ts` (see "Calendar dates vs instants" under Project-Specific Conventions)
- Convert team.timezone for accurate scheduling
- Use `dateHelper.isWorkDay()` to check user's work days
- Check holidays with Holiday table before sending reminders

**Message Formatting:**

- Rich text from modals: use `messageHelper.extractPlainText()` or `messageHelper.convertRichTextToSlack()`
- Always escape user input when constructing messages
- Use blockHelper functions for consistent UI
- Test block rendering in Slack (especially mentions, links, formatting)

**Notification System:**

- `TeamMember.receiveNotifications` controls ALL notifications for a user:
  - Standup reminder DMs (though admins are excluded from reminders by role)
  - Admin notifications about team member submissions (notificationService)
- Use `/dd-standup-reminder notify=on/off` to toggle this setting
- Admin submission notifications sent via `notificationService.notifyAdminsOfStandupSubmission()`
- Admins are automatically filtered out of standup reminders in schedulerService

### Permission System

The application implements a role-based permission system for administrative commands:

- **Organization Owners**: Users who created the organization (have access to all teams)
- **Team Admins**: Members with ADMIN role in TeamMember table (can manage specific teams)
- **Permission Helper** (`src/utils/permissionHelper.js`): Provides functions to check user roles
- **Context-Aware Commands**: Automatically resolve team from channel for admins, require explicit team name for owners

### Manual Standup Trigger Commands (Admin/Owner)

Slash commands for manual control of automated standup operations:

- `/dd-standup-remind [team-name]` - Manually send standup reminders to all active team members
- `/dd-standup-post [date] [team-name]` - Post standup summary for any date (includes late responses)
- `/dd-standup-preview [date] [team-name]` - Preview standup summary as ephemeral message before posting
- `/dd-standup-followup [team-name]` - Send followup reminders to members who haven't responded
- `/dd-standup-history` - View own standup submission history

**Implementation Details:**

- Commands use context-aware team resolution via `teamHelper.js`
- Admins can run commands in team channel without team name
- Owners must specify team name when running from any location
- Date parsing supports optional YYYY-MM-DD format for historical standups
- All commands integrated with existing `schedulerService` and `standupService` logic

### Block Kit UI Development

When creating or modifying Slack UI components:

- **ALWAYS** write reusable block functions in `src/utils/blockHelper.js` - never inline blocks
- **ALWAYS** follow formatting guidelines from `docs/slack-markdown-guidelines.md`
- Use consistent emoji prefixes for message types (see blockHelper.js for conventions)
- Prefer rich_text_input for multi-line text fields in modals
- Use context blocks for supplementary information
- Test blocks in Slack to ensure proper rendering

### Documentation Requirements

When adding/updating features:

1. **README.md**: Document all user-facing commands and features
2. **Slack Manifest**: Update `scripts/updateSlackManifest.js` if adding new commands or permissions
3. **Web Docs**: Update documentation pages in `web/src/` if feature has web UI
4. **Agent Assistance**: Call readme-updater agent after feature additions
5. **Block Kit**: Ensure UI follows `docs/slack-markdown-guidelines.md`

### Testing Approach

Jest is the test runner. Tests live in `test/`; run them with `npm test` (also `npm run test:watch`, `npm run test:coverage`). Continue to manually test Slack interactions for behavior that isn't unit-testable.

- Run the unit tests with `npm test`
- Test slash commands in Slack workspace
- Verify scheduler jobs with `npm run debug:scheduler`
- Check team member eligibility with `npm run team:members`
- Test web frontend locally with `cd web && npm run dev`

### Deployment & Infrastructure

- **Two deploy paths**: a `v*.*.*` tag deploys everything (bot, migrations, Slack manifest, web build) via `deploy-version.yml`; a `web-v*.*.*` tag deploys only the web app (public site and admin panel UI) via `deploy-web.yml`, with no bot restart. The admin API is backend, so a frontend change that needs a new or changed API must go out with a full release, not a web tag.
- **`DEPLOYMENT.md`** is authoritative for production setup (Hetzner VPS, Nginx, GitHub Actions, Supabase, Slack app config). Read it before changing infra-touching code.
- **`docker-compose.yml`** — local containerized stack.
- **`ecosystem.config.js`** — PM2 process config used in production.
- **`slack-app-manifest.json`** — committed Slack app manifest; managed via `npm run manifest:*` scripts.
- **Cloudflare**: keep Slack-facing DNS records DNS-only (orange cloud OFF). Proxy buffering breaks the 3-second ack window — recurring source of `/dd-*` timeouts.

### Repository Layout Notes

- **`admin/`** — empty placeholder directory.
- **`CONTRIBUTING.md`** — contributor workflow and conventions.
- **`docs/`** — the canonical `slack-markdown-guidelines.md`, `admin-panel.md`, `VERSIONING.md`, `README-manifest.md`, and `notification-service-examples.md`. `docs/plans/` holds the active roadmap; `docs/archive/` holds completed/historical plans, user stories, and the superseded implementation guide.
- **`.code-notes/`** and **`.agent/`** — scratchpad directories for tool/agent notes; not part of production code. Treat as ignorable unless the user references them.

## Project-Specific Conventions

These are non-obvious rules specific to this codebase. Generic engineering practices are intentionally omitted.

- **Notification flag semantics**: `TeamMember.receiveNotifications` controls _all_ notifications for a user (reminder DMs _and_ admin submission notifications). `TeamMember.hideFromNotResponded` hides a user from the "not responded" list in posted summaries. Toggle via `/dd-standup-reminder notify=on/off`. Admins are additionally filtered out of standup reminders by role in `schedulerService`.
- **Permission checks**: always go through `permissionHelper.isTeamAdmin()` / `isOrgOwner()`. Admins resolve team from current channel; owners must pass team name explicitly.
- **Two access tiers, one dividing line**: org `OWNER`/`ADMIN` has full control over **their own org's data** — teams, members, standups, holidays (including import), scheduler. `requireSuperAdmin` is reserved for operations that span or create orgs: the Organizations page, cross-org aggregate stats. In practice: a new org-scoped route uses `verifyOrgAccess` (which lets super admins through anyway), and reaching for `requireSuperAdmin` on org-scoped data is a design smell. Mirrors the Slack side, where `/dd-*` admin commands require org admin, not a platform role.
- **Block Kit**: every block must live in `src/utils/blockHelper.js` — never inline blocks at call sites. Follow `docs/slack-markdown-guidelines.md` for formatting (mentions, links, rich_text).
- **Bulk Slack operations**: process teams sequentially, not in parallel — Slack rate-limits at ~1 req/sec/channel.
- **Date handling**: dayjs everywhere, backend and frontend — never raw `Date` arithmetic or manual formatting. Backend: use the team timezone; check `dateHelper.isWorkDay()` and the `Holiday` table before sending reminders. Frontend: use `web/src/utils/adminFormat.ts`.
- **Calendar dates vs instants** — the recurring off-by-one in this repo. Prisma `@db.Date` columns (`Holiday.date`, `standupDate`, `lastStandupDate`) are _calendar dates_ that serialize as UTC midnight and must be read with `dayjs.utc(v)`. Everything else (`createdAt`, `lastUsedAt`, `submittedAt`) is a real _instant_ and reads local with `dayjs(v)`. Two traps: `dayjs(v).utc()` is not `dayjs.utc(v)` — dayjs parses a bare `YYYY-MM-DD` as _local_ midnight, so converting afterwards shifts the day back for viewers east of UTC; and comparing a stored date against "today" needs **both** clocks — UTC for the stored value, local for today, or the status flips hours early or late depending on the viewer's side of the meridian.
- **Rich text from modals**: use `messageHelper.extractPlainText()` or `convertRichTextToSlack()` — don't read modal values directly.
- **Two changelogs, two audiences**: `CHANGELOG.md` is the technical audit trail (always updated — including admin-panel work); `web/src/data/changelog.json` is user-facing (only user-visible bot changes, plain language — never admin-panel work, since it drives the public changelog page and the deploy-time Slack broadcast).

- Ask for confirmation before risky operations
