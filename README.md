# Live Campus

One app that shows what is happening on campus right now.

Students check in where they are (scan a QR code on the wall, or tap **I'm here**). Everyone else sees how busy the mess, canteen, library and study rooms are, live, as it changes.

![CI](https://github.com/Pranava-M/live-campus/actions/workflows/ci.yml/badge.svg)

## What it does

| Area | What you get |
| --- | --- |
| Live view | A water-level gauge per place. Updates arrive over WebSockets; it falls back to polling if the socket drops. Check-ins expire on their own, so old crowd data fades out. |
| Check-in | Tap **I'm here** or scan the place's QR code. One person can only be in one place at a time. |
| Lost and found | Post lost or found items, show how to reach you, mark them resolved. |
| Events | Upcoming events, soonest first. Admins add them. |
| Accounts | Sign-up with email verification, login, profile, change password, delete account. |
| Settings | Profile, **Appearance** (light, dark, match device) and Account. |
| Admin | Add places, set seats and how long a check-in lasts, print QR codes, post events. |

### About the data

Nothing is invented. A fresh install has no places and no numbers. Every count on screen is a real student check-in. Counts are lower than the real crowd, because only people who check in are counted, and the app says so.

## Tech

- **Backend:** Java 17, Spring Boot 3.3, Spring Security (JWT), Spring Data JPA, STOMP over WebSocket, H2 for local use, PostgreSQL ready
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Framer Motion
- **CI:** GitHub Actions builds and tests both sides on every push

## Run it on Windows

You need JDK 17+, Maven 3.9+ and Node 20+.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-dev.ps1
```

Or in VS Code: **Terminal > Run Task > Live Campus: run everything**.

Then open http://localhost:5173. The **first account you create becomes the admin**.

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
| `VITE_API_URL` | Frontend only. Backend address when it isn't on the same origin. |

## Tests

```powershell
cd backend ; mvn -B verify
cd frontend ; npm test
```

## Not built yet

- Shuttle and bus position. It needs a driver or student to share their location.
- Password reset by email.
- Rate limiting on the sign-in endpoints.
