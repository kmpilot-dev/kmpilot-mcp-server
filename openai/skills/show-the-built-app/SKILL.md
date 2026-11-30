---
name: show-the-built-app
description: >
  Give the user working links to open a finished KMPilot app — the browser preview, and the real
  iOS and Android apps running on a device — and drive the device pipeline that produces them
  (GitHub sync, CI, APK install link). Trigger when they want to SEE or SHARE an app that is built:
  "let me see it", "open the app", "send me a link", "run it on my phone", "get me an APK",
  "install it on a device", "is the iOS build done". Do NOT trigger for an app that is not built yet
  — that is build-a-kmp-app or watch-a-kmp-build. Do NOT trigger to inspect the app's plan — that is
  review-an-app-spec.
---

# Put the app in front of the person

## Start with one call

**`app_links(project_id)`** answers every way to open the app right now, as absolute URLs, each
with a `reachable_from`. Lead with it. The individual link tools each carry a catch you cannot see
from their output alone:

- `preview_url` returns a **relative path** — the studio prefixes it with its own base. You have no
  base to prefix with, so it is not something you can hand over.
- the Appetize URLs are inside `ci_status`, behind a GitHub token.
- `install_link` has to FETCH the APK from the user's CI first, so it needs their GitHub token;
  `app_links` reports whether one is ready rather than fetching it.

`app_links` also returns an `unavailable` list **with a reason for each**. Pass the reason on.
"Not synced to GitHub" and "pass a GitHub token" are different problems with different fixes, and
guessing between them sends the person to the wrong one.

## Always say where a link works from

- **browser preview** — anywhere the conductor is reachable. This is the link to send by default.
- **Appetize (iOS / Android)** — anywhere. Appetize hosts the device, so this is the one that works
  for a person on another network, and the only device path for a hosted conductor.
- **APK install link** — a real install on the user's own phone, not a hosted emulator. READ ITS
  `reachable_from`: on a hosted conductor it works from anywhere, and a conductor with no public
  base says so in that field. Never assume which one you have — pass on what it told you.

## The device loop, when there are no device links yet

These four need **the user's own GitHub token**, passed on every call. The conductor stores no token
for anyone — it uses what you pass, for that call only. Ask the user for a fine-grained PAT with
repo and Actions access; do not invent one and do not reuse a token from elsewhere in the session
without saying so.

1. `sync_to_github(project_id, github_token)` — creates a private repo in **their** account,
   installs the CI secrets and pushes the built app. The push is what starts the iOS and Android
   builds. The app must be `built` first.
2. `ci_status(project_id, github_token)` — the two workflow runs plus the Appetize URLs. Device
   builds take minutes; poll, do not wait.
3. `app_links(project_id, github_token)` — once CI has published, the device links appear here.
4. `rerun_device_builds(project_id, github_token)` — re-runs both builds with no code change. Also
   how a newly added Appetize token takes effect. Idempotent.
5. `install_link(project_id, github_token)` — fetches the APK from CI and mints the signed,
   expiring URL that installs it. Hand over its `reachable_from` with the link.

If `ci_status` shows a red run, give them the Actions run URL it returns. That is the log; do not
speculate about the cause from the status alone.
