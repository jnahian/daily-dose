# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.19.0] - 2026-12-28

### Added

- **Every member can sign in to the panel and see their own teams, standups and leaves.** `GET /api/admin/auth/callback` no longer rejects a user who is neither a super admin nor an org `OWNER`/`ADMIN` (`?error=not_authorized` is gone): any registered `User` gets an `admin_session`. New self-service routes in `src/routes/admin.js`, gated by `requireAuth` only and scoped to `req.adminUser`: `GET /my/teams` (active memberships of active, approved teams, across orgs), `GET /my/standups?startDate=&endDate=` and `GET /my/leaves`. Every other route already checked `verifyOrgAccess` or `requireSuperAdmin`, so a member's session reaches nothing else. Frontend: new `web/src/pages/admin/MyOverview.tsx` at `/admin/my` (nav item "My Overview"); `AdminAuthContext` exposes `isAdmin` (super admin, or at least one administered org); `AdminOnly` in `AdminLayout.tsx` wraps the admin pages in `App.tsx` and redirects a plain member to `/admin/my`; `AdminSidebar` shows a member only My Overview and My Tokens; the login page copy no longer says admins only. Read-only: leaves are still set in Slack. Covered by `test/routes/adminMemberAccess.test.js`. Needs a full release (backend change).
- **Admin Members: standup history per member.** New `GET /api/admin/members/:id/standups?startDate=&endDate=` (`:id` is the `OrganizationMember` id, access via `verifyOrgAccess`, so org `OWNER`/`ADMIN` and super admins) returns that member's responses in teams of that org, newest first; with no `startDate` the window opens 30 days back, and with no `endDate` it has no upper bound. The Members table gains a "Standup history" row action that opens a modal with the new shared `web/src/components/admin/StandupHistory.tsx` (date-range picker plus response cards), the same component My Overview uses.
- **Public site header: Login link.** `web/src/components/Navbar.tsx` gains a "Login" link to `/admin` after the GitHub button, and in the mobile menu. It is a plain `<a>` (full page load), shown on every public page that uses the header.
- **Admin sidebar: organization switcher and account menu.** The org switcher, signed-in user and Log out moved from `AdminTopBar` to a `SidebarFooter` menu in `AdminSidebar.tsx` (Hovera `avatar` added to `web/src/components/ui/`): the trigger shows the active org with an initials avatar and stays usable on the collapsed rail; the menu lists organizations with a check on the active one, then the user's Slack picture, name and email, then Log out. The top bar is gone (`AdminTopBar.tsx` deleted): each page's `PageHeader` is the top row and its `PageTitle` carries the page's nav icon, the sidebar toggle sits in the sidebar header (with a small-screen toggle in `AdminLayout`, where the sidebar is a sheet), and the light / system / dark choice is a radio group in the footer menu. `GET /api/admin/me` now returns `user.email` and a real `user.avatar`: the Slack `profile.image_72` read live with the bot token (`users.info`, existing `users:read` scope), `null` when the lookup fails. Backend change, so it needs a full release.
- **Admin panel shows people by name.** `GET /api/admin/me`, `/members`, the member lookup, `/standups/:teamId/:date`, `/activity` and `/mcp-usage` now label a user with `name` (the Slack real name stored on `users.name`), falling back to `username`, then the Slack ID. They used the Slack username first.
- **Admin Holidays: date picker.** The Date field in the Add and Edit Holiday dialogs is a new `web/src/components/admin/DatePicker.tsx` (Hovera `calendar` in a `popover`, value kept as `YYYY-MM-DD`, closes on a pick), replacing the native date input.
- **Admin Standups: date-range picker.** The From and To date inputs are replaced by Hovera's `date-range-picker` (`web/src/components/ui/date-range-picker.tsx`, with `calendar.tsx` and `popover.tsx`; new web dependencies `react-day-picker` and `date-fns`): presets beside a two-month calendar, applied on Apply, future days disabled. The range is still the `from`/`to` query params sent as `startDate`/`endDate`. `adminFormat.ts` gains `dateParamToLocalDate`, `localDateToParam` and `localToday` for the picker's local `Date` values.
- **Admin tables: search, filter and sort.** The shared `web/src/components/admin/DataTable.tsx` gains sortable column headers (`Column.sort` of `text`/`number`/`date` with optional `sortValue`; empty values last; third click returns to `defaultSort`), single-select filters (`filters: TableFilter[]`), a search that requires every typed word to match, a "No results found" empty state with a Clear search and filters button, and a `toolbar` slot. Search and filters share one Hovera `filter-bar` (`web/src/components/ui/filter-bar.tsx`): applied filters sit inside the search field as "Label is Value" tokens, focusing or typing in the field opens a list of filters to add and then that filter's options (arrow keys, Enter, Escape; Backspace in an empty field removes the last filter; clicking a token reopens its options with a Clear filter entry), and one icon clears search and filters. The copied `filter-bar` gained a `children` slot and `hideClear` on `FilterBarSearch`, an optional `onRemove` on `FilterChip`, and wraps instead of holding a fixed height. Search (`q`), each filter key, `sort`/`dir`, `page` and `size` are kept in the URL query string (`urlState`, `urlPrefix` for pages with two tables), written with `replace` and omitted at their defaults; `AdminSidebar` drops the query string on org switch. The rows-per-page control moved from the toolbar to the table footer, which now stays visible whenever a table has more than 10 rows; it is a `DropdownMenu` radio group, not a native `<select>`, whose popup closed by itself after a click. Per page: Teams (status, timezone), Members (role, team, last standup within 7 days via new `isWithinLastDays` in `adminFormat.ts`), Organizations (status), Approvals (sort only, oldest first), Holidays (status, year via new `yearOf`, source), Standups (team, completion, and a From/To range sent as the endpoint's existing `startDate`/`endDate`; the single-`date` list mode is gone and the dashboard heatmap links with `from`/`to`), Tokens (status; the clients table uses `urlPrefix="clients."`), Activity (now a `DataTable` with team and timing filters and a Load more that raises `limit` by 50 up to the API's 200), Zoho employee mappings (now a `DataTable`, `urlPrefix="map."`), Scheduler (a `filter-bar` search over team name and timezone). Frontend only: no API change.
- **Admin dashboard: what needs attention today.** New `src/services/adminStatsService.js` (`getOrgStats`, `getGlobalStats`, `getCalendar`) backs an extended `GET /api/admin/stats` and `GET /api/admin/stats/charts`; shapes are documented in `docs/admin-panel.md`. A member is _expected_ on a day when their team is active and approved, their membership is active, they are not on leave, and the day is a work day for them and not an org holiday (the rule `standupService.getActiveMembers` uses for reminders); "today" is per team in the team's timezone, via `teamService.getMembersWithStatusByTeam`. The org response adds `today`, `trend` (7-day completion against the 7 days before), `teamsToday` (expected, submitted, late, on leave, who has not submitted, posted or not), `attention` (pending approvals, members not submitted once the team's standup time has passed, a failed or warning Zoho sync without the raw error text, teams with no members, teams whose standup time is not before the posting time), `blockers` (last 7 days, max 20) and `generatedAt`. The super-admin response adds `orgs` (teams, members, 7-day completion, last activity). `/stats/charts` adds `calendar` (expected count, working flag and holiday name for every day of the window) and `byTeam[].teamId`. Frontend (`web/src/pages/admin/Dashboard.tsx`, `web/src/components/admin/dashboard/*`, `DashboardCharts.tsx`, `StatCard.tsx`): a Needs attention card, linked stat tiles with a trend line, a Today by team table, a Recent blockers list, an Organizations table for super admins, skeleton loading, an "Updated" time with Refresh, and a chart range remembered in `localStorage` (`admin-dashboard-range`). The completion chart divides by each day's expected count, leaves days off as gaps and shades them; team bars and heatmap cells link into Standups. `web/src/pages/admin/Standups.tsx` accepts `?teamId=&date=&team=` (opens that day's responses), `?date=` and `?teamId=` (filtered list with a clearable badge). Covered by `test/routes/adminStats.test.js` and `test/routes/adminStatsCharts.test.js`. Needs a full release (backend change).

- **Web-only releases.** Pushing a `web-v*.*.*` tag runs the new `.github/workflows/deploy-web.yml`: it builds `web/` from that tag on the GitHub runner, uploads the build to `web/dist.new` on the VPS with `appleboy/scp-action`, swaps it in as `web/dist`, and checks `/` and `/admin` return 200. The bot is not restarted, since Express serves `web/dist` from disk, and the VPS git checkout, dependencies and database stay on the released `v*.*.*` tag. It can also be run by hand (`workflow_dispatch`). `deploy-version.yml` is unchanged and still rebuilds the web app on a full release; its `v*.*.*` tag filter does not match `web-v…` tags. Caveat documented in `DEPLOYMENT.md` and `CLAUDE.md`: the admin API (`src/routes/admin.js`) is backend, so a frontend change that needs a new or changed API must ship with a full release.
- Every release with a user-facing entry is now **DMed to all users on deploy**, after the org-channel post. `changelogBroadcastService.broadcastOnDeploy()` calls a new `dmUsers()`: it DMs the latest `changelog.json` entry (same `createChangelogBroadcastBlocks()` blocks) to each non-deleted user whose new `users.last_release_note_version` marker is on another version, one at a time with the existing 1.2 s gap, and sets the marker after each send, so a restart mid-run resumes without duplicates. A null marker (a user created since the last note) is seeded silently, like a never-seen org. A send Slack refuses (`err.data.error`, e.g. a deactivated account) still sets the marker so it is not retried on every boot; a transport error leaves it for the next boot. `CHANGELOG_BROADCAST=off|dry` applies to the DMs too. There is no per-user opt-out, and `receiveNotifications` is not consulted. Migration `20261227160000_add_user_last_release_note_version` adds the nullable column and sets it to `1.18.5` for existing users, so the first DM they get is the next release with a user-facing entry. _User-facing: belongs in `web/src/data/changelog.json` at release time._
- `scripts/sendReleaseNoteDm.js` (`npm run release:dm -- [active|mcp|all]`): a one-off script that DMs a `web/src/data/changelog.json` entry to users from the bot, reusing `createChangelogBroadcastBlocks()`. Audiences: `active` (an active membership of an active, approved team), `mcp` (a non-revoked OAuth grant whose refresh token has not expired, or a live `ddm_` token), `all` (every non-deleted user); with no audience it prompts for one. `--version X.Y.Z` picks an entry (default: latest), `--dry-run` lists recipients without sending (the list is a numbered table, also shown before the confirmation), `--yes` skips the confirmation. It sends sequentially with a 1.2 s gap, prints a progress line per user as it goes (`[ 3/42] U123  Name  sent` or `FAILED: <reason>`), lists the failures again at the end, and records nothing, so a second run sends again. Unlike the on-deploy channel broadcast it does not touch `lastBroadcastVersion`. Covered by `test/scripts/sendReleaseNoteDm.test.js`.

### Changed

