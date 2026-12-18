# Live Campus

One app that shows what is happening on campus right now.

Campus CCTV cameras count how many people are in the mess, canteen, library and study rooms. Everyone sees how busy each place is, live, as it changes. Only the number leaves the camera system: no video, photos or faces.

![CI](https://github.com/Pranava-M/live-campus/actions/workflows/ci.yml/badge.svg)

## Quick start (downloaded ZIP)

You need **Java 17 or newer** and **Node.js 20 or newer**. For cameras you also need **Python 3.9 or newer**. Maven isn't needed. On Windows:

```powershell
winget install EclipseAdoptium.Temurin.21.JDK
winget install OpenJS.NodeJS.LTS
winget install Python.Python.3.12
```

1. On GitHub, **Code > Download ZIP**, then right-click the ZIP and choose **Extract All**.
2. **Try it without cameras:** double-click **`start-demo.cmd`**. It starts everything and counts the people in a public sample video, which shows up as the place *Demo: sample video*. The first run downloads Maven, the libraries and the person detector, so give it 5 to 10 minutes.
3. **Use real CCTV:** double-click **`start.cmd`** once. It creates `camera-agent\cameras.json`. Open that file, put in each camera's name and stream address, save, and double-click `start.cmd` again:

   ```json
   {
     "server": "http://localhost:8090",
     "cameras": [
       { "name": "Main mess", "type": "MESS", "capacity": 200, "location": "Block A", "source": "rtsp://user:password@192.168.1.64:554/stream1" },
       { "name": "Central library", "type": "LIBRARY", "capacity": 150, "source": "rtsp://user:password@192.168.1.65:554/stream1" }
     ]
   }
   ```

   That's all. Each camera appears in Live Campus as a place by itself. `type` is one of `MESS`, `CANTEEN`, `LIBRARY`, `STUDY_ROOM`, `OTHER`; `capacity` (seats) turns on the busy/quiet levels. `source` can also be a video file or `0` for this computer's webcam. The file is git-ignored, so stream passwords never reach GitHub.

On macOS or Linux, run `sh start.sh --demo` or `sh start.sh` instead.

The website opens at http://localhost:5180. The **first account you create becomes the admin**. No mail server is needed locally: after sign-up, the "Check your email" page shows the verification link the email would have contained.

CI checks this exact path on every change: it makes the same ZIP GitHub gives you, unzips it on fresh Windows and Linux machines, runs the demo, and waits until the website shows a live count from the sample video.

## What it does

| Area | What you get |
| --- | --- |
| Live view | A water-level gauge per place, filled by the camera's people count. Updates arrive over WebSockets. A place whose camera hasn't reported for 2 minutes shows *No camera data* rather than an old number. |
| Shuttle | Live map of the campus buses. A driver opens a secret driver link on their phone and taps Start; the bus disappears 2 minutes after the last update. |
| Lost and found | Admins post items handed in or reported lost, with a photo. Students browse and see how to get them back. |
| Events | Upcoming events, soonest first. Admins add them. |
| Accounts | Sign-up with roll number and email verification, sign-in with roll number or email, forgotten password by email, delete account. |
| Account menu | Click your name: Settings, Appearance (light, dark, match device), Admin, Help and Log out. |
| Settings | Profile, **Appearance** and Account. |
| Admin | Camera places (created by the camera counter or by hand), shuttles with driver links, events. |
| Security | Passwords hashed with bcrypt, single-use hashed email links, sign-in and email rate limits, photos checked by their file contents. |

### About the data

Nothing is invented. A fresh install has no places and no numbers. Every count on screen is what a camera counted in the last 2 minutes. The demo's place is named *Demo: sample video* and its location says it's public sample footage, so it can't be mistaken for a campus camera.

## How camera counts get in

1. The camera counter starts and registers each camera in `cameras.json` with the **camera setup token**. The backend creates the token on first start in `backend/data/camera-agent-token.txt`, where a counter on the same computer finds it. A counter on another computer needs it in `cameras.json` as `"agent_token"`: copy it from **Admin > Places > Show setup token**, or set your own with `CAMERA_AGENT_TOKEN`.
2. Registering creates the place (or finds it by name) and returns a **camera key** for it, stored only as a hash. An admin can also add a place by hand and put its key in `cameras.json` as `"key"`.
3. The counter reads each CCTV stream, counts people every few seconds and sends:

   ```
   POST /api/camera/count
   X-Camera-Key: lc_cam_...
   {"people": 18}
   ```

4. Every open page updates at once. A wrong key gets `401`, and each key is rate limited. If a key stops working, the counter registers again by itself.

## Running the camera counter

The counter lives in `camera-agent/`. Run it on a computer that can reach the CCTV cameras, which usually means one on the campus network.

It starts with `start.cmd` when `cameras.json` is filled in. To run only the counter: `powershell -ExecutionPolicy Bypass -File scripts\run-camera.ps1` (or the VS Code task **Camera counter: run**). The first run makes a Python environment in `camera-agent\.venv`, installs the packages (about 1 GB) and downloads the YOLO model.

Useful options:

- `--once` counts one frame per camera and prints the count without sending it. Use it to check a camera's position.
- `--preview` opens a local window with a box around each person it found.
- `--demo` counts people in a public sample video instead of CCTV.

Privacy: frames stay in memory and are never written to disk or sent anywhere. Only the number is sent. Get the college's written permission before connecting to its cameras.

The detector is [Ultralytics YOLO](https://github.com/ultralytics/ultralytics), licensed AGPL-3.0. That's fine for a college project; a commercial deployment would need their licence or a different model.

## Who can do what

| | Student | Admin |
| --- | --- | --- |
| See crowds, shuttle map, events | Yes | Yes |
| Browse lost and found | Yes | Yes |
| Post lost and found, events, places, shuttles; manage camera keys | No | Yes |

The first account created becomes the admin. Add more admins with `ADMIN_EMAILS`.

## Tech

- **Backend:** Java 17, Spring Boot 3.3, Spring Security (JWT), Spring Data JPA, STOMP over WebSocket, H2 for local use, PostgreSQL ready
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Leaflet with OpenStreetMap
- **Camera counter:** Python, OpenCV, Ultralytics YOLO
- **CI:** GitHub Actions builds and tests every part, runs the app in a browser, and runs the downloaded-ZIP demo on Windows and Linux

## Run it from VS Code or a terminal

`start.cmd` runs `scripts\start-dev.ps1`. You can also use **Terminal > Run Task > Live Campus: run everything** in VS Code, or run the parts on their own: `scripts\run-backend.ps1` (finds Java by itself and uses the Maven Wrapper, so Maven needn't be installed) and `npm run dev` in `frontend`.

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
| `CAMERA_AGENT_TOKEN` | The camera setup token, 24+ characters. Defaults to one generated in `backend/data/camera-agent-token.txt`. |
| `VITE_API_URL` | Frontend only. Backend address when it isn't on the same origin. |

## Tests

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run-backend.ps1 -B verify
cd frontend ; npm test
```

## Where the data lives

Everything is stored by the backend: locally in `backend/data/` (database `live-campus.mv.db` and photos), never in the repository. Browsers keep only the sign-in session and theme choice.

## Sample video

The demo uses `vtest.avi`, people walking through a hall, from the [OpenCV sample data](https://github.com/opencv/opencv/tree/4.x/samples/data) (Apache-2.0). The counter downloads it into `camera-agent/samples/` on first use; it isn't stored in this repository.

## Good to know

- Phones only share location from an `https` address, so the driver page needs the deployed site, not `http://localhost`.
- Rate limits are kept in memory, which is right for one server. Use a shared store such as Redis if you run several.
