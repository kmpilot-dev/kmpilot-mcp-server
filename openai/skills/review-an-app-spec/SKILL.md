---
name: review-an-app-spec
description: >
  Read a prompt into a KMPilot app spec — the archetype, the user stories and their acceptance
  criteria — and show it for review BEFORE anything is built, or read back the spec an existing app
  was built against. Trigger when the user wants to see or shape the plan first: "what would you
  build for this", "show me the spec before building", "what stories will it have", "change the
  stories then build it", "what was this app built from". Do NOT trigger when they just want the app
  made — that is build-a-kmp-app, which proposes and accepts a spec on its own. Do NOT trigger for
  the state of a build in flight — that is watch-a-kmp-build.
---

# Review an app's spec before it is built

`propose_spec(prompt)` **costs model calls.** One call, then discuss what came back. Re-proposing to
"see if it changes" spends the user's credits on noise.

## Before a build

1. `propose_spec(prompt)` → archetype + stories + acceptance criteria.
2. Show it as stories, not as JSON. The acceptance criteria are the interesting part: they are what
   each story will be tested against, so a vague criterion is a story that can go green while being
   wrong.
3. If they want changes, edit the object and pass the edited version to
   `accept_spec(project_id, spec)`. You need a `project_id` first, so `create_app` comes before
   this if they have not made one.
4. `accept_spec` persists it. Only then will `start_build` run.

## For an app that already exists

`app_spec(project_id)` returns the accepted spec — the stories and criteria that app was actually
built against. Use it when someone asks why an app behaves as it does, or what it was supposed to
do. It is the record, not a guess from the code.

## What not to promise

The spec is what will be ATTEMPTED. Stories can be delivered, quarantined or dropped; `app_status`
and the app itself are the record of what landed. Do not tell the person a story exists because it
was in the spec.