- **Admin dashboard: Needs attention moved to the bottom.** `web/src/pages/admin/Dashboard.tsx` renders `AttentionCard` after `DashboardCharts` instead of above the stat tiles. Frontend only.
- **Admin panel UI rebuilt on Hovera UI** (https://ui.hdtl.in, a shadcn-style registry on Radix). Presentation only: no route, `/api/admin` call, permission check or modal flow changed. Components are copied into `web/src/components/ui/` (managed with `web/components.json`, registry alias `@hovera`); new dependencies `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css`; new `@/` path alias for `web/src` (`tsconfig*.json`, `vite.config.ts`) and `web/src/lib/utils.ts` (`cn`). The theme lives in `web/src/admin-theme.css` and is scoped to `html.admin`, a class `App.tsx` toggles on `/admin` routes, so the public site keeps its own type scale, radii and colours; the theme's button gloss is set to `none` and the `PageHeader` fade is a flat fill (no gradients). The shared admin components (`AdminLayout`, `AdminSidebar`, `AdminTopBar`, `DataTable`, `AdminModal`, `StatCard`, `StatusBadge`) keep their props: the sidebar is now collapsible (Cmd/Ctrl+B, icon rail, sheet on mobile), the org switcher is a dropdown menu, `AdminModal` is a Radix dialog. All 13 pages use `Page`/`Button`/`Input`/`NativeSelect`/`Checkbox`/`Card`/`Alert`/`Table`. The panel was dark-only; it now uses the site's light/dark/system theme: the admin routes are wrapped in the same `ThemeProvider` as the public site (`vite-ui-theme`, dark when unset) and `AdminTopBar` has a light/system/dark toggle. Chart colours come from theme tokens. Admin-only, so not in `web/src/data/changelog.json`.

### Fixed

- Admin API Slack client falls back to `SLACK_BOT_TOKEN`. `src/routes/admin.js` built its `WebClient` from `BOT_TOKEN` only, which the production `.env` did not set, so every Slack call from the admin panel ran without a token: the `/me` profile picture lookup, channel lookup by name, org channel creation and the panel's Slack post. It now uses `BOT_TOKEN || SLACK_BOT_TOKEN`.
- Admin dashboard "Today's Completion" and the super-admin "Standups Today" compared the `standup_date` calendar column against server-local midnight, and completion divided by every active team member regardless of leave, work days or holidays. Both now use the calendar-day rules above.
- Admin dashboard completion chart: the top y-axis label ("100%") was clipped.

### Removed

- **Zoho People sync.** Removed the whole integration: `src/services/zoho/` (auth, config, client, mapping, sync, date helper), `src/commands/zoho.js` and its four slash commands (`/dd-zoho-map-member`, `/dd-zoho-unmap-member`, `/dd-zoho-map-list`, `/dd-zoho-sync-status`, also dropped from `slack-app-manifest.json`), the nightly `zoho-sync` cron in `schedulerService` (`ZOHO_SYNC_CRON`), the admin API routes `GET /zoho`, `POST`/`DELETE /zoho/mappings` and `POST /zoho/sync` with `serializeSyncRun`, the `zoho_sync` dashboard attention item (`getOrgStats` no longer takes a serializer), the admin Zoho Sync page and sidebar entry, `scripts/zohoAuthSetup.js` and `scripts/zohoSyncNow.js` (`npm run zoho:auth-setup`, `zoho:sync`), `docs/zoho-setup.md`, the public docs section, the `ZOHO_*` keys in `.env.example`, and their tests. Migration `20261227180000_drop_zoho_integration` drops the `zoho_credentials`, `zoho_user_mappings` and `zoho_sync_runs` tables and the `ZohoSyncType` / `ZohoSyncStatus` enums. Kept: leaves and holidays the sync already created, with their `source` / `external_id` columns and the `ZOHO` value on `LeaveSource` / `HolidaySource`; and the holiday import from an uploaded Zoho People export file, which never used the API.
- Dropped `oauth_tokens.access_token_hash` and `oauth_tokens.access_token_expires_at`, with the column's unique index and plain index (migration `20261227140000_drop_unused_oauth_token_columns`). Nothing has read or written them since 1.18.5 moved access tokens to `oauth_access_tokens`. Irreversible: the old hashes are deleted, and code from 1.18.4 or earlier can no longer run against the database.

## [1.18.5] - 2026-12-27

### Fixed

- MCP OAuth connections no longer get signed out by a lost or duplicated token refresh. `oauthTokenService.rotateRefresh()` replaced the refresh token in place on every refresh (hourly, since access tokens last 1 hour), so if the response never reached the client, or two sessions refreshed at once, the client was left holding a dead refresh token and got `invalid_grant` on its next attempt. Production data for one Claude Code user showed 16 sign-ins since July, 15 of them ending on a refresh whose new access token was never used. The function is now `refreshAccessToken()`: it issues a new access token and slides the 90-day refresh expiry but keeps the same refresh token, which stays valid until revoked or idle for 90 days. Trade-off: refresh tokens are no longer single-use (they remain hashed at rest and revocable from `/mcp-tokens`). _User-facing: belongs in `web/src/data/changelog.json` at release time._
- Parallel sessions of one MCP client no longer invalidate each other's access token. A grant (an `oauth_tokens` row) stored a single access token, so each session's refresh replaced the one the other was holding. Access tokens now live in a new **`oauth_access_tokens`** table (`grant_id`, `token_hash` unique, `expires_at`; cascade-deleted with the grant), and a grant can hold several live ones. `refreshAccessToken()` adds a token and deletes only the grant's expired ones; `verifyAccessToken()` looks the token up there and returns `{ row, user, expiresAt }` (`row` is the grant); `revokeRawToken()` still revokes the whole grant from either token. Migration `20261227120000_add_oauth_access_tokens` creates the table, copies over the access tokens that are still live so connected clients survive the deploy, and makes `oauth_tokens.access_token_hash` / `access_token_expires_at` nullable. Those two columns are no longer read or written and can be dropped in a later migration.
- `authenticateMcp` (`src/mcp/auth/index.js`) returns **500** instead of a 401 challenge when the token lookup itself fails (for example a database error). It previously swallowed every error into a 401, telling the client a valid token was invalid and triggering needless refreshes or sign-ins. Only `InvalidTokenError` from the OAuth check falls through to the legacy `ddm_` check.

### Documentation

- `DEPLOYMENT.md`: new **Running in Production (PM2)** section covering starting, restarting, logs and a manual tag deploy for the `DAILY_DOSE_BOT` process, plus the gotchas (`sudo pm2` shows a different, empty process list; `PORT` in `.env` is ignored under PM2 because `ecosystem.config.js`'s `env_production` sets it first). It replaces "Manual Deployment Commands", which used `git pull origin main` + `prisma db push` (leaves the schema ahead of the migration history, so a later `migrate deploy` can fail) and the wrong process name `daily-dose`. "Deployment Workflow" now describes the tag-triggered `deploy-version.yml` and notes `deploy.yml` (push to `main`) is disabled in GitHub. Setup step 5 clones into `/var/www/html/daily-dose/`, the path both workflows `cd` into, and Monitoring/Troubleshooting use `DAILY_DOSE_BOT`.

## [1.18.4] - 2026-09-02

### Changed

- MCP token-page sessions now last **30 days** instead of 7 (`src/routes/mcpAuth.js`). Both the `sessions.expires_at` row and the `mcp_session` cookie `maxAge` read from a single `SESSION_TTL_MS` constant. Only the `/mcp-tokens` sign-in session is affected — OAuth access tokens (1 hour) and refresh tokens (90 days) in `src/mcp/auth/oauthTokenService.js` are unchanged, as is the admin panel's 7-day session. _User-facing: belongs in `web/src/data/changelog.json` at release time._
- The MCP Slack sign-in link moved from `/api/mcp/auth/slack` to **`/mcp/login`**. The handler was extracted from the router as `startSlackOAuth` and is mounted directly on the Express app in `src/app.js`; the old path stays as a 302 to the new one, so existing bookmarks keep working. It now builds the authorize URL through `slackIdentity.slackAuthorizeUrl()` instead of a second hand-rolled copy, and prunes expired entries from its in-memory `state` map on every sign-in so the public endpoint can't grow it unbounded.
- Both Slack OAuth **callback** paths shortened: `/api/mcp/oauth/slack/callback` → **`/mcp/oauth/cb`** (the one visible while connecting an MCP client) and `/api/mcp/auth/callback` → **`/mcp/cb`**. These are `redirect_uri` values, so `slack-app-manifest.json`'s `redirect_urls` now lists the two new paths in place of the old ones; the tag deploy registers them before starting the new code. The old paths are still routed, but only as terminal stops: `/api/mcp/auth/callback` sends the browser to the token page with `invalid_state` (its `state` lived in the previous process's memory, so nothing reaching it can complete), and `/api/mcp/oauth/slack/callback` is served by the same handler as the new path, so a client flow that began there fails its exchange and gets that reported back cleanly (see below) instead of hanging. No per-path `redirect_uri` plumbing — the ≤10-minute window it would have covered isn't worth a second code path.
- The MCP authorization server's Slack callback (`handleSlackCallback`, `src/mcp/auth/index.js`) now reports a **cancel at Slack or a failed exchange back to the waiting MCP client** on its registered `redirect_uri` (`error=access_denied` / `server_error`, per RFC 6749 §4.1.2.1) via the new `slackAuthBridge.abortAuthorization()`. Previously both landed on `/mcp-tokens` in the browser while the client (e.g. `claude mcp add`) sat on its local callback until it timed out. Only an unknown `state` still falls through to the token page.
- `src/utils/slackIdentity.appBaseUrl()` (APP_URL with any trailing slash stripped) is now the single resolver behind every MCP URL in `src/`: the AS issuer/resource URLs and the token-page redirects. `scripts/updateSlackManifest.js` applies the same strip to `{{APP_URL}}` before substituting it. Previously four resolvers disagreed, so `APP_URL=https://host/` registered `//mcp/cb` with Slack while the app sent `/mcp/cb`.
- Session minting for the admin panel and the MCP token page is one function, `src/utils/sessionHelper.createSession()`; the two callers differ only in cookie name and TTL.
- `scripts/updateSlackManifest.js` now calls Slack's `apps.manifest.validate` (with `app_id`) before every create or update and aborts on failure, printing each problem Slack reports as `pointer: message`. A new `--validate` flag (`npm run manifest:validate`) runs just that check, and `--export` (`npm run manifest:export`) prints the manifest Slack currently holds so an update can be confirmed. Both are used by the new project skill `.claude/skills/update-manifest/SKILL.md`, which covers when to push the manifest from a machine versus letting the tag deploy do it. `docs/README-manifest.md` corrected to match the script: app configuration token plus refresh token (not a user token with `apps:write`), app ID from `SLACK_APP_ID` (no `--app-id` flag), and `scripts/` rather than `src/scripts/`. `makeRequest` keeps the full Slack response on the thrown error so callers can read `errors[]`. Covered by `test/scripts/updateSlackManifest.test.js`.
- `.github/workflows/deploy-version.yml`: a failed `updateSlackManifest.js` run no longer reports a successful deploy. The app is still started, then the job exits non-zero with an annotation, since the new code's `redirect_uri`s are unregistered until the manifest is pushed. The change detector also watches `slack-app-manifest.json` and `src/utils/slackIdentity.js`, so a URL-only change triggers the update.
- `web/vite.config.ts` proxies `^/mcp/` (a RegExp key) to the bot's Express server in dev — matches `/mcp/login`, `/mcp/cb` and `/mcp/oauth/cb` but not the SPA's own `/mcp-tokens` route.

### Added

- `POST /api/mcp/auth/logout` and a **Sign out** button on `/mcp-tokens`, so a 30-day session can be ended from a shared machine without a database delete.
- `test/routes/mcpAuth.test.js` — the Slack authorize redirect, the legacy `/auth/slack` → `/mcp/login` hop, the 30-day expiry on both the session row and the cookie, state expiry and pruning, the legacy callback stop, and logout.
- `test/mcp/auth/slackCallbackRoutes.test.js` — the AS callback's success, cancel, failed-exchange and unknown-state paths; `test/mcp/auth/slackAuthBridge.test.js` asserts the exchange uses `mcpAsRedirectUri()` and covers `abortAuthorization()`.

### Fixed

- `slack-app-manifest.json`: `/dd-zoho-map-list` and `/dd-zoho-sync-status` carried `"usage_hint": ""`, which Slack rejects (`must be more than 0 characters`), so `apps.manifest.validate` failed the whole manifest with `invalid_manifest` and the first v1.18.4 deploy could not register the new `/mcp/cb` and `/mcp/oauth/cb` redirect URLs. Neither handler reads `command.text`, so the key is dropped entirely rather than given a hint — matching `/dd-team-list`, `/dd-leave-list` and `/dd-workdays-show`, the other argument-less commands. Present since 1.18.0, when the Zoho commands were added, and surfaced by the pre-flight validation added in this release; whether `apps.manifest.update` had been rejecting it silently before now is unconfirmed, since a failed manifest update did not fail the deploy until this release either.

- `.github/workflows/deploy-version.yml`: the VPS deploy could not handle a moved tag. `git fetch --all --tags` rejected a tag that had been repointed (`would clobber existing tag`) and aborted the deploy before checkout, and `git checkout tags/<tag> -b release-<version> || git checkout release-<version>` then fell back to a `release-<version>` branch left over from the earlier deploy — still at the old commit — so a retry would have silently redeployed the superseded code. Now `git fetch --all --tags --force` and `git checkout -B release-<version> tags/<tag>`, which reset both to the tag.

### Documentation

- The MCP docs page (`web/src/data/mcpDocs.json`) now shows the **Claude Code CLI form** of the manual-token flow — `claude mcp add --transport http … --header "Authorization: Bearer ddm_…"` — as the lead example under "Advanced — connect with a manual token", with the Claude Desktop JSON kept as the file-based alternative. The `--header` flag was checked against `claude mcp add --help`.

## [1.18.3] - 2026-07-29

Admin panel only — no user-facing bot changes, so nothing was added to
`web/src/data/changelog.json`.

### Added

- Dashboard **Activity** section (`web/src/components/admin/DashboardCharts.tsx`) backed by a new `GET /api/admin/stats/charts?orgId=&days=` route: daily submissions, per-team totals, and per-member activity in one call, window clamped to 7–90 days server-side. Renders standup completion (line), submissions by team (stacked bar), on-time vs late (proportion strip), and a member × day grid built as a real `<table>` so it doubles as the table view. The completion rate is labelled approximate in the UI — `activeMembers` is the org's _current_ roster and membership history isn't tracked, so a day before someone joined reads low.
- Client-side search and pagination in the shared `DataTable`, so all seven consuming pages get them without individual changes. Search box appears above 5 rows, pager above `pageSize` (default 25, `0` disables). Columns supply `value()` for search text and opt out with `searchable: false`. Chosen over server-side paging because these lists are per-org and small.
- Holidays list gained a derived **Status** column (Upcoming / Today / Passed), sorts newest first, and dims passed rows to `opacity-40` while keeping them listed and editable.
- `web/src/utils/adminFormat.ts` — single source for admin date rendering, replacing four ad-hoc `toLocaleDateString()` formatters previously scattered across Approvals, Tokens, Standups, Members and Activity.
- `test/routes/adminStatsCharts.test.js` — covers UTC date serialization, the derived `onTime` field, window clamping at both ends, the exact `since` bound, the empty-activity case, and the 403/400 paths.

### Fixed

- `dateStatus` compared a UTC "today" against a stored calendar date, so a holiday's status flipped by hours depending on the viewer's side of the meridian: "Upcoming" until 06:00 on the day itself at UTC+6, "Today" from 19:00 the evening before at UTC−5. The stored value is a `@db.Date` and reads UTC; "today" is a real instant and reads local.
- `DataTable`'s search matched the wrong text in six of the seven consuming pages. Object and array fields (`Members.teams`, `Approvals.proposedBy`) stringified to `"[object Object]"`, so no real value matched and typing `object` matched every row; derived columns (`Standups.rate`, `Tokens.status`) had no field to fall back to and matched nothing; booleans (`Teams.isActive`, `Organizations.isActive`) matched only `"true"`; and every date column matched its raw ISO string rather than the rendered text.
- Heatmap cells carried an `aria-label` on a bare `<div>`, which screen readers ignore without a role — the grid was unreadable without colour, defeating its purpose as the accessible table view. Added `role="img"`.
- `GET /stats/charts` spanned N+1 calendar days behind a control labelled "Last N days"; the `since` bound is inclusive and today counts.
- Switching orgs left the previous org's search query applied to the new org's rows. Org-scoped pages now key `DataTable` on `activeOrgId`.

### Changed

- Admin date handling moved to **dayjs**, matching the backend (added to `web/package.json`; the root already had it). `adminFormat.ts` splits its inputs — calendar dates parse with `dayjs.utc`, instants with `dayjs` — and is the only place that extends the `utc` plugin. Note the parser is `dayjs.utc(v)`, not `dayjs(v).utc()`: dayjs reads a bare `YYYY-MM-DD` as _local_ midnight, so converting afterwards walks the day backwards east of UTC, which is live for the chart's day keys.
- Admin-panel changes are now recorded in `CHANGELOG.md`. They remain excluded from `web/src/data/changelog.json`, which drives the public changelog page and the on-deploy Slack broadcast. Previously both were skipped, which meant an admin-only release left no record of what shipped.

### Documentation

- `CLAUDE.md` — records the dayjs rule and the calendar-date-vs-instant distinction behind the recurring off-by-one, plus the revised changelog policy above.
- `docs/admin-panel.md` — `DataTable` search/pagination contract (including which columns need `value()`), the `DashboardCharts` views and colour rationale, and the date-parser table.

## [1.18.2] - 2026-07-29

### Fixed

- Zoho People setup could never succeed: `zohoAuthService.exchangeGrantToken()` sent a `redirect_uri` in the self-client token exchange, which Zoho rejects — `accounts.zoho.*` answered with an HTML error page instead of JSON. Zoho's self-client authorization-code flow takes only `client_id`, `client_secret`, `grant_type` and `code`; a Self Client app has no redirect URI to register in the first place. `zohoConfig.js` asserted the opposite in a comment while `scripts/zohoAuthSetup.js` documented the self-client flow, so the two were in direct contradiction.
- Zoho token-request failures reported a bare HTTP status. `requestToken()` fell back to `response.status` whenever the body had no top-level `error` key, and used `response.json()`, which discards a non-JSON body entirely — exactly what a wrong `ZOHO_DATA_CENTER` returns. Now reads the body as text and reports `error: error_description`, the raw body when it isn't JSON, plus the status and the URL called.
- Zoho API authorization failures (`401`/`403`) reported a fixed guess while the actual response body was attached to the error object and never surfaced. `zohoPeopleClient` now reports Zoho's own message across its several error shapes (`error`/`error_description`, `errorCode`/`message`, nested `response.errors`, raw text for HTML), names the rejected endpoint, and branches its hint on whether the message mentions a scope — an OAuth scope mismatch and a Zoho-side permissions gap both arrive as `401`/`403` but need opposite fixes.

### Changed

- Holiday import (`POST /holidays/import/preview`, `POST /holidays/import`) is gated on `verifyOrgAccess` rather than `requireSuperAdmin`, so an org `OWNER`/`ADMIN` can import holidays for their own org. The `xlsx@0.18.5` prototype-pollution/ReDoS advisory that motivated the original gate is now an accepted risk, bounded by an authenticated org admin/owner session and the 5 MB upload cap; only the preview route reaches the parser.

### Removed

- `ZOHO_REDIRECT_URI` — unused, and rejected by Zoho's self-client token exchange. Introduced in 1.18.0; delete the line from any existing `.env`.

### Documentation

- `docs/zoho-setup.md` — end-to-end Zoho People setup, led by the Zoho-side **Settings → Manage Accounts → User Access Control → Function Based Permissions → API access** requirement that blocks every call until granted, plus a troubleshooting table mapping the error strings hit during real setup to their causes. Flags the leave-visibility requirement and `zohoSyncService`'s response field mappings as unverified against a live org.
- `CLAUDE.md` — records the rule that org-scoped features must not be gated behind `requireSuperAdmin`; that tier is only for operations crossing or creating org boundaries.

## [1.18.1] - 2026-07-28

Admin panel only — no user-facing bot changes, so nothing was added to
`web/src/data/changelog.json`. Backfilled: this release shipped under the
earlier policy that excluded admin-panel work from `CHANGELOG.md` as well,
which 1.18.3 reversed.

### Added

- Zoho People sync management (#65) — new `/admin/zoho` page: credential state, per-type sync-run history with the misconfiguration diagnostics added in 1.18.0 (`skippedUnmapped` / `skippedNotApproved` / `skippedInvalid`), employee mappings, and on-demand sync. Gated at org `OWNER`/`ADMIN` via `verifyOrgAccess`, matching the `/dd-zoho-*` slash commands. Credential setup stays on the CLI (`npm run zoho:auth-setup`).
- Bulk holiday import (#62) — import Zoho People holiday exports (`.xls`/`.xlsx`/`.csv`) from the admin panel with a preview/diff step before anything is written (`ImportHolidaysModal`). Shipped super-admin gated; lowered to org `OWNER`/`ADMIN` in 1.18.2.

### Notes

- No database schema changes.
- Zoho request/response field mappings remain unverified against a live Zoho org. A sync returning a high `skippedInvalid` means the org's response field names differ from what `mapZohoHoliday` / `mapZohoLeaveRecord` expect — the sync page reports this explicitly rather than showing a bare zero.

## [1.18.0] - 2026-07-28

### Added

- Zoho People leave & holiday integration: a nightly cron job (`schedulerService`, default `30 1 * * *`, override with `ZOHO_SYNC_CRON`) syncs approved leave and org holidays from Zoho People into the existing `Leave`/`Holiday` tables, tagged with a new `source`/`externalId` pair (`MANUAL` vs `ZOHO`) so synced rows dedupe cleanly on re-sync without disturbing manually-entered leaves/holidays. Since gating (`standupService.getActiveMembers`, `postTeamStandup`'s "On Leave" block) already reads from those same tables, no changes were needed there — Zoho-sourced leave automatically skips reminders and shows up in the "out today" summary line, and a synced holiday skips the whole standup run, same as a manually-entered one.
  - New Prisma models: `ZohoCredential` (per-org OAuth refresh/access token, data center, enabled flag), `ZohoUserMapping` (Slack user ↔ Zoho employee ID, scoped per organization), `ZohoSyncRun` (audit log of each sync attempt: type, status, records synced, error).
  - New service modules under `src/services/zoho/`: `zohoConfig.js`, `zohoAuthService.js` (lazy access-token refresh + one-time grant-token exchange), `zohoPeopleClient.js` (leave-records + holiday-calendar fetch, big-integer-safe JSON parsing via `json-bigint` so large Zoho IDs never round-trip through a JS `Number`), `zohoDateHelper.js` (`dd-MMM-yyyy` parsing), `zohoMappingService.js`, `zohoSyncService.js`.
  - New admin Slack commands: `/dd-zoho-map-member`, `/dd-zoho-unmap-member`, `/dd-zoho-map-list`, `/dd-zoho-sync-status` (`src/commands/zoho.js`), gated the same way as holiday management (org OWNER/ADMIN).
  - New scripts: `npm run zoho:auth-setup -- "<org-name>" <grant-token>` (one-time authorization via Zoho's self-client grant-token flow) and `npm run zoho:sync [org-name]` (manual sync trigger, bypassing the nightly cron).
  - New env vars: `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REDIRECT_URI`, `ZOHO_DATA_CENTER` (default `com`), `ZOHO_SYNC_CRON` (optional).
  - Migration: `prisma/migrations/20260705120000_add_zoho_integration`, `prisma/migrations/20260705130000_scope_zoho_leave_key_to_org` (adds a nullable `Leave.organizationId`, only ever set on ZOHO-sourced rows, and scopes the sync's idempotency key to `(organizationId, source, externalId)` so two Zoho tenants can never collide on the same leave record ID — found in review).
  - Request timeouts (`AbortController`) on both the OAuth token exchange and the People API client, plus a `ZOHO_DATA_CENTER` allowlist check, so a hung endpoint or a typoed data center fail fast with a clear error instead of hanging or silently building an unexpected hostname.
  - A previously-synced Zoho leave is deleted once the source record is no longer approved (was previously left stale until it aged out of the sync window).
  - `ZohoSyncRun` records `skippedUnmapped` / `skippedNotApproved` / `skippedInvalid` alongside `recordsSynced`, and `/dd-zoho-sync-status` surfaces them. Previously a misconfigured integration (employee IDs that don't match what Zoho returns, or response field names the mappers don't recognize) recorded `status: SUCCESS, recordsSynced: 0` — indistinguishable from a night with nothing to sync. A zero-record run with skips now renders an explicit warning pointing at `/dd-zoho-map-list` or the field-name mismatch. (`prisma/migrations/20260728120000_add_zoho_sync_run_skip_counters`, `src/services/zoho/zohoSyncService.js`, `src/commands/zoho.js`)
  - `/dd-zoho-sync-status` resolves the latest run per type with one `findFirst` each instead of deriving it from a `take: 10` list, so a burst of runs of one type can no longer push the other out of the window and make it read as "never synced". Failed runs no longer render the raw thrown message (which can be a Prisma error) — they point to the server logs instead, per `errorHelper`'s policy.
  - The `ZohoSyncRun` audit write no longer masks the underlying Zoho error if the audit insert itself fails.
  - **Known limitations to verify against a real Zoho org before enabling in production**: the Zoho People leave-records/holiday-calendar response field names used in `zohoSyncService.js`'s mappers are a best-effort mapping (documented inline) and may need adjusting per org; leave sync treats any day in an approved leave's date range as a full day off (no half-day granularity, since the `Leave` table has none); a nightly holiday sync is authoritative for any date it returns and will overwrite a manually-entered holiday on the same org/date (an intentional tradeoff, not a bug — Zoho is treated as the source of truth); and the integration account's Zoho profile needs API access enabled plus reporting-manager-level leave visibility for the team, per the feature's original risk notes. Zoho OAuth tokens are stored in plaintext in `zoho_credentials`, consistent with how this app already stores other server-held secrets (e.g. `oauth_clients.client_secret`).

### Changed

- Extracted the pending-team state transitions out of `teamService.approveTeam`/`rejectTeam` into `approvePendingTeam(teamId)` / `rejectPendingTeam(teamId)`, plus a new `getPendingTeamsForOrg(organizationId)` lookup. The Slack button handlers keep their `getPendingTeamForDecision` authorization and now delegate the write, so the `status: PENDING`-scoped `updateMany`/`deleteMany` race guard has a single implementation shared with other callers. Behavior via Slack is unchanged. (#63, `src/services/teamService.js`, `test/services/teamServiceApproval.test.js`)

### Fixed

- `notificationService.notifyOrgAdminsOfPendingTeam` now counts successful admin DMs and, when **none** land, falls back to posting the same approval request into the org's `daily-dose-bot` channel (new `postPendingTeamToOrgChannel`, via `channelService.ensureOrgChannel`). Previously every `chat.postMessage` failure was caught and logged per-recipient with no aggregate check, so a workspace where all DMs failed — or an org with no active `OWNER`/`ADMIN` to DM at all — left the pending team invisible while the proposer was told "an organization admin will review it shortly". Before posting, the fallback invites the org admins into that channel via `channelService.inviteUserToOrgChannel` — `ensureOrgChannel` may have just created it with only the bot in it, in which case the post would land where nobody is watching and the request would still be invisible. The fallback is best-effort and never throws; team creation is unaffected either way. (#63, `src/services/notificationService.js`, `test/services/notificationServicePendingTeam.test.js`)

## [1.17.1] - 2026-07-28

### Fixed

- `schedulerService.scheduleAllTeams` now calls a new `pruneStaleJobs()` after scheduling, stopping any in-memory standup/followup/posting cron job whose team is no longer returned by `getActiveTeamsForScheduling()`. Previously the hourly refresh was add-only, so jobs for teams that became inactive/deleted outside the Slack commands kept firing until a process restart. (#37, `src/services/schedulerService.js`, `test/services/schedulerService.test.js`)
- `scripts/migrateTeamMembers.js` hardening (post-merge review fixes for #59):
  - Name-based team lookup now fails with the list of candidate teams when the same active team name exists in multiple organizations, instead of `findFirst` silently picking an arbitrary org; re-run with the team UUID to disambiguate.
  - Failure paths (team not found, identical/cross-org teams, per-member migration errors, top-level catch) now set `process.exitCode = 1` so automation using `--yes` can detect failures.
  - Short flags (`-y`, `-h`) are excluded from positional team-name parsing, and unknown flags (e.g. a typo like `--dry-runn`) abort with an error instead of being silently ignored and running a real migration.

### Added

- `scripts/migrateTeamMembers.js` (`npm run team:migrate-members -- <source-team> <target-team> [options]`): moves all active `TeamMember` records from one team to another, resolving teams by exact name (case-insensitive) or UUID. Reactivates/creates the target `TeamMember` preserving `role`, `receiveNotifications`, and `hideFromNotResponded`, then soft-deletes (`isActive: false`, `deletedAt`) the source membership; skips duplicating members already active on the target team. Historical `StandupResponse`/`StandupPost` rows are left tied to the original team. Flags: `--dry-run` (preview only), `--keep-source` (copy instead of move), `--reset-role` (force `MEMBER` on the target), `--allow-cross-org` (permit migrating between teams in different organizations, creating/reactivating the target `OrganizationMember` as needed — required by default since teams normally stay within one org), `--yes`/`-y` (skip the confirmation prompt). Prompts for confirmation before writing unless `--dry-run` or `--yes` is passed, following the same `confirmAction` pattern as `triggerStandup.js`/`sendManualStandup.js`.

## [1.17.0] - 2026-07-22

### Added

- Team disable/enable/delete slash commands (team admin or org owner/admin):
  - `/dd-team-disable [team-name]` pauses a team by setting `isActive: false` and tearing down its cron jobs via the new `schedulerService.stopTeamSchedule(teamId)`; the team's members and standup history are preserved. (`src/commands/team.js`, `src/services/teamService.js` `setTeamActive`, `src/services/schedulerService.js`)
  - `/dd-team-enable [team-name]` restores a disabled team (`isActive: true`) and reschedules it via `refreshTeamSchedule` when its status is `ACTIVE` (a still-`PENDING` team is left unscheduled).
  - `/dd-team-delete [team-name]` shows a Block Kit confirmation prompt (`createTeamDeleteConfirmBlocks`) and, on confirm, soft-deletes the team via `teamService.deleteTeam` (`deletedAt` + `isActive: false`, mirroring the admin panel) then stops its schedule. The row and its members/standup history are retained for operator restore, but `deletedAt` hides the team from every Slack lookup so it can't be re-enabled from Slack (unlike a disabled team). Confirm/cancel handled by the `confirm_delete_team_*` / `cancel_delete_team_*` actions with `createTeamDeleteResultBlocks`. (`src/commands/index.js`, `src/utils/blockHelper.js`)
  - All three resolve the target team by explicit name (scoped to the caller's org) or the current channel via new `teamService.findManageableTeamByName` / `findManageableTeamByChannel`, which include disabled but exclude soft-deleted (`deletedAt`) teams, so a disabled team can still be re-enabled or deleted while a deleted one cannot.
  - `permissionHelper.canManageTeam` gained a `{ requireActive = true }` option so disabled teams stay manageable by their admins.
  - Registered the three slash commands in `slack-app-manifest.json` and documented them in `web/src/data/docs.json`.

### Changed

- `teamService.createTeam` now revives a soft-deleted team in a channel instead of throwing "This channel already has a team". The `slackChannelId` column is unique, so a soft-deleted team keeps occupying the channel; `createTeam` detects the `deletedAt` row and reuses it — clearing `deletedAt`, reactivating, applying the caller's new name/times/timezone, and re-asserting the creator as an active team ADMIN via `teamMember.upsert` — so `/dd-team-create` in the channel restores the team (retained members and standup history come back) rather than dead-ending. Returns a `revived` flag so `/dd-team-create` reports "restored" and notes the kept data. An active/disabled team in the channel still blocks creation as before. (`src/services/teamService.js`, `src/commands/team.js`)
- Standup reminder and follow-up DMs now open with a time-of-day greeting ("Good morning", "Good afternoon", "Good evening", or a neutral "Hello" late at night / overnight) instead of a random salutation. The greeting is chosen from the current hour in the **recipient's own** timezone (`User.timezone`), so members on distributed teams each get a correct greeting. Implemented via a new `getTimeGreeting(tz)` helper and a `{greeting}` token in the reminder templates; `getRandomStandupMessage`/`getRandomFollowupMessage` now take an optional `timezone` argument (server-local fallback when omitted or invalid), and `schedulerService` passes `member.user.timezone` at both call sites. (`src/utils/messageHelper.js`, `src/services/schedulerService.js`, `test/utils/messageHelper.test.js`)

## [1.16.2] - 2026-07-09

### Added

- MCP tool-call tracking: every `tools/call` on the `POST /mcp` endpoint now writes an `mcp_tool_calls` row (`user_id`, `tool_name`, `created_at`) from the `handleMcp` choke point. The insert is fire-and-forget with a `.catch()` into `logger.error`, so a tracking failure can never fail a tool call. Rows are written before the tool executes, so counts are call attempts, not successes. (`prisma/schema.prisma`, `prisma/migrations/20260709063754_add_mcp_tool_calls/`, `src/mcp/server.js`)
- `GET /api/admin/mcp-usage?orgId=&days=` returns per-user, per-day MCP tool-call counts for an org, gated by `verifyOrgAccess` with the day window clamped to 1–365. No org is recorded at write time (a user may belong to several), so `organization_members` is joined at read time — a multi-org user's calls appear under each of their orgs. (`src/routes/admin.js`)
- MCP Usage admin page (`/admin/mcp-usage`): a recharts multi-series line chart of per-user tool-call counts over a 7/30/90-day window. Plots the six busiest users and folds the remainder into an "Other" series; hues are keyed to user identity via a persistent slot map, so changing the day range never repaints a surviving series. Adds `recharts` to `web/` (lazy-loaded chunk, ~372 kB). (`web/src/pages/admin/McpUsage.tsx`, `web/src/App.tsx`, `web/src/components/admin/AdminSidebar.tsx`)

### Changed

- Documented the MCP Usage page and `GET /api/admin/mcp-usage` endpoint, including the attempts-not-successes and multi-org read-time-join caveats. (`docs/admin-panel.md`)

## [1.16.1] - 2026-06-23

### Added

- Demo video section on the landing page (`web/src/components/landing/DemoVideo.tsx`): a lazy-loaded, privacy-friendly (`youtube-nocookie`) 16:9 embed rendered between How It Works and FAQ on the homepage, with a "Demo" link (`/#demo`) added to the Home submenu in the navbar. (`web/src/components/Navbar.tsx`, `web/src/pages/Home.tsx`, `web/src/components/landing/index.ts`)

### Changed

- Simplified the README from a 1256-line end-user guide into a concise developer/repo overview, since the full user guide now lives at dd.jnahian.me/docs. Added a links bar (Documentation, Changelog, Deployment, Contributing) and kept the short feature list, tech stack, dev setup, scripts table, project structure, and versioning sections; removed duplicated user content (full command reference, scenarios, error walkthroughs, env-var catalog, MCP setup). (`README.md`)

### Fixed

- MCP standup submissions (`submit_standup` / `update_standup`) now escape Slack mrkdwn control characters (`&`, `<`, `>`) in `yesterdayTasks`, `todayTasks`, and `blockers` before storing them, via a shared `escapeStandupFields` helper (built on `escapeSlackText`). Previously the LLM-supplied text was stored verbatim, so a submission containing angle brackets — e.g. a PR title like "password with < or > characters" — was parsed by Slack as broken link/mention syntax and corrupted the entire posted standup message. This brings the MCP path in line with the modal path, which already escapes raw text during rich-text extraction (`extractRichTextValue`). `preview_standup` escapes the same way so its `fields`/`preview` match what gets stored (and the already-escaped `existing` value). (`src/mcp/tools.js`)

## [1.16.0] - 2026-06-23

### Added

- Auto-provision a per-org `daily-dose-bot` Slack channel on organization creation (`channelService.ensureOrgChannel`, stored on `Organization.botChannelId`). Falls back to `daily-dose-bot-2`, etc. on name conflicts.
- Auto-invite members to their org's `daily-dose-bot` channel on team join (`/dd-team-join`, team creation, and admin add-member). Best-effort; Slack failures are logged, never blocking.
- `npm run channels:backfill` (supports `--dry-run`) to create channels and invite current members for existing orgs.
- Added `channels:manage` bot scope to the Slack manifest (required for channel creation and member invites). Re-install the app to the workspace after updating the manifest.
- Auto-broadcast the latest user-facing changelog entry to each org's `daily-dose-bot` channel on deploy (`src/services/changelogBroadcastService.js`, fired from `src/app.js` after `app.start`). Per-org `Organization.lastBroadcastVersion` marker prevents re-posting on restarts; a `null` marker is seeded silently so existing orgs aren't mass-blasted on first deploy, and new orgs are stamped with the current version at creation. Set `CHANGELOG_BROADCAST=off` to disable or `=dry` to preview without posting.
- Member status in `/dd-team-list` (compact, nested per team) and `/dd-team-members` (detailed cards): today's standup, on-leave, notifications on/off, role, and active/inactive (team & org). Standup status is suppressed for admins and on non-work-days/holidays. New `deriveMemberStatus` resolver, `teamService.getTeamMembersWithStatus`, and `blockHelper` renderers.

## [1.15.2] - 2026-06-21

### Fixed

- Updating an already-submitted standup (via `/dd-standup-update` or MCP `update_standup`) after the team summary has posted now labels the channel thread reply **"🔄 Standup Updated"** instead of **"🕐 Late Submission"**. The thread reply's visible header is driven by the Block Kit blocks, so `createLateResponseBlocks` and `formatLateResponseMessage` now take an `isUpdate` flag that the `submitStandup` late→thread path threads through; the fallback notification text was also corrected (it was previously overridden by the message spread). (`src/utils/blockHelper.js`, `src/services/standupService.js`, #48)

## [1.15.1] - 2026-06-17

### Changed

- MCP `compose_standup` prompt now tells the agent where to source each field: completed work from finished items (merged PRs, closed/done tickets), today's plan from in-progress/assigned work (open PRs, WIP branches, in-progress/to-do tickets), and blockers — previously it only described gathering completed work. (`src/mcp/tools.js`)
- MCP `compose_standup` prompt now starts by checking my last submission via `get_my_standup_history`, using its planned `todayTasks` as a checklist and asking which items I completed / for status updates before drafting `yesterdayTasks`. (`src/mcp/tools.js`)

## [1.15.0] - 2026-06-17

### Added

- MCP server now advertises a display `title`, `websiteUrl`, and `icons` (32/192/512 PNGs derived from `APP_URL`) on initialize, so MCP clients that support the icons spec show the Daily Dose logo next to the connected server. (`src/mcp/server.js`)
- MCP `preview_standup` tool (read-only): renders a standup draft for a team without saving it, reporting `willOverwrite`/`existing` and `isLate` so an agent can show a faithful preview before submitting. (`src/mcp/tools.js`)
- MCP `compose_standup` prompt: guides an agent to gather work from its own connections (git/Jira/ClickUp/Trello), draft the standup, preview it, and submit only after explicit user confirmation. (`src/mcp/tools.js`)
- `standupService.computeIsLate(team, standupDate)` extracted from `submitStandup` and reused by `preview_standup` (no behavior change). (`src/services/standupService.js`)
- Reworded `submit_standup` tool description to instruct agents to preview and confirm before submitting. (`src/mcp/tools.js`)

## [1.14.0] - 2026-06-17

### Added

- MCP server at `POST /mcp` (Streamable HTTP, `@modelcontextprotocol/sdk` v1.29.0): team members can submit and view standups from any AI agent using a bearer token. (`src/mcp/server.js`, `src/mcp/tools.js`)
- Phase 1 MCP tools: `list_my_teams`, `submit_standup`, `update_standup`, `get_my_standup_history`. (`src/mcp/tools.js`)
- `submitStandup` shared service method extracted from Slack command handler — handles isLate computation, admin notification, and late→thread/parent-post logic. Both Slack and MCP now call the same code path. (`src/services/standupService.js`)
- `mcp_tokens` table and migration (`20260616180944_add_mcp_tokens`) for bearer token storage (SHA-256 hashed, 90-day TTL, revocable). (`prisma/schema.prisma`, `prisma/migrations/`)
- `mcpTokenService`: mint, validate, list, and revoke MCP tokens. (`src/services/mcpTokenService.js`)
- Member-gated Slack OAuth flow at `/api/mcp/auth/*` for MCP identity (any registered user, no admin requirement). (`src/routes/mcpAuth.js`)
- Token management web page at `/mcp-tokens`: sign in, generate, list, and revoke tokens. (`web/src/pages/McpTokens.tsx`)
- Phase 2 MCP read tools (admin/owner-gated via `canManageTeam`): `get_team_standup` (combined on-time + late responses, not-submitted, and on-leave as JSON) and `get_member_standup` (one member's submission). New `src/mcp/memberResolver.js` resolves a member by Slack id, name, or username. (`src/mcp/tools.js`, `src/mcp/memberResolver.js`)
- Phase 3 MCP write tools (admin/owner-gated via `canManageTeam`, sequential Slack calls): `post_team_standup` (guards on zero responses), `post_member_standup`, `send_standup_reminders`, and `send_followup_reminders` — wrapping the same `standupService.postTeamStandup`/`postIndividualResponse` and `schedulerService.sendStandupReminders`/`sendFollowupReminders` the slash commands use. (`src/mcp/tools.js`)
- Phase 4 MCP OAuth 2.1 authorization server (DCR + PKCE + Slack-delegated login): MCP clients connect by URL and obtain/refresh tokens automatically. Mounts the SDK `mcpAuthRouter` (`/authorize`, `/token`, `/register`, `/revoke`, `.well-known` metadata) backed by a custom `OAuthServerProvider`. (`src/mcp/auth/*`)
- `oauth_clients`, `oauth_auth_codes`, `oauth_tokens` tables + migration (`20260617050748_add_oauth_tables`): DCR client records, in-flight PKCE-bound authorization state, and opaque access (`mcat_`) + rotating refresh (`mcrt_`) tokens (SHA-256 hashed). (`prisma/schema.prisma`, `prisma/migrations/`)
- Combined bearer middleware accepting either an OAuth access token or a legacy `ddm_` token. (`src/mcp/auth/index.js`)
- Connection management API + UI: list and revoke connected AI clients (`GET`/`DELETE /api/mcp/connections`). (`src/routes/mcpAuth.js`, `web/src/pages/McpTokens.tsx`)
- Both MCP Slack OAuth callback URLs (`/api/mcp/auth/callback` for the manual flow and `/api/mcp/oauth/slack/callback` for the authorization server) are derived from `APP_URL` — no dedicated env var; both must be registered in the Slack app's OAuth redirect URLs. (`src/utils/slackIdentity.js`)

### Changed

- `handleStandupSubmission` and `handleStandupUpdateSubmission` in `src/commands/standup.js` now delegate to `standupService.submitStandup` (refactor, no behavior change).
- `/api/mcp/auth/callback` now uses a shared `resolveSlackUserFromCode` helper (`src/utils/slackIdentity.js`) shared with the OAuth authorization flow.

## [1.13.0] - 2026-06-16

### Added

- Soft-delete support across core tables: nullable `deleted_at` columns on `organizations`, `teams`, `users`, `organization_members`, `team_members`, `leaves`, `standup_responses`, `standup_posts`, and `holidays`. Migration `20260616140000_add_soft_delete_columns`. (`prisma/schema.prisma`, `prisma/migrations/`)

### Changed

- Docker Compose PostgreSQL port mapping changed from `5433` to `5442`. (`docker-compose.yml`)

## [1.12.0] - 2026-06-16

### Added

- Self-service team creation with org-admin approval: anyone in the workspace can now run `/dd-team-create`, even if they aren't yet an organization member. Non-members are auto-onboarded into the workspace's organization as a `MEMBER` (mirroring `joinTeam`'s behavior) by resolving the org from the slash command's `team_id` (`Organization.slackWorkspaceId`). Teams created by org owners/admins go live immediately; teams created by regular members are created with `status = PENDING` and are not scheduled until approved. Org owners/admins receive a DM with Approve/Reject buttons; approval flips the team to `ACTIVE` and schedules it, rejection deletes the team (freeing the channel). The creator is DM'd the decision. (`src/services/teamService.js` — `createTeam` now takes `slackWorkspaceId` and returns `{ team, status, organization, creatorSlackUserId }`, plus new `getPendingTeamForDecision`/`approveTeam`/`rejectTeam`; `src/services/userService.js` — new `getOrganizationByWorkspaceId`/`getOrganizationAdmins`; `src/services/notificationService.js` — new `notifyOrgAdminsOfPendingTeam`; `src/commands/team.js` — `createTeam` handler + `approveTeam`/`rejectTeam` action handlers; `src/commands/index.js` — `approve_team_*`/`reject_team_*` action routes; `src/utils/blockHelper.js` — `createTeamApprovalRequestBlocks`/`createTeamApprovalResultBlocks`)

### Changed

- New `TeamStatus` enum (`PENDING`/`ACTIVE`/`REJECTED`) and `Team.status` column (default `ACTIVE`, so existing teams stay active). Migration `20260616131600_team_status`. (`prisma/schema.prisma`, `prisma/migrations/`)
- `getActiveTeamsForScheduling` now filters `status = ACTIVE`, so pending teams never trigger reminders or posting until approved. (`src/services/teamService.js`)

### Tests

- `test/services/teamServiceApproval.test.js` covers auto-onboarding, pending vs. active creation, the no-org-for-workspace error, duplicate-channel guard, and approve/reject permission + state transitions.

## [1.11.0] - 2026-06-12

### Added

- Complete landing page redesign ("Refined Dark"): new `web/src/components/landing/` component set — hero with Slack summary mockup, "A day with Daily Dose" walkthrough timeline (`#walkthrough`), features bento (`#features`), curated stats strip (`web/src/data/landingStats.json`), how-it-works steps (`#how-it-works`), FAQ accordion, final CTA band, and dark footer — assembled by `web/src/pages/Home.tsx`. Reusable Slack mock primitives live in `web/src/components/landing/slack/`. The previous landing page is preserved unchanged at `/v1` (`web/src/pages/HomeV1.tsx`, robots noindex). Navbar forces dark styling and hides the theme toggle on `/` only; all other routes keep the light/dark toggle. Landing animations are scroll-triggered Framer Motion reveals respecting `prefers-reduced-motion`.

## [1.10.0] - 2026-06-10

### Added

- Website contact form now actually sends messages (#23): new `POST /api/contact` endpoint forwards submissions to the Slack channel/user configured via `CONTACT_SLACK_CHANNEL` (503 with a friendly error when unset). Inputs are length-capped, rendered as `plain_text` blocks (no mrkdwn injection from an unauthenticated endpoint), and rate-limited to 5 submissions per 10 minutes per IP. The form previously simulated submission with a `setTimeout` and discarded the message; it now reports real success/failure. New `blockHelper.createContactNotificationBlocks`; Vite dev proxy for `/api`. (`src/app.js`, `src/utils/blockHelper.js`, `web/src/components/home/ContactForm.tsx`, `web/vite.config.ts`, `.env.example`, `README.md`, `DEPLOYMENT.md`)
- Team timezones are validated as IANA identifiers on create/update (#25): new `timeHelper.validateTimezone` (via `Intl.DateTimeFormat`) throws a user-facing error for typos like `America/NewYork`, which previously stored fine and silently broke the team's cron scheduling. (`src/utils/timeHelper.js`, `src/services/teamService.js`, `test/utils/timeHelper.test.js`)

### Changed

- Scheduler safety-net refresh runs hourly instead of daily at UTC midnight (#22). Team create/update already calls `refreshTeamSchedule()` directly (the issue's staleness concern was largely moot); the periodic job only recovers from drift, and hourly keeps that recovery from lagging up to a day for non-UTC teams. (`src/services/schedulerService.js`)
- `seedOrg.js` now prints the target database host and seed data, then requires interactive `yes` confirmation (or `--confirm`) before upserting — it previously wrote hardcoded org/user/team data with no prompt (#24). (`scripts/seedOrg.js`)
- `logCommand` truncates slash-command text to 100 chars at the `info` level (full text moved to `debug`) so pasted sensitive content isn't retained in default logs (#30). (`src/utils/logger.js`)

### Fixed

- Removed unreachable dead code in `postTeamStandup` (#21): the "all members disabled reminders" skip checked `eligibleMembers.every((m) => m.hideFromNotResponded)`, which is equivalent to the `visibleMembers.length === 0` condition already returned on a few lines earlier — and its comment referenced the wrong flag (reminders vs. hide-from-not-responded). The surviving check's comment now describes the actual semantics. (`src/services/standupService.js`)
- `validateDateFormat` uses strict dayjs parsing instead of the native `Date` constructor (#32): `2025-02-30` is now rejected instead of rolling over to March 2, and parsing semantics match the rest of the codebase. Documented `toIsoDate()`'s UTC contract. (`src/utils/teamHelper.js`, `src/utils/dateHelper.js`, `test/utils/teamHelper.test.js`)
- Open Graph/Twitter URL meta tags are now absolute `https://dd.jnahian.me/...` URLs on all pages; Home's were empty and Scripts' pointed at the nonexistent `/scripts-docs` route (#26). Fixed `ContactPage` using the undefined `bg-bg-secondary` Tailwind class (theme defines `bg-bg-surface`) (#31). (`web/src/pages/*.tsx`)
- Block Kit convention cleanup (#27): admin submission notification blocks and the reminder-DM deadline context block moved from inline literals in `notificationService.js`/`schedulerService.js` into `blockHelper.js` (`createContextBlock`, `createAdminSubmissionNotificationBlocks`).
- All `console.log`/`console.error` calls in `standupService.js`, `notificationService.js`, and `permissionHelper.js` now go through the project logger (LOG_LEVEL filtering + Sentry forwarding); permission-check errors include user/org/team context instead of being silently swallowed as denials (#28, #29). (`src/services/standupService.js`, `src/services/notificationService.js`, `src/utils/permissionHelper.js`)
- Standup reminder and follow-up DMs ignored the `TeamMember.receiveNotifications` opt-out (`/dd-standup-reminder notify=off`): `schedulerService.sendStandupReminders` / `sendFollowupReminders` filtered only by `role !== "ADMIN"`, so opted-out members were still DM'd every day. Both filters now also require `receiveNotifications`. Added `test/services/schedulerService.test.js`. (#18) (`src/services/schedulerService.js`)
- User-typed `&`, `<`, `>` in standup fields was interpolated raw into mrkdwn — pasted snippets like `<script>` or `a < b && b > c` parsed as broken link/mention syntax and could corrupt the posted message. `messageHelper.formatElement` now escapes them in raw text elements (structured link/user/channel elements are untouched). To keep edit/resubmit cycles stable (no `&amp;amp;` growth), modal prefill goes through `convertTextToRichText`, which now unescapes entities first; the second modal builder's raw-text prefill was switched to `convertTextToRichText` accordingly. New `escapeSlackText` / `unescapeSlackText` exports. (#19) (`src/utils/messageHelper.js`, `src/utils/blockHelper.js`)
- Blocker text in standup posts was wrapped in `_…_` italics with no length cap: user underscores/multi-line content broke the formatting pairing, and an over-limit blocker (e.g. a pasted error log) made Slack reject the whole post with `invalid_blocks`. New `blockHelper.createBlockerSectionBlock` / `createBlockerContextBlock` truncate via `truncateForSlack` and drop the italics wrapper; the three inline blocker block call sites in `standupService.js` and `commands/standup.js` now use them. (#19) (`src/utils/blockHelper.js`, `src/services/standupService.js`, `src/commands/standup.js`)
- The Basic-Auth gate on `/scripts` only protected direct page loads — the full scripts documentation was bundled into the public SPA (`web/src/data/scripts.json` imported by `Scripts.tsx`), so client-side navigation rendered it without authentication. The content is no longer bundled: Express now serves it at `GET /scripts/data.json` (under the auth-gated `/scripts` path) and the page fetches it, showing a sign-in screen on 401 that triggers a full-page load (and the browser's auth prompt). Added a Vite dev proxy for the endpoint and fixed the page's `og:url`/`twitter:url` meta (`/scripts-docs` → `/scripts`). (#20) (`src/app.js`, `web/src/pages/Scripts.tsx`, `web/vite.config.ts`)

## [1.9.1] - 2026-06-09

### Fixed

- The v1.9.0 individual-standup `@mention` feature never matched the mention: `/dd-standup-post` and `/dd-standup-preview` were registered with the `stripFormatting()` middleware, whose `removeFormatting()` rewrites `<@U123|alice>` to `alice` (its `<…|…>` link rule) before the handler runs, so `parseCommandArguments` saw plain text and fell through to the team path. Removed `stripFormatting()` from both commands so the raw `<@U…|name>` wrapper survives — matching the existing suspension/promote commands, which already skip it for the same reason. (`src/commands/index.js`)
- Slack manifest: updated `/dd-standup-post` and `/dd-standup-preview` `usage_hint` (`[YYYY-MM-DD] [team-name] [@user]`) and `description` to advertise the optional member `@mention`. (`slack-app-manifest.json`)

## [1.9.0] - 2026-06-08

### Added

- `/dd-standup-preview` and `/dd-standup-post` now accept an optional `@mention` to preview or post a single team member's standup. Preview is ephemeral; post appends the member's response as a threaded reply under the day's team standup post (`reply_broadcast: true`), auto-posting the team summary first if no thread exists yet. New `standupService.getUserResponse`, `formatIndividualResponseMessage`, and `postIndividualResponse`; `teamHelper.parseCommandArguments` now returns `mentionedUserId`; reuses `blockHelper.createUserResponseBlocks` (no admin label). Always appends — no dedup. (`src/commands/standup.js`, `src/services/standupService.js`, `src/utils/teamHelper.js`)

### Changed

- `permissionHelper.canManageTeam` now grants management to organization **admins** (`OrgRole.ADMIN`), not just owners and team admins — applies to all admin commands. New `isOrganizationAdmin` helper. (`src/utils/permissionHelper.js`)

## [1.8.7] - 2026-06-08

### Fixed

- Posting a **late** standup submission failed with Slack `invalid_blocks` (`must be less than 2001 characters [json-pointer:/blocks/2/fields/0/text]`) when the user's tasks contained long pasted content (e.g. URLs). The 1.8.5 fix routed the regular post path through the limit-aware `blockHelper.createTaskFieldBlocks`, but `createLateResponseBlocks` still hand-built the section `fields[]` with no length check, so a late entry over the 2000-char field cap was rejected. `createLateResponseBlocks` now reuses `createTaskFieldBlocks` (compact two-column fields when each entry fits 2000 chars, otherwise full-width sections truncated on a line boundary). Added `test/utils/blockHelper.test.js` covering both the regular and late paths against Slack's field/text limits. (`src/utils/blockHelper.js`, `test/utils/blockHelper.test.js`)

## [1.8.6] - 2026-06-04

### Fixed

- Opening the standup modal failed with Slack `invalid_arguments` (`invalid additional property: style [json-pointer:/view/blocks/2/element/initial_value/elements/0/elements/1]`) whenever the user's previous standup contained an indented (nested) bullet or numbered list. `extractRichTextValue` stores nested list items as space-indented lines, and `convertTextToRichText` rebuilt them via `parseListStructure`, which modeled nesting by placing a child `rich_text_list` inside the parent list's `elements` array — a shape Slack's rich_text schema rejects (a list's `elements` may contain only `rich_text_section`). Replaced `parseListStructure` with `parseListBlocks`, which expresses nesting the way Slack requires: flat sibling `rich_text_list` blocks distinguished by an integer `indent` level, grouping consecutive same-`(indent, style)` items into one block so ordered numbering stays contiguous. Added `test/utils/messageHelper.test.js` covering the crash repro, the Slack schema invariant, indent-based nesting, and round-trip stability. (`src/utils/messageHelper.js`, `test/utils/messageHelper.test.js`)

## [1.8.5] - 2026-06-03

### Changed

- Logging under PM2 now shows a single timestamp: the app logger no longer adds its own ISO timestamp (PM2 already prepends one to every line via `ecosystem.config.js` `time: true`), and slash-command logs show the command at the top level (`COMMAND /dd-standup-post {…}`) via `logger.logCommand` instead of the raw `console.log("Command:", command)` object dump. PM2 `log_date_format` bumped to millisecond precision. Removed the now-unused `dayjs`/`formatTimestamp` from `logger.js`. (`src/utils/logger.js`, `src/middleware/command.js`, `ecosystem.config.js`, `test/utils/logger.test.js`)

### Fixed

- Standup posting and manual reminders crashed with `TypeError: Cannot read properties of undefined (reading 'chat')`. `/dd-standup-post` passed the raw Slack WebClient to `standupService.postTeamStandup`, which expects an app-shaped object (`slackApp.client.chat`); `/dd-standup-remind` and `/dd-standup-followup` re-ran `schedulerService.initialize(client)`, overwriting the singleton's `this.app` (set with the real Bolt app at startup) with the WebClient and re-registering duplicate cron jobs — breaking automated reminders until the next restart. `postStandup` now passes `{ client }` (matching the `postStandupOnDemand` call sites); the erroneous re-init calls are removed. (`src/commands/standup.js`)
- `/dd-standup-preview` (and posting) failed with Slack `500 invalid_blocks` for long standups, on two independent counts. Rich-text links were rendered as `<url |text>` — a space before the pipe with no trim on the URL — so a link whose URL had trailing whitespace became invalid; now renders `<url|text>` (trimmed). And each user's yesterday/today went into a section `fields[]` entry, which Slack caps at 2000 chars; long pasted task URLs overflowed it. New shared `blockHelper.createTaskFieldBlocks` keeps the two-column fields layout when each entry fits 2000, otherwise renders full-width section blocks (3000 cap, truncated on a line boundary so links aren't cut mid-URL), replacing the duplicated field-building in `standupService` and `blockHelper`. (`src/utils/messageHelper.js`, `src/utils/blockHelper.js`, `src/services/standupService.js`)

## [1.8.4] - 2026-06-03

### Fixed

- `isOrganizationOwner()` in `src/utils/permissionHelper.js` selected `createdBy` off `prisma.organization.findUnique()`, but the `Organization` model has no `createdBy` field — ownership is modelled via `OrganizationMember.role = OWNER`. The query threw `PrismaClientValidationError`, the `catch` returned `false`, so **no user was ever recognized as an org owner**: `canManageTeam()` always fell through to the team-admin check, silently blocking owners from every owner-gated command (standup post/remind/preview/followup, leave admin paths, team update). Now checks `prisma.organizationMember.findUnique({ where: { organizationId_userId }, select: { role, isActive } })` for an active `OWNER` membership.
- `teamService.updateTeam()` (`/dd-team-update`) gated on the caller's `TeamMember.role === "ADMIN"` directly, so an organization owner who was not a team admin of that specific team got "You need admin permissions to update this team". Now gates via `permissionHelper.canManageTeam()` (org owner **or** team admin), consistent with the standup admin commands.
- Ran a schema-wide audit validating every Prisma query's field references against `schema.prisma`; these two were the only remaining stale-field references (companions to the 1.8.2 `getUserBySlackId` and 1.8.3 `resolveTeamFromContext` fixes).

## [1.8.3] - 2026-06-03

### Fixed

- `resolveTeamFromContext()` in `src/utils/teamHelper.js` selected `organizationId` off `prisma.user.findUnique()` to scope a team-name lookup to the requester's org, but the `User` model has no `organizationId` scalar (orgs are reached through the `OrganizationMember` junction). Prisma threw `PrismaClientValidationError`, the `catch` returned a generic "An error occurred while finding the team" message, and `/dd-standup-post`/`-remind`/`-preview`/`-followup` failed whenever a team name was passed. Now resolves the org via `prisma.organizationMember.findFirst({ where: { userId, isActive: true } })`, matching the `getUserOrganization` / `listTeamsForUser` convention. Companion to the 1.8.2 `getUserBySlackId` fix; an app-wide audit confirmed these were the only two stale singular-`User`-organization assumptions.

## [1.8.2] - 2026-06-03

### Changed

- CI workflows bumped to current action and runtime versions: `actions/checkout` and `actions/setup-node` to v5, and the setup-node `node-version` to 24 (`.github/workflows/`).

### Fixed

- `getUserBySlackId()` in `src/utils/permissionHelper.js` queried `prisma.user.findUnique()` with `include: { organization: true }`, but the `User` model has no singular `organization` relation (orgs are reached through the `organizations` / `OrganizationMember[]` junction). Prisma threw `PrismaClientValidationError`, which the helper's `catch` swallowed into `null`, causing `/dd-standup-post`, `/dd-standup-remind`, `/dd-standup-preview`, and `/dd-standup-followup` to report "User not found" for every user. Removed the broken (and unused — all callers read only `user.id`) `include`.

## [1.8.1] - 2026-05-27

### Added

- Slack **Home tab** for the bot — surfaces a welcome message, quick-link buttons (intro video, website, docs, changelog), a getting-started checklist, and a handy commands cheat sheet. Implemented as `createHomeTabView()` in `src/utils/blockHelper.js` and published on `app_home_opened` in `src/events/index.js`. Manifest updated: `features.app_home.home_tab_enabled = true` and `app_home_opened` added to bot events.

## [1.8.0] - 2026-05-27

### Added

- Remotion video workspace (`video/`) — programmatic get-started video built with React and Remotion. Includes six scenes (Hook, Reminder, Modal, Commands, Summary, CTA), per-scene OpenAI TTS voiceover clips, Suno background music, and two output compositions: `MainVideo` (1920×1080) and `Reel` (1080×1920 social media variant). Brand tokens mirror the web theme (`video/src/data/brand.ts`). Scripts: `npm run video:studio`, `video:render`, `video:render:reel`, `video:vo`.
- Per-command subtitles in the Commands scene — each of the six command slides now shows a caption via the global `CAPTION_SCHEDULE` in `video/src/data/script.ts`.

### Changed

- Homepage hero (`web/src/components/home/Hero.tsx`) now embeds the YouTube video (`youtu.be/bQrJqBpSlBU`) via the IFrame Player API. Autoplays muted and looped; YouTube title/control overlays are clipped by extending the iframe 60px beyond the container. A custom fullscreen button unmutes audio on enter and remutes on exit.
- README now includes a YouTube thumbnail link to the demo video below the project description.
- Slack app manifest `description` and `long_description` updated to reflect current feature set and link to `dd.jnahian.me`.

### Removed

- `web/public/daily-dose-intro.mp4` — local video file replaced by the YouTube embed.

## [1.7.1] - 2026-05-20

### Removed

- Client-side `BasicAuth` React gate on the `/scripts` page (`web/src/components/auth/`, `web/.env.example`, `VITE_ADMIN_USERNAME` / `VITE_ADMIN_PASSWORD`). It was a redundant second login layered on top of the server-side BasicAuth added in 1.7.0, and — as a build-time-baked credential check shipped in the client bundle — provided no real security. `/scripts` remains protected at the Express layer via `SCRIPTS_AUTH_USERNAME` / `SCRIPTS_AUTH_PASSWORD`.

## [1.7.0] - 2026-05-20

### Added

- Server-side BasicAuth gate on `/scripts` route (`src/middleware/basicAuth.js`, `src/app.js`). Replaces the React-only client-side gate that was bypassable by direct URL access. Application refuses to start if `SCRIPTS_AUTH_USERNAME` or `SCRIPTS_AUTH_PASSWORD` is unset.
- `UserFacingError` class and `sanitizeError(err, fallback?)` helper in `src/utils/errorHelper.js`. Command handlers now emit a generic `Something went wrong (ref: ...)` message for unknown errors; service-provided messages are only rendered verbatim when the service throws `UserFacingError`.
- `parseTimeString(input)` validator and `TimeFormatError` in `src/utils/timeHelper.js`. Rejects malformed `HH:MM` input at command boundaries before scheduler registration.
- Jest test harness at the repo root (`jest.config.js`, `npm test`, `npm run test:watch`, `npm run test:coverage`). 32 tests across `timeHelper`, `errorHelper`, and `basicAuth` middleware.
- Composite database index `@@index([teamId, standupDate])` on `StandupResponse` (migration `20260520044120_standup_response_team_date_index`). The existing `@@unique([teamId, userId, standupDate])` constraint cannot serve team + date-range queries without a `userId`, the shape used by `getTeamResponses`, `getLateResponses`, and the response counting in `postTeamStandup`.
- `isWorkingDayPure({ date, workDays, holidayDateSet })`, `getHolidayDateSet()`, and `getOrgDefaultWorkDays()` in `src/utils/dateHelper.js` — a pure work-day check plus batch holiday lookup for hot-path callers. `test/utils/dateHelper.test.js` adds 7 tests.
- Sentry error reporting (`@sentry/node`). New `src/config/sentry.js` initializes Sentry once at process start when `SENTRY_DSN` is set and is a silent no-op otherwise. Wired into `src/app.js`. `SENTRY_DSN` was documented for months but never installed or initialized.
- Level-aware logging in `src/utils/logger.js`: `logger.debug/info/warn/error` honor the `LOG_LEVEL` env var (`debug` < `info` < `warn` < `error`, default `info`). `logger.error` forwards `Error` instances to Sentry when initialized. The existing typed loggers are preserved and now participate in level filtering.
- `runScheduledJob(name, fn)` wrapper in `schedulerService` — every cron callback (standup, followup, posting, midnight schedule-refresh) logs start/end with duration and routes failures through `logger.error` → Sentry.
- Root ESLint flat config (`eslint.config.js`) covering backend `.js` files (`web/` and `public/` have their own tooling and are ignored), plus `npm run lint` / `lint:fix` scripts. ESLint 9 was an unused devDependency.
- Root `.env.example` — a template mirroring every env var the app reads, so onboarding no longer requires cross-referencing `DEPLOYMENT.md`.
- husky + lint-staged pre-commit hook — staged backend files are auto-linted (`eslint --fix`) and formatted (`prettier --write`) on commit.
- CI lint + test gate: `deploy.yml` gains a `lint-and-test` job and `deploy-version.yml`'s `validate` job gains lint + test steps. A failing `npm run lint` or `npm test` now blocks deploy in both workflows.

### Changed

- `/dd-team-create` and `/dd-team-update` now validate time inputs and reject invalid formats (e.g. `99:99`) before scheduler registration.
- `schedulerService.scheduleTeam` defensively re-parses stored team times and skips registration with a logged warning for teams with invalid stored data.
- Command-handler catch blocks in `src/commands/team.js`, `src/commands/standup.js`, `src/commands/leave.js` route errors through `sanitizeError` rather than rendering raw `error.message`.
- `userService.promoteOrganizationMember` and `userService.setOrganizationMemberActive` convert all user-facing throws to `UserFacingError` so messages such as "You cannot promote yourself" and "Target user not found" are preserved through `sanitizeError` instead of being redacted.
- `teamService.promoteTeamMember` converts all user-facing throws to `UserFacingError` for the same reason; adds `UserFacingError` import to `teamService.js`.
- `parseTimeString` catch blocks in `/dd-team-create` and `/dd-team-update` route through `sanitizeError` for pattern consistency (behavior unchanged since `TimeFormatError.userFacing === true`).
- `standupService.getActiveMembers` batches its holiday and work-day lookups instead of calling the per-member async `isWorkingDay`, which re-fetched the same organization settings and per-user `workDays` every iteration. Query count is now O(1) in team size (~3 queries) instead of 2N+1 (~21 for a 10-person team, ~101 for 50). `isWorkingDay` is retained as a thin async wrapper for low-volume one-off callers and short-circuits on non-work days before its holiday query.
- `schedulerService` cron callbacks no longer use inline `try/catch` + `console.error` (which left failures invisible in production); `console.*` calls in that file migrated to `logger.*`.
- Prettier is now unified on the root `.prettierrc.json` (double quotes, `printWidth` 80). The duplicate `web/.prettierrc` (single quotes) is deleted and `web/` reformatted to match, so running Prettier from any directory produces consistent output.

### Fixed

- `postTeamStandup` is now idempotent: a duplicate posting-cron firing for the same `(teamId, standupDate)` used to post a second Slack message and overwrite the first message's `slackMessageTs`, orphaning late-reply threads. It now checks for an existing `StandupPost` with a non-null `slackMessageTs` and returns early. Operator-facing call sites (`/dd-standup-post`, `sendManualStandup`) report "already posted" instead of a blank timestamp.
- `handleStandupUpdateSubmission` destructured `isUpdate` inside its `try` block but referenced it in the `catch` handler; block scope meant the catch threw a `ReferenceError` instead of reporting the real error. `isUpdate` is now declared before the `try`. (Caught by the newly-added ESLint config.)

### Security

- `/scripts` is no longer reachable without valid `SCRIPTS_AUTH_USERNAME` / `SCRIPTS_AUTH_PASSWORD` credentials.
- Removed hardcoded `admin`/`daily-dose-admin` default credentials from `basicAuth` middleware.

## [1.6.2] - 2026-05-19

### Added

- `/dd-org-promote @user [TeamName]` — promotes a user to admin role (org owner/admin only)
  - With no `TeamName`: promotes the target's `OrganizationMember.role` from `MEMBER` to `ADMIN` in the actor's organization
  - With a `TeamName`: promotes the target's `TeamMember.role` from `MEMBER` to `ADMIN` in that team
  - Permission gate: actor must have an active `OrganizationMember` with role `OWNER` or `ADMIN`; team-scope path checks the team's org, not the channel
  - Guards: target must be an active member of the relevant scope (org or team); rejects self-promotion, already-admin targets, and org owners (already at the highest role)
  - Service layer: added `userService.promoteOrganizationMember()` and `teamService.promoteTeamMember()`
  - Accepts the same three target formats as the suspend commands (mention, raw Slack user ID, bare `@username`/`username`) via the existing `resolveTargetSlackUserId` helper
  - Command registered without `stripFormatting` so `<@U…|name>` mention tokens survive for `parseUserMention`
  - Team-scope lookup is scoped to the actor's organization to prevent cross-tenant collisions when a team of the same name exists in another org
  - Slash command added to `slack-app-manifest.json`

### Changed

- `teamService.findTeamByName(teamName, organizationId = null)` now accepts an optional `organizationId` filter; existing call sites that omit it retain the previous global behavior

## [1.6.1] - 2026-05-17

### Changed

- `/dd-team-list` is now scoped by role. Members and team admins see only the teams they are an active member of; org owners, org admins, and active super admins continue to see every team in the organization.
  - Added `teamService.listTeamsForUser(slackUserId)` returning `{ teams, scope, organization }` — single `findUnique` on `User` with `super_admins` and active `organizations` includes, then a filtered `team.findMany` (privileged: all org teams; unprivileged: filtered via `members: { some: { userId, isActive: true } }`)
  - "Privileged" = `OrganizationMember.role` in `OWNER`/`ADMIN`, or an active row in `super_admins` (no `revoked_at`)
  - `/dd-team-list` heading now reads `Teams in <Org Name>:` for privileged users and `Your teams:` for regular members; empty-state message differs accordingly
  - Existing `teamService.listTeams` left untouched; its callers in `src/commands/standup.js` use it for separate semantics
- Replaced the npm-script release flow with a Claude Code `/release` skill (`.claude/commands/release.md`). Removed `version:patch`, `version:minor`, `version:major`, `version:check`, `preversion`, `postversion`, and `release` scripts from `package.json` and deleted `scripts/checkVersion.js`. Removed the now-redundant `create-release` job from `.github/workflows/deploy-version.yml` — the skill creates the GitHub release before pushing the tag, so the in-workflow create would fail with "release exists"

### Fixed

- `/dd-team-suspend`, `/dd-team-unsuspend`, `/dd-org-suspend`, and `/dd-org-unsuspend` now accept additional input formats so admins can target Slack users who have already been deactivated and can no longer be @-mentioned in chat:
  - Raw Slack user ID (e.g., `U0123ABCD` / `W0123ABCD`) — globally unique, accepted without an org lookup
  - Bare `@username` or `username` — resolved via the user's stored Slack `username` field, scoped to the admin's organization (since `User.username` is `String?` and not `@unique` in `schema.prisma`)
  - The standard `<@U…|name>` mention token remains the primary path for active users
- Added `userService.findUserByUsernameInOrg(username, organizationId)` and a `resolveTargetSlackUserId(token, organizationId)` helper in `src/commands/team.js` covering all three formats in priority order
- `handleTeamSuspension` now resolves the team first so `team.organizationId` is available for the username lookup; `handleOrgSuspension` pre-fetches the admin's org via `userService.getUserOrganization`
- Error message in `parseUserMention`'s "invalid mention" branch updated to list all three supported input formats

## [1.6.0] - 2026-05-17

### Added

- Member suspension feature
  - `/dd-team-suspend @user [TeamName]` — team admin (or org owner/admin) can suspend a member from a single team; falls back to channel's team when no name given
  - `/dd-team-unsuspend @user [TeamName]` — reactivate a suspended team member
  - `/dd-org-suspend @user` — org owner/admin suspends a member across the entire organization (cascades to currently-active `TeamMember` rows in that org)
  - `/dd-org-unsuspend @user` — reactivates the user's `OrganizationMember` only; does **not** resurrect team memberships (admin must use `/dd-team-unsuspend` per team) to avoid silently re-adding users who had left or been team-suspended independently
  - Suspension is implemented by toggling `TeamMember.isActive` / `OrganizationMember.isActive` — no new schema or migration required
  - Service layer: `teamService.setTeamMemberActive()` and `userService.setOrganizationMemberActive()` enforce permission checks and prevent self-suspension, suspending the only active team admin (per-team and org-wide), non-owners changing an owner's status, and team-reactivating a user who is currently org-suspended
  - Cascade and org-membership update wrapped in a Prisma transaction
- Auto-suspension when a Slack workspace user is deactivated
  - New `user_change` bot event subscription (`slack-app-manifest.json`)
  - `src/events/index.js` handles the event; when `event.user.deleted === true` calls `userService.suspendUserSystemWide(slackUserId)` which deactivates every active `OrganizationMember` and `TeamMember` row for that user across all orgs
  - System-triggered path bypasses admin-permission and sole-active-admin guards — the deactivated Slack user can no longer act, so suspension must apply regardless
  - Idempotent (only touches `isActive: true` rows); no-op when the Slack user isn't in our DB
  - Commands registered in `src/commands/index.js`; slash commands added to `slack-app-manifest.json`

## [1.5.1] - 2026-04-30

### Fixed

- Fixed `/dd-standup` returning a 500 error when run without a team name in a DM with the bot or in a non-team channel
  - Previously the no-team fallback rendered `createTeamSelectionBlocks`, which builds a Slack `actions` block with one button per team and exceeds Slack's 5-element-per-actions-block limit when the user belongs to 6+ teams
  - Replaced the team-selection fallback in `submitManual` (`src/commands/standup.js`) with a `createCommandErrorBlocks` usage hint listing the user's available teams
- Removed unused `createTeamSelectionBlocks` import from `src/commands/standup.js`

### Changed

- Normalized all slash-command error responses across `standup.js`, `team.js`, `leave.js`, `holiday.js`, and `preferences.js` to use `createCommandErrorBlocks` instead of plain `text:` responses
  - Replaces inline `❌ ...` strings with structured blocks (primary message + bulleted suggestions)
  - Affects usage hints, "team not found" / "no team in channel" branches, validation errors, and generic catch-block fallbacks
  - Interactive transports left untouched: `ack({text})` for action handlers, modal block content inside `client.views.update`, and `client.chat.postMessage` direct DMs

### Documentation

- Added `/dd-standup-history` entry to `web/src/data/docs.json` Standup Commands section so it surfaces on the `/docs` page (matching its existing presence in `README.md` and `slack-app-manifest.json`)
- Added v1.5.0 user-facing entry to `web/src/data/changelog.json` and demoted v1.4.6 from `isLatest`
- Trimmed `CLAUDE.md` from 556 to ~300 lines: removed the generic "Software Development Best Practices" section (KISS/DRY/YAGNI, naming, error-handling, git, React advice) and replaced with a focused "Project-Specific Conventions" section
  - Added "Deployment & Infrastructure" pointers (`DEPLOYMENT.md`, `docker-compose.yml`, `ecosystem.config.js`, `slack-app-manifest.json`)
  - Documented the recurring Cloudflare DNS-only requirement for Slack endpoints under Slack Integration
  - Listed `/dd-standup-history` in the Manual Standup Trigger Commands section
  - Noted empty `admin/` and `test/` placeholder directories
- Removed `GEMINI.md` (was a symlink to `CLAUDE.md`); project standardizes on `CLAUDE.md`

## [1.5.0] - 2026-04-30

### Added

- New `/dd-standup-history [start-date] [end-date]` slash command for members to view their own submitted standups across all their teams
  - No arguments: returns submissions from the user's last submitted day
  - Single date (`YYYY-MM-DD`): returns that day's submissions
  - Two dates: inclusive date range (order-independent)
  - Response is ephemeral; entries grouped by date with team name, yesterday/today/blockers, and late marker
- `standupService.getUserStandupHistory(slackUserId, startDate, endDate)` — fetches the user's responses across teams within a date range, ordered by date desc
- `standupService.getUserLastSubmissionDate(slackUserId)` — returns the most recent `standupDate` the user has submitted
- Registered `/dd-standup-history` in `src/commands/index.js` and `slack-app-manifest.json`

## [1.4.6] - 2026-03-30

### Changed

- Replaced "Add to Slack" buttons in Navbar and Hero with GitHub repository links
- Added repository field to package.json

## [1.4.5] - 2026-03-30

### Fixed

- Fixed all slash commands failing with "app did not respond" error in production
  - `ackWithProcessing` now properly awaits `ack()` as required by Bolt v4
  - Without `await`, the HTTP acknowledgment to Slack was not guaranteed to send within the 3-second window
  - Affected all `/dd-*` commands across team, leave, standup, holiday, and preferences modules
- Added missing `text` fallback argument to `chat.postMessage` calls in standup and followup reminders
  - Required by Slack for push notifications and screen reader accessibility

## [1.4.4] - 2026-03-18

### Added

- Web application favicon and PWA manifest assets
  - Android Chrome icons (192x192 and 512x512 PNG)
  - Apple touch icon for iOS home screen support
  - Favicon in multiple formats (16x16, 32x32, and ICO)
  - Site.webmanifest for Progressive Web App configuration
  - Enables proper branding across browsers and devices
- Git Town configuration file for branch and hosting setup
- Admin configuration files for database and environment setup
  - Docker Compose configuration for local development
  - Environment variable examples for admin setup

### Changed

- Database schema migration (20260318061742)

## [1.4.3] - 2026-02-05

### Added

- Bulk operations support for standup automation scripts
  - `triggerStandup.js` now supports `--all` flag for reminder and followup commands
  - `sendManualStandup.js` now supports `--all` flag for post and remind commands
  - Interactive confirmation prompts before bulk operations
  - Table preview showing all teams to be processed
  - Only processes teams with active members
  - Summary statistics with success/skipped/failed counts
  - Sequential processing to avoid rate limits
  - Comprehensive error handling for individual team failures

### Changed

- Enhanced standup automation scripts with bulk operation capabilities
  - `npm run standup:trigger -- reminder --all` - Send reminders to all active teams
  - `npm run standup:trigger -- followup --all` - Send followups to all active teams
  - `npm run standup:post -- post --all` - Post standups for all active teams
  - `npm run standup:post -- post --all --date YYYY-MM-DD` - Bulk post for specific date
  - `npm run standup:post -- post --all --dry-run` - Preview bulk posts
  - `npm run standup:post -- remind --all` - Send reminders to all active teams

## [1.4.2] - 2026-02-05

### Fixed

- Fixed holiday system database schema mismatch causing runtime errors
  - Updated Holiday model to use `organization_id` instead of `country` field
  - Changed unique constraint from `date_country` to `organization_id_date`
  - Updated `dateHelper.js` to query holidays by organization
  - Updated `holiday.js` commands (set, update, delete, list) to use organization-scoped holidays
  - Regenerated Prisma client to sync with database schema
  - Resolved "The column `holidays.country` does not exist" error in scheduler service

### Changed

- Holiday system is now fully organization-scoped instead of country-based
  - Each organization manages its own holidays independently
  - Holiday queries now require organization context
  - Added `description` and `updated_at` fields to Holiday model

## [1.4.1] - 2025-02-03

### Changed

- Updated project dependencies to latest versions
- Enhanced CLAUDE.md with comprehensive project documentation
  - Added utility scripts section with admin, team, and debug commands
  - Documented Web Frontend (React SPA) development workflow and build commands
  - Expanded Architecture Overview with detailed service descriptions
  - Enhanced Database Schema section with multi-tenant design patterns
  - Documented Slack Integration including Block Kit UI and markdown guidelines
  - Added Web Frontend Architecture section covering React, routing, styling, and theme system
  - Expanded Environment Configuration with categorized variable descriptions
  - Added Development Notes section with frontend workflow and conventions
- Improved command documentation with better clarity and examples
  - Refined `/dd-standup-reminder` command syntax and parameter requirements
  - Updated standup submission examples with correct field names
  - Added "Smart Prefilling" note explaining automatic pre-population
  - Enhanced "Channel-Based Commands" note with context-aware operation details
  - Clarified `/dd-team-update` notifications parameter with examples
  - Expanded leave management documentation with admin-only commands
  - Enhanced holiday management section with organization-wide clarification
- Clarified notification system behavior in documentation
  - Added comprehensive Notification System section explaining `receiveNotifications` behavior
  - Documented that `notify=off` disables ALL notifications (reminders + admin submission alerts)
  - Clarified `notify` parameter controls both standup reminders and admin submission notifications
  - Added use cases for team admins wanting to reduce notification noise
  - Updated web documentation (docs.json) with corrected command examples

### Removed

- Removed non-existent "view preferences" command examples from documentation

### Fixed

- Corrected preferences command implementation to match documented behavior

## [1.4.0] - 2025-11-26

### Added

- React-based web application with modern UI
  - Home page with hero section, features, and how it works
  - Comprehensive documentation with search functionality
  - Changelog page with version history
  - Contact form with functional form submission
  - Theme toggle for dark/light mode support
  - Lazy loading for pages with loading fallbacks
  - Global page transitions and scroll-to-top functionality
- GitHub issue and pull request templates for better issue tracking
- Organization administrator management script (`addOrgAdmin.js`)
- Documentation search functionality to filter navigation and content
- Lucide icons integration for UI components
- Enhanced responsiveness across all pages with sticky sidebar

### Changed

- Removed legacy static HTML routes and `basicAuth` middleware
- Replaced multiple static routes with single-page application (SPA)
- Refactored documentation sidebar navigation to use external `docs.json`
- Updated Node.js version requirement to 20.19+ or 22.12+
- Improved Slack manifest update script with better error handling
- Enhanced Tailwind CSS configuration and styling
- Restructured UI components for theme-aware styling

### Removed

- Web frontend application static files (migrated to React)
- Legacy HTML routes and basic auth middleware
- Unnecessary console log statements

## [1.3.0] - 2025-11-20

### Added

- Manual standup trigger commands for admins and organization owners
  - `/dd-standup-remind [team-name]` - Send standup reminders to team members
  - `/dd-standup-post [YYYY-MM-DD] [team-name]` - Post standup summary for specific date
  - `/dd-standup-preview [YYYY-MM-DD] [team-name]` - Preview standup summary (ephemeral)
  - `/dd-standup-followup [team-name]` - Send followup reminders to non-responders
- Permission system with role-based access control
  - `permissionHelper.js` utility for checking Organization Owner and Team Admin roles
  - `isOrganizationOwner()`, `isTeamAdmin()`, and `canManageTeam()` functions
- Context-aware team resolution in `teamHelper.js`
  - Admins can run commands from team channel without specifying team name
  - Owners must specify team name when running from any location
  - `resolveTeamFromContext()` function for automatic team detection
  - `parseCommandArguments()` for flexible date and team name parsing
- Block helper functions for formatted command responses
  - `createCommandSuccessBlocks()` - Success messages with details
  - `createCommandErrorBlocks()` - Error messages with suggestions
  - `createPermissionDeniedBlocks()` - Permission error messages
  - `createStandupPreviewHeaderBlocks()` - Preview header formatting
  - `createNoDataBlocks()` - No data available messages
- Comprehensive audit logging for all admin actions
- User stories and implementation plan documentation

## [1.2.0] - 2025-01-09

### Changed

- Late standup submissions now create full standup posts when no parent message exists
  - First late submission for the day creates a complete standup post with all sections
  - Subsequent late submissions are added as threaded replies to the parent
  - Applies to both `/dd-standup` submissions and `/dd-standup-update` updates
  - New `postStandupOnDemand()` method in StandupService for on-demand standup post creation

## [1.1.0] - 2025-01-02

### Added

- Admin leave management commands for team admins
  - `/dd-leave-set-member` - Set leave for any team member (admin only)
  - `/dd-leave-cancel-member` - Cancel team member's leave (admin only)
  - `/dd-leave-list-member` - List team member's upcoming leaves (admin only)
- `isTeamAdmin()` method in TeamService to check admin permissions
- `getUserTeams()` method in TeamService to get user's teams
- `setMemberLeave()`, `cancelMemberLeave()`, and `listMemberLeaves()` methods in UserService
- Support for @mentions in admin leave commands
- Smart team detection for single-team admins
- Comprehensive permission checks for admin leave operations
- Admin leave management documentation in README
- Slack app manifest auto-update during deployment
- Release workflow separating version bump from tag creation

### Changed

- Leave management section in README reorganized to separate personal vs admin commands
- Slack manifest updated with new admin leave commands
- Version commands now only bump version without creating tags
- Release command creates tags and triggers deployment
- Manifest update script always uses `SLACK_APP_ID` from environment

## [1.0.2] - 2025-11-02

### Added

- Git-based package versioning with SemVer policy
- Automated deployment on version tag push
- Version management scripts (patch, minor, major)
- Pre-version checks for clean git state
- GitHub Actions workflow for version releases
- CHANGELOG.md for tracking version history

### Changed

- Standup posting logic to skip when no eligible members exist
- Standup messages exclude mention=off members from display

## [1.0.0] - 2025-11-02

### Added

- Initial release of Daily Dose Slack bot
- Automated daily standup reminders
- Team management commands
- Leave tracking system
- Timezone-aware scheduling
- Work day configuration
- Standup response collection via modals
- Team standup summaries
- Late submission threading
- User preference management
- Admin role management
- Multi-tenant organization support
- PostgreSQL database with Prisma ORM
- PM2 process management
- Health check endpoint
- Comprehensive documentation

### Features

- `/dd-team-create` - Create new standup teams
- `/dd-team-list` - List all teams
- `/dd-team-info` - View team details
- `/dd-team-update` - Update team configuration
- `/dd-team-delete` - Delete teams
- `/dd-team-leave` - Leave a team
- `/dd-team-join` - Join existing teams
- `/dd-standup-submit` - Submit standup updates
- `/dd-standup-reminder` - Configure reminder preferences
- `/dd-leave-add` - Add leave periods
- `/dd-leave-list` - View leave history
- `/dd-leave-remove` - Remove leave entries
- Automated standup reminders via DM
- Follow-up reminders for pending submissions
- Channel-based standup summaries
- Mention control for "Not Responded" lists

---

## Version History Guidelines

### Version Format: MAJOR.MINOR.PATCH

- **MAJOR** (X.0.0): Incompatible API changes, major feature overhauls
- **MINOR** (1.X.0): New features, backwards-compatible functionality
- **PATCH** (1.0.X): Bug fixes, minor improvements, backwards-compatible

### Change Categories

- **Added**: New features
- **Changed**: Changes in existing functionality
- **Deprecated**: Soon-to-be removed features
- **Removed**: Removed features
- **Fixed**: Bug fixes
- **Security**: Security vulnerability fixes

### How to Update

1. Make your changes on a feature branch
2. Update this CHANGELOG.md under `[Unreleased]`
3. Merge to main branch
4. Run version bump command:
   - `npm run version:patch` for bug fixes (1.0.X)
   - `npm run version:minor` for new features (1.X.0)
   - `npm run version:major` for breaking changes (X.0.0)
5. The version bump will:
   - Update package.json version
   - Create a git tag
   - Push to remote
   - Trigger automated deployment

[Unreleased]: https://github.com/jnahian/daily-dose/compare/v1.19.0...HEAD
[1.19.0]: https://github.com/jnahian/daily-dose/compare/v1.18.5...v1.19.0
[1.18.5]: https://github.com/jnahian/daily-dose/compare/v1.18.4...v1.18.5
[1.18.4]: https://github.com/jnahian/daily-dose/compare/v1.18.3...v1.18.4
[1.18.3]: https://github.com/jnahian/daily-dose/compare/v1.18.2...v1.18.3
[1.18.2]: https://github.com/jnahian/daily-dose/compare/v1.18.1...v1.18.2
[1.18.1]: https://github.com/jnahian/daily-dose/compare/v1.18.0...v1.18.1
[1.18.0]: https://github.com/jnahian/daily-dose/compare/v1.17.1...v1.18.0
[1.17.1]: https://github.com/jnahian/daily-dose/compare/v1.17.0...v1.17.1
[1.17.0]: https://github.com/jnahian/daily-dose/compare/v1.16.2...v1.17.0
[1.16.2]: https://github.com/jnahian/daily-dose/compare/v1.16.1...v1.16.2
[1.16.1]: https://github.com/jnahian/daily-dose/compare/v1.15.2...v1.16.1
[1.16.0]: https://github.com/jnahian/daily-dose/compare/v1.15.2...v1.16.0
[1.15.2]: https://github.com/jnahian/daily-dose/compare/v1.15.1...v1.15.2
[1.15.1]: https://github.com/jnahian/daily-dose/compare/v1.15.0...v1.15.1
[1.15.0]: https://github.com/jnahian/daily-dose/compare/v1.14.0...v1.15.0
[1.14.0]: https://github.com/jnahian/daily-dose/compare/v1.13.0...v1.14.0
[1.13.0]: https://github.com/jnahian/daily-dose/compare/v1.12.0...v1.13.0
[1.12.0]: https://github.com/jnahian/daily-dose/compare/v1.11.0...v1.12.0
[1.11.0]: https://github.com/jnahian/daily-dose/compare/v1.10.0...v1.11.0
[1.10.0]: https://github.com/jnahian/daily-dose/compare/v1.9.1...v1.10.0
[1.9.1]: https://github.com/jnahian/daily-dose/compare/v1.9.0...v1.9.1
[1.9.0]: https://github.com/jnahian/daily-dose/compare/v1.8.7...v1.9.0
[1.8.7]: https://github.com/jnahian/daily-dose/compare/v1.8.6...v1.8.7
[1.8.6]: https://github.com/jnahian/daily-dose/compare/v1.8.5...v1.8.6
[1.8.5]: https://github.com/jnahian/daily-dose/compare/v1.8.4...v1.8.5
[1.8.4]: https://github.com/jnahian/daily-dose/compare/v1.8.3...v1.8.4
[1.8.3]: https://github.com/jnahian/daily-dose/compare/v1.8.2...v1.8.3
[1.8.2]: https://github.com/jnahian/daily-dose/compare/v1.8.1...v1.8.2
[1.8.1]: https://github.com/jnahian/daily-dose/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/jnahian/daily-dose/compare/v1.7.1...v1.8.0
[1.7.1]: https://github.com/jnahian/daily-dose/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/jnahian/daily-dose/compare/v1.6.2...v1.7.0
[1.6.2]: https://github.com/jnahian/daily-dose/compare/v1.6.1...v1.6.2
[1.6.1]: https://github.com/jnahian/daily-dose/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/jnahian/daily-dose/compare/v1.5.1...v1.6.0
[1.5.1]: https://github.com/jnahian/daily-dose/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/jnahian/daily-dose/compare/v1.4.6...v1.5.0
[1.4.6]: https://github.com/jnahian/daily-dose/compare/v1.4.5...v1.4.6
[1.4.5]: https://github.com/jnahian/daily-dose/compare/v1.4.4...v1.4.5
[1.4.4]: https://github.com/jnahian/daily-dose/compare/v1.4.3...v1.4.4
[1.4.3]: https://github.com/jnahian/daily-dose/compare/v1.4.2...v1.4.3
[1.4.2]: https://github.com/jnahian/daily-dose/compare/v1.4.1...v1.4.2
[1.4.1]: https://github.com/jnahian/daily-dose/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/jnahian/daily-dose/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/jnahian/daily-dose/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/jnahian/daily-dose/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/jnahian/daily-dose/compare/v1.0.2...v1.1.0
[1.0.2]: https://github.com/jnahian/daily-dose/compare/v1.0.0...v1.0.2
[1.0.0]: https://github.com/jnahian/daily-dose/releases/tag/v1.0.0
