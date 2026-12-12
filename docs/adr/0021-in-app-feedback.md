# ADR-0021: In-app feedback through Web3Forms

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

The owner wants to know whether people enjoy Trophy Locker and what they would change. The app has no server of its own, and the owner asked for feedback to reach their email. Whatever carries the message must not put the owner's address in the public repo, must work on a PC with no mail program set up, and must not send anything about the player's accounts or games.

## Options considered

| Option | Result |
|---|---|
| Pre-filled GitHub issue | No service needed, but the player needs a GitHub account and the feedback is public |
| `mailto:` link | Puts the owner's address in the app and the repo; does nothing without a mail program, which is common on Windows |
| Hosted web form (Google Forms, Tally) opened in the browser | Anonymous and easy, but leaves the app and does not arrive as email by default |
| Form-to-email service (Web3Forms, Formspree) called from the app | One click in the app, arrives as email, owner's address stays on the service; adds an outside service |
| Our own endpoint | Full control, but a server to run and pay for |

Web3Forms was chosen over Formspree for its free allowance (250 messages a month against 50).

## Decision

The app posts feedback as JSON to `https://api.web3forms.com/submit` with the owner's Web3Forms access key, and Web3Forms emails it to the owner. The key lives in `src/main/feedback/send-feedback.ts`. It is not a secret (rule 3 does not apply): it can only send messages to the owner, and it ships inside the app either way.

The request goes through Electron's `net.fetch` (Chromium's network stack), not Node's `fetch`. Checked on 12 December 2026: Web3Forms sits behind Cloudflare, which answers Node's `fetch` with a 403 challenge page, while the same request from `net.fetch` gets the JSON reply (`{"success":true,...}` with HTTP 200; `{"success":false,"message":...}` with HTTP 400 for a bad key). Both replies are in `tests/fixtures/web3forms/`.

A message carries only what the player typed (their answer, their text, an optional reply address) plus the app version and the Windows version. The popup says so. It is asked for 7 days after the first run, again 30 days after "Maybe later", and never again after "Don't ask again" or a sent message; the schedule is one `feedback.askAt` row in the `setting` table. A **Send feedback** button in Settings opens the same popup at any time.

## Consequences

- Feedback reaches the owner by email with no server to run.
- The app now talks to one more outside service. If Web3Forms is down, refuses the key or changes its reply, the popup shows an error and the player's text stays in the box; nothing else in the app depends on it.
- The key is public, so anyone could use it to send the owner mail. Web3Forms filters spam; the owner can rotate the key in Web3Forms and ship a new version if it is abused.
- Cloudflare could start challenging `net.fetch` too. The failure is reported as `rejected` and logged with "not a Web3Forms reply".

## Revisit if

- Web3Forms starts refusing desktop requests, or the free allowance is not enough.
- The key is abused.
- The project gets its own server, which could take feedback directly.
