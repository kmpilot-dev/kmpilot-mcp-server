---
name: watch-a-kmp-build
description: >
  Check on, report, or stop a KMPilot app build that is already running, and list the user's apps
  with their build status. Trigger when the user asks after work in flight or about what they have:
  "how is my build going", "is it done yet", "what's the status", "stop the build", "cancel it",
  "what apps do I have", "list my apps". Do NOT trigger to start a new app — that is
  build-a-kmp-app. Do NOT trigger to open or share a finished app — that is show-the-built-app.
---

# Watch a running build

**A build takes 23 to 37 minutes.** `app_status(project_id)` is how you watch it; nothing blocks on
a build, and nothing should.

- `list_apps()` — every app this user has, with its status. Start here when they have not named one.
- `app_status(project_id)` — `new`, `spec_ready`, `building`, `built`, `failed` or `interrupted`.
- `stop_build(project_id)` — asks the build to stop at its **next yield point**. It is not instant
  and it is not a kill; say so rather than reporting the build as stopped the moment the call
  returns. Confirm with `app_status`.

## Polling

Check every few minutes, not every few seconds. The status moves when a story finishes, so a tight
loop costs tokens and tells you nothing new. Report elapsed time honestly: if it has been eight
minutes of a job that takes half an hour, say that, rather than implying something is wrong.

## The states that are not failures

- `interrupted` — stopped at a yield point; the completed work is kept. Not the same as `failed`.
- `built` — done. Move to `show-the-built-app`; do not describe the app from the spec when you can
  hand over a working link.

When a build is `failed`, report what `app_status` says and stop. Do not start a fresh
`create_app`: that makes a second app and leaves the first one's failure uninvestigated.
