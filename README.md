# Live Campus

One app that shows what is happening on campus right now.

Students check in where they are (scan a QR code on the wall, or tap **I'm here**). Everyone else sees how busy the mess, canteen, library and study rooms are, live, as it changes.

![CI](https://github.com/Pranava-M/live-campus/actions/workflows/ci.yml/badge.svg)

## What it does

| Area | What you get |
| --- | --- |
| Live view | A water-level gauge per place. Updates arrive over WebSockets; it falls back to polling if the socket drops. Check-ins expire on their own, so old crowd data fades out. |
| Check-in | Tap **I'm here** or scan the place's QR code. One person can only be in one place at a time. |
| Shuttle | Live map of the campus buses. A driver opens a secret driver link on their phone and taps Start; the bus disappears 2 minutes after the last update. |
| Lost and found | Admins post items handed in or reported lost, with a photo. Students browse and see how to get them back. |
| Events | Upcoming events, soonest first. Admins add them. |
| Accounts | Sign-up with roll number and email verification, sign-in with roll number or email, forgotten password by email, delete account. |
| Account menu | Click your name: Settings, Appearance (light, dark, match device), Admin, Help and Log out. |
| Settings | Profile, **Appearance** and Account. |
| Admin | Places with printable QR codes, shuttles with driver links, events. |
| Security | Passwords hashed with bcrypt, single-use hashed email links, sign-in and email rate limits, photos checked by their file contents. |

### About the data

Nothing is invented. A fresh install has no places and no numbers. Every count on screen is a real student check-in. Counts are lower than the real crowd, because only people who check in are counted, and the app says so.

## Who can do what

| | Student | Admin |
| --- | --- | --- |
| See crowds, shuttle map, events | Yes | Yes |
| Check in | Yes | Yes |
| Browse lost and found | Yes | Yes |
| Post lost and found, events, places, shuttles | No | Yes |

The first account created becomes the admin. Add more admins with `ADMIN_EMAILS`.

## Tech

- **Backend:** Java 17, Spring Boot 3.3, Spring Security (JWT), Spring Data JPA, STOMP over WebSocket, H2 for local use, PostgreSQL ready
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Leaflet with OpenStreetMap
- **CI:** GitHub Actions builds and tests both sides on every push

## Run it on Windows

You need a JDK 17 or newer and Node 20+. Maven isn't needed: `scripts\run-backend.ps1` finds Java by itself and downloads Maven on first run if it isn't installed.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-dev.ps1
```

Or in VS Code: **Terminal > Run Task > Live Campus: run everything**.

Then open http://localhost:5180. The **first account you create becomes the admin**.

In development no mail server is needed: after sign-up, the "Check your email" page shows a button that opens the verification link the email would have contained.

## Configuration

Set these as environment variables.

| Variable | Purpose |
| --- | --- |
| `JWT_SECRET` | Required in production. A random string of 32+ characters. |
| `ALLOWED_EMAIL_DOMAINS` | Comma separated, e.g. `amrita.edu`. Empty allows any domain. |
| `ADMIN_EMAILS` | Comma separated emails that become admin on sign-up. |
| `FRONTEND_URL` | Used in verification links. |
| `CORS_ORIGINS` | Allowed browser origins for the API. |
| `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD` | Turn on real email delivery. |
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | Use PostgreSQL by running with the `postgres` profile. |
| `UPLOAD_DIR` | Where lost-and-found photos are stored. Defaults to `backend/data/uploads`. |
| `VITE_API_URL` | Frontend only. Backend address when it isn't on the same origin. |

## Tests

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run-backend.ps1 -B verify
cd frontend ; npm test
```

## Where the data lives

Everything is stored by the backend: locally in `backend/data/` (database file and photos), never in the repository. Browsers keep only the sign-in session and theme choice.

## Good to know

- Phones only share location from an `https` address, so the driver page needs the deployed site, not `http://localhost`.
- Rate limits are kept in memory, which is right for one server. Use a shared store such as Redis if you run several.
