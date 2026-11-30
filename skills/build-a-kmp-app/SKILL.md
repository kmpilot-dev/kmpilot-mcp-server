---
name: build-a-kmp-app
description: >
  Build a real Kotlin Multiplatform app (Android + iOS + a browser preview) from a plain-language
  description, using the hosted KMPilot conductor over MCP. Runs the whole pipeline in order:
  create_app, propose_spec, accept_spec, start_build, then polls app_status until it finishes, and
  ends by handing back a link the person can open. Trigger when the user wants an app MADE — e.g.
  "build me an app that tracks my runs", "make a KMP app for shared grocery lists", "I want a
  mobile app that logs expenses", "generate an Android and iOS app for ...". Do NOT trigger when a
  build is already running or the user is asking after one — that is watch-a-kmp-build. Do NOT
  trigger when they want to see or change the plan before anything is built — that is
  review-an-app-spec. Do NOT trigger to open or share an app that already exists — that is
  show-the-built-app.
---

# Build a KMP app from a prompt

A build takes **23 to 37 minutes**. Every tool here returns immediately; none of them blocks. An
agent that calls `start_build` and then waits for a result will time out long before the app exists.

## The order, and why it is this order

1. **`create_app(prompt)`** → `project_id`. Nothing is built yet. Keep this id; every later call
   needs it.
2. **`propose_spec(prompt)`** → the archetype, the stories and their acceptance criteria. **This
   costs model calls.** Call it once. Never put it in a retry loop.
3. **`accept_spec(project_id, spec)`** — pass back the object `propose_spec` returned. This is what
   the app gets built against.
4. **`start_build(project_id)`** — returns as soon as the build is running.
5. **`app_status(project_id)`** — poll this. Statuses: `new`, `spec_ready`, `building`, `built`,
   `failed`, `interrupted`.
6. **`app_links(project_id)`** — finish here, with a link the person can click.

Skipping step 3 does not fail silently: `start_build` without an accepted spec is **refused and
says so** in the `isError` reason. Read the reason instead of retrying.

## Polling without wasting the person's time

Tell them the honest number up front — tens of minutes, not seconds — and then do not poll in a
tight loop. Every few minutes is enough; the status only moves when a story completes. If the user
asked you to work on something else meanwhile, do that and check back.

`failed` and `interrupted` are different: `interrupted` means the build stopped at a yield point and
the work so far is kept. Report which one happened and what `app_status` says about it, rather than
rerunning the pipeline from `create_app` — a second `create_app` makes a second app.

## When you are done

Call **`app_links`** and give the person the actual URLs. Do not describe the app and stop; the
thing they asked for is something they can open. `app_links` says where each link is reachable from
— pass that on, because a LAN-only link handed to someone on another network fails silently.
