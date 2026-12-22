# Conciergo

[![CI](https://github.com/Criscode2022/Concert-Connect/actions/workflows/ci.yml/badge.svg)](https://github.com/Criscode2022/Concert-Connect/actions/workflows/ci.yml)

**Find someone to go to a concert with.** Say you're going, and Conciergo connects you with everyone else who is, with a private chat for each pair. No swiping and no profiles to rate: going to the same concert is the only condition.

**Live demo: [conciergo.cristiancode.dev](https://conciergo.cristiancode.dev/events)** (the interface is in Spanish). You can browse concerts without an account; RSVPs, matches and chat need one.

![Conciergo's concert listing, with invented demo concerts](docs/images/events.jpg)

The concerts labelled "Demo" are sample data. The artists and venues are invented, and their dates always stay in the future.

## How it works

1. **RSVP.** `POST /api/events/:id/attend` saves your attendance and creates one match with each person already going. A pair has one match per concert, however many times the request is repeated.
2. **Chat.** Only the two people in a match can read it or write to it. Messages are stored in Postgres and sent to open chats with Socket.io.
3. **Cancel.** If you stop going, your matches for that concert disappear, along with their messages.

```
React app ── typed hooks generated from OpenAPI ──► Express API + Socket.io ──► Neon Postgres
    └────── sign-in ──► Neon Auth ── signed JWT ──────────┘ verified on every private request
```

| Part     | Built with                                             | Where                  |
| -------- | ------------------------------------------------------ | ---------------------- |
| Web      | React 19, Vite, Tailwind CSS, TanStack Query           | `artifacts/conciergo`  |
| API      | Express 5, Socket.io, Drizzle ORM                      | `artifacts/api-server` |
| Contract | OpenAPI 3.1; Orval generates the hooks and Zod schemas | `lib/api-spec`         |
| Database | Postgres schema and demo data                          | `lib/db`               |

One Node process serves the web app, the API and the chat.

## Run it

You need Node 22 or later, pnpm 11, and a [Neon](https://neon.com) project with Neon Auth turned on.

```bash
pnpm install

export DATABASE_URL='...'          # your Neon connection string
export NEON_AUTH_BASE_URL='...'    # your Neon Auth URL
export VITE_NEON_AUTH_URL="$NEON_AUTH_BASE_URL"

pnpm --filter @workspace/db run push                 # create the tables
psql "$DATABASE_URL" -f lib/db/seed/demo-concerts.sql # add the demo concerts (optional)

pnpm --filter @workspace/api-server run dev          # API on :8080
pnpm --filter @workspace/conciergo run dev           # web on :5173, in a second terminal with the same variables
```

Set `VITE_NEON_AUTH_URL`: without it, the web app signs in against the live demo's accounts. The map also needs `VITE_GOOGLE_MAPS_API_KEY`; without a key it shows a notice, as the live demo does today.

## Test it

```bash
pnpm test            # API tests
pnpm run typecheck   # every package
pnpm run build       # typecheck, then every build
```

The tests need no database, account or secret. They send real HTTP and Socket.io requests to the API, which runs on an in-process Postgres ([PGlite](https://pglite.dev)) and checks tokens signed with a test key. They cover:

- **Matching:** who gets matched on RSVP, repeated requests, and cancelling.
- **Access:** private routes without a session, forged and expired tokens, and who can delete or edit what.
- **Events feed:** only upcoming concerts, soonest first, and demo concerts that are still upcoming ten years on.
- **Chat:** only the matched pair can read, write or connect.

[GitHub Actions](.github/workflows/ci.yml) runs typecheck, tests and build on every push.

## Known gaps

- The web app has no automated tests of its own, only the typecheck.
- The unread badge counts every message received, because the app doesn't track what you've read.
- Concerts added from the form have no location, so they don't appear in the right place on the map.
- In production, the public proxy rejected WebSocket upgrades when last checked (9 December 2026). A message may only appear when the chat refreshes.

## Documentation

[`docs/`](docs/README.md) covers the architecture, API, data model, deployment and decisions, in Spanish.

## License

The code is under the [MIT License](LICENSE). These parts have their own terms:

- **The shadcn/ui components** in `artifacts/conciergo/src/components/ui/` and `artifacts/mockup-sandbox/src/components/ui/` are based on [shadcn/ui](https://github.com/shadcn-ui/ui) under [its own MIT License](artifacts/conciergo/src/components/ui/LICENSE).
- **The Lucide icons** drawn inline in `artifacts/conciergo/src/components/layout/` are under [their ISC License](artifacts/conciergo/src/components/layout/LUCIDE-LICENSE).
- **The Google Maps imagery** in one screenshot in `attached_assets/` belongs to Google and its data providers.
