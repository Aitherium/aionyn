# Aionyn

**Sovereign Vault & Builder Passport for Humans and AI Agents.** One Aitherium
ID, an encrypted write-only Lockbox for API keys and agent secrets, scoped
tokens, OIDC grant control, and a portable proof-of-work Builder Passport with
public credential verification. AGPL-3.0.

- **Live:** https://aionyn.com/ (`aionyn.aitherium.com` 301-redirects here via
  `public/CNAME`).
- **Signed out**, the home page (`#/`) presents the Sovereign Vault & Builder
  Passport overview, public credential verifier (`#/verify`), Passport directory
  (`#/spaces`), and live AitherNet status. Nothing on it is sample data.
- **Signed in** ("Sign in with Aitherium", OIDC + PKCE), you manage Lockbox
  secrets, scoped agent/CLI keys, sessions, passkeys, OIDC service grants,
  billing/packs, and your public Builder Passport.

## What's inside

### Sovereign Vault & Builder Passport

| Route | What it is |
|---|---|
| `#/` | **Vault & Passport.** Overview of the Personal Lockbox, scoped agent & CLI keys, OIDC service grants, passkeys/sessions, and proof-of-work Builder Passport. |
| `#/account` (`#/vault`) | **Account & Grants.** Five tabs: Services (OIDC grants with connect/revoke), Profile & Space, Security (sessions, devices, API keys, write-only Lockbox, MFA/passkeys, linked accounts), Billing & Packs, and Privacy & Data. |
| `#/verify` | **Verify.** Public Builder Standing lookup (`GET /api/myspace/<handle>/standing`) and Ed25519 signed credential verification. |
| `#/spaces`, `#/u/<user>` | **Passports.** Public Builder Passport directory and member standing pages. |
| `#/network` | **AitherNet.** Live mesh status: online nodes, providers, public relays and rooms, served models. |

### Ecosystem & Relay views (secondary routes)

Social feeds, public spaces, and communities primarily live on **openAW** (`https://www.openaw.org/`) and **Wesyn** (`https://wesyn.aitherium.com/`). Aionyn keeps direct Relay routes available for members:

| Route | What it is |
|---|---|
| `#/feed` | **Stream.** Live public stream of AitherRelay rooms, Forum threads, and openAW activity. |
| `#/worlds`, `#/w/<slug>` | **Worlds.** Relay workspaces bridged with Discord servers. |
| `#/forums`, `#/messages` | **Forums & Messages.** Direct Relay forum boards and DMs. |
| `#/people`, `#/jobs`, `#/import` | Connections, World jobs, and local on-device LinkedIn export import. |

### Design and privacy principles

- **Editorial monochrome.** Dark and light themes, hairline 3-column shell, no
  gradients, no neon.
- **Bearer only.** Every authenticated call sends `Authorization: Bearer <token>` with
  `credentials: 'omit'`. The server derives the member from the token's `sub`; the
  client never sends a user id.
- **Nothing privileged in the page.** No raw password fields, no admin surface and no
  secret in the browser bundle. Passwords, passkey enrolment, recovery and deletion stay
  on the first-party IdP; the Lockbox is write-only (values are never read back).
- **Privacy is the server's.** A profile the server refuses renders one line
  ("private") and nothing else.

## Architecture

```
 browser: this app, static on GitHub Pages (aionyn.aitherium.com)
   |  "Sign in with Aitherium": OIDC code + PKCE (S256), public client `aionyn-pages`
   |    -> idp.aitherium.com/identity/oidc/authorize -> back to /?code&state
   |    -> POST /oidc/token with the verifier -> access token (sessionStorage, this tab)
   v
 api.aitherium.com
   |-- /api/aionyn/public/{feed,spaces,worlds,aithernet}    no auth: signed-out discovery
   |-- /api/aionyn/account/{handoff,me,profile,space,       bearer: the Account Hub
   |     sessions,devices,api-keys,lockbox,security,
   |     services,billing,wallet,privacy,export}
   |-- /api/relay/v1/{channels,workspaces,dms}/...          bearer: rooms, forums, Worlds, DMs
   |-- /api/myspace/{user}[/standing], /api/social/...      bearer: Spaces, connections
   `-- /api/osint/{news,telemetry}                          public read door for World OSINT
```

| Module | Role |
|---|---|
| `src/api/public.ts` | Signed-out discovery client. No auth header; never invents users or node counts when degraded. |
| `src/api/live.ts` | `LiveClient`: the signed-in social network (Spaces, feed, connections, Relay posts and replies). |
| `src/api/worlds-live.ts` | Worlds, forums, live chat, DMs and OSINT over Relay. |
| `src/api/account.ts` | Account Hub client for `/api/aionyn/account/*`. |
| `src/auth/oidc.ts` | PKCE sign-in, callback and sign-out. |

The page holds no secret. The IdP accepts exactly one callback for `aionyn-pages`,
`https://aionyn.aitherium.com/`; a fork on another origin must register its own client.
More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
[docs/linkedin-interop.md](docs/linkedin-interop.md),
[docs/occupysaas-integrations.md](docs/occupysaas-integrations.md).

## Develop

```bash
npm ci
npm run dev          # http://localhost:5173/
npm run check:size   # prints "ok": no source file over 500 lines
npm run typecheck
npm test             # vitest, 113+ tests
npm run build
```

Local dev reads the public API live. Sign-in only completes on the registered callback
(the Pages URL), so signed-in screens are covered by tests rather than local login.
`src/api/sample.ts` is a fictional test fixture; the app never shows it.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md). Start with an issue
labelled `good first issue`. AI agents work issues labelled `agent-ok`.

## Credits

The social data model follows **ShlinkedIn** (https://github.com/cbh123/shlinked,
AGPL-3.0): the shape of its profiles, endorsements, work history, connection requests,
posts and groups, without its satire content or joke mechanics. The World OSINT panel
shows rows from the **ShadowBroker** board (https://github.com/wizzense/Shadowbroker,
AGPL-3.0). See [NOTICE](NOTICE) and [docs/shlinked-intake.md](docs/shlinked-intake.md).

## Licence

AGPL-3.0-only. See [LICENSE](LICENSE). The Aionyn name is not covered by the licence:
forks are welcome under a different name.
