"""
Live Campus camera counter.

Reads CCTV streams (RTSP or HTTP), a video file, or a local webcam, counts the people in each frame
with a YOLO person detector, and sends only the number to Live Campus.

Setting up a camera only takes its name and stream address in cameras.json: the counter creates the
place in Live Campus by itself, using the camera setup token the backend keeps in
backend/data/camera-agent-token.txt (or the token you copy from Admin > Places).

Privacy: frames stay in memory. Nothing is written to disk or sent anywhere except the count.
Nobody is identified; the detector only finds "a person" boxes.

Usage:
    python counter.py                     # uses cameras.json next to this file
    python counter.py --demo              # counts people in a public sample video, no CCTV needed
    python counter.py --once              # count one frame per camera, print, send nothing
    python counter.py --preview           # also show a local window with the boxes
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import statistics
import sys
import threading
import time
import urllib.error
import urllib.request
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Optional

log = logging.getLogger("camera-counter")

HERE = Path(__file__).resolve().parent
DEFAULT_CONFIG = HERE / "cameras.json"
DEFAULT_SERVER = "http://localhost:8090"
# Where the backend keeps its camera setup token when it runs from this project folder.
LOCAL_TOKEN_FILE = HERE.parent / "backend" / "data" / "camera-agent-token.txt"
PLACE_TYPES = ("MESS", "CANTEEN", "LIBRARY", "STUDY_ROOM", "OTHER")
PLACEHOLDER_MARKERS = ("PASTE", "CHANGE_ME", "user:password@camera-ip")

# Demo footage: people walking through a hall, from OpenCV's public sample data (Apache-2.0).
SAMPLE_URL = "https://raw.githubusercontent.com/opencv/opencv/4.x/samples/data/vtest.avi"
SAMPLE_FILE = HERE / "samples" / "vtest.avi"
DEMO_PLACE = "Demo: sample video"


# --------------------------------------------------------------------------- config


@dataclass
class Camera:
    name: str
    source: str
    key: str = ""
    type: str = "OTHER"
    capacity: Optional[int] = None
    location: str = ""


@dataclass
class Config:
    server: str
    cameras: list[Camera]
    interval_seconds: float = 5.0
    confidence: float = 0.4
    model: str = "yolov8n.pt"
    smoothing: int = 3
    agent_token: str = ""


class ConfigError(Exception):
    pass


def find_agent_token(configured: str = "") -> str:
    """The camera setup token: from cameras.json, then LIVECAMPUS_AGENT_TOKEN, then the backend's own file."""
    if configured.strip():
        return configured.strip()
    if os.environ.get("LIVECAMPUS_AGENT_TOKEN", "").strip():
        return os.environ["LIVECAMPUS_AGENT_TOKEN"].strip()
    if LOCAL_TOKEN_FILE.is_file():
        return LOCAL_TOKEN_FILE.read_text(encoding="utf-8").strip()
    return ""


def parse_camera(c: dict, i: int) -> Camera:
    name = str(c.get("name") or f"camera {i}").strip()
    source = str(c.get("source", "")).strip()
    key = str(c.get("key", "") or "").strip()
    if not source or any(m in source for m in PLACEHOLDER_MARKERS):
        raise ConfigError(f'Camera "{name}": set "source" to its stream address (rtsp://...), a video file, or "0" for a webcam.')
    if key and (not key.startswith("lc_cam_") or any(m in key for m in PLACEHOLDER_MARKERS)):
        raise ConfigError(f'Camera "{name}": "key" must be a camera key from Admin > Places, or leave it out.')
    kind = str(c.get("type") or "OTHER").strip().upper().replace(" ", "_")
    if kind not in PLACE_TYPES:
        raise ConfigError(f'Camera "{name}": "type" must be one of {", ".join(PLACE_TYPES)}.')
    capacity = c.get("capacity")
    if capacity is not None:
        try:
            capacity = int(capacity)
        except (TypeError, ValueError):
            raise ConfigError(f'Camera "{name}": "capacity" must be a whole number of seats.') from None
        if capacity < 1:
            raise ConfigError(f'Camera "{name}": "capacity" must be at least 1, or leave it out.')
    return Camera(name=name, source=source, key=key, type=kind, capacity=capacity,
                  location=str(c.get("location") or "").strip())


def load_config(path: Path) -> Config:
    if not path.exists():
        raise ConfigError(f"No settings file at {path}. Copy cameras.example.json to cameras.json and fill it in.")
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise ConfigError(f"{path.name} isn't valid JSON: {e}") from e

    server = str(raw.get("server") or DEFAULT_SERVER).rstrip("/")
    if not server.startswith(("http://", "https://")):
        raise ConfigError('"server" must be the Live Campus backend address, e.g. "http://localhost:8090".')

    cams = [parse_camera(c, i) for i, c in enumerate(raw.get("cameras") or [], start=1)]
    if not cams:
        raise ConfigError('Add at least one camera to "cameras".')

    cfg = Config(server=server, cameras=cams, agent_token=find_agent_token(str(raw.get("agent_token") or "")))
    if any(not c.key for c in cams) and not cfg.agent_token:
        raise ConfigError(
            "Can't find the camera setup token. Start the backend once on this computer (it creates "
            "backend/data/camera-agent-token.txt), or copy the token from Admin > Places into \"agent_token\"."
        )
    cfg.interval_seconds = max(1.0, float(raw.get("interval_seconds", cfg.interval_seconds)))
    cfg.confidence = min(0.95, max(0.05, float(raw.get("confidence", cfg.confidence))))
    cfg.model = str(raw.get("model", cfg.model))
    cfg.smoothing = max(1, int(raw.get("smoothing", cfg.smoothing)))
    return cfg


def demo_config(settings: Path) -> Config:
    """One camera that plays the public sample video. Uses the server from cameras.json when there is one."""
    server = DEFAULT_SERVER
    if settings.exists():
        try:
            server = str(json.loads(settings.read_text(encoding="utf-8")).get("server") or server).rstrip("/")
        except (json.JSONDecodeError, AttributeError):
            pass
    token = find_agent_token()
    if not token:
        raise ConfigError("Start the backend first: it creates the camera setup token the demo needs.")
    cam = Camera(name=DEMO_PLACE, source=str(SAMPLE_FILE), type="OTHER", capacity=30, location="Public sample footage, not a campus camera")
    return Config(server=server, cameras=[cam], interval_seconds=3.0, agent_token=token)


def download_sample(url: str = SAMPLE_URL, target: Path = SAMPLE_FILE) -> Path:
    if target.is_file() and target.stat().st_size > 1_000_000:
        return target
    target.parent.mkdir(parents=True, exist_ok=True)
    log.info("Downloading the sample video (8 MB, first run only)...")
    tmp = target.with_suffix(".part")
    with urllib.request.urlopen(url, timeout=120) as res, open(tmp, "wb") as out:
        while chunk := res.read(1 << 16):
            out.write(chunk)
    if tmp.stat().st_size < 1_000_000:
        tmp.unlink()
        raise ConfigError("The sample video download was incomplete. Check the internet connection and try again.")
    tmp.replace(target)
    return target


def redact(source: str) -> str:
    """Hides a password inside a stream address before it is logged."""
    if "://" in source and "@" in source:
        scheme, rest = source.split("://", 1)
        return f"{scheme}://***@{rest.split('@', 1)[1]}"
    return source


# --------------------------------------------------------------------------- counting


class Smoother:
    """Median of the last few counts, so one missed or doubled detection doesn't make the number jump."""

    def __init__(self, size: int):
        self.values: deque[int] = deque(maxlen=max(1, size))

    def add(self, value: int) -> int:
        self.values.append(value)
        return int(round(statistics.median(self.values)))


class YoloPersonDetector:
    """Counts people with an Ultralytics YOLO model (class 0 is "person" in COCO)."""

    def __init__(self, model: str, confidence: float):
        try:
            from ultralytics import YOLO  # imported here so tests don't need it
        except ImportError as e:
            raise SystemExit("Install the requirements first: pip install -r requirements.txt") from e
        self.model = YOLO(model)
        self.confidence = confidence
        self.lock = threading.Lock()  # one model, several camera threads

    def detect(self, frame) -> list[tuple[int, int, int, int]]:
        with self.lock:
            results = self.model(frame, classes=[0], conf=self.confidence, verbose=False)
        boxes = []
        for r in results:
            for b in r.boxes.xyxy.tolist():
                boxes.append(tuple(int(v) for v in b))
        return boxes


# --------------------------------------------------------------------------- talking to Live Campus


class SendResult:
    OK = "ok"
    BAD_KEY = "bad_key"
    SLOW_DOWN = "slow_down"
    FAILED = "failed"


def _post(url: str, headers: dict, body: dict, timeout: float):
    req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), method="POST",
                                 headers={"Content-Type": "application/json", **headers})
    return urllib.request.urlopen(req, timeout=timeout)


def send_count(server: str, key: str, people: int, timeout: float = 10.0) -> str:
    try:
        with _post(f"{server}/api/camera/count", {"X-Camera-Key": key}, {"people": int(people)}, timeout) as res:
            return SendResult.OK if 200 <= res.status < 300 else SendResult.FAILED
    except urllib.error.HTTPError as e:
        if e.code == 401:
            return SendResult.BAD_KEY
        if e.code == 429:
            return SendResult.SLOW_DOWN
        return SendResult.FAILED
    except (urllib.error.URLError, TimeoutError, ConnectionError, OSError):
        return SendResult.FAILED


def register_camera(server: str, token: str, cam: Camera, timeout: float = 10.0) -> tuple[str, str]:
    """Creates (or finds) the camera's place and returns (result, camera key)."""
    body = {"name": cam.name, "type": cam.type}
    if cam.capacity:
        body["capacity"] = cam.capacity
    if cam.location:
        body["location"] = cam.location
    try:
        with _post(f"{server}/api/camera/register", {"X-Agent-Token": token}, body, timeout) as res:
            return SendResult.OK, json.loads(res.read().decode("utf-8"))["cameraKey"]
    except urllib.error.HTTPError as e:
        if e.code == 401:
            return SendResult.BAD_KEY, ""
        if e.code == 429:
            return SendResult.SLOW_DOWN, ""
        return SendResult.FAILED, ""
    except (urllib.error.URLError, TimeoutError, ConnectionError, OSError, ValueError, KeyError):
        return SendResult.FAILED, ""


# --------------------------------------------------------------------------- camera loop


def open_source(source: str):
    import cv2

    target = int(source) if source.isdigit() else source
    cap = cv2.VideoCapture(target)
    # Keep only the newest frame so counts don't lag behind a busy stream.
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    return cap


def is_video_file(source: str) -> bool:
    return not source.isdigit() and "://" not in source and Path(source).is_file()


@dataclass
class Worker:
    camera: Camera
    cfg: Config
    detector: object
    send: Callable[[str, str, int], str] = send_count
    register: Callable[[str, str, Camera], tuple] = register_camera
    opener: Callable[[str], object] = open_source
    preview: bool = False
    max_counts: int = 0  # stop after this many counts are sent; 0 = run until stopped
    sent: int = 0
    stop: threading.Event = field(default_factory=threading.Event)

    def ensure_key(self) -> bool:
        """Gets a camera key by registering, retrying while the backend is still starting. False = give up."""
        cam, cfg = self.camera, self.cfg
        backoff = 2.0
        while not cam.key and not self.stop.is_set():
            result, key = self.register(cfg.server, cfg.agent_token, cam)
            if result == SendResult.OK:
                cam.key = key
                log.info("%s: ready; it shows on Live Campus under that name.", cam.name)
                return True
            if result == SendResult.BAD_KEY:
                log.error("%s: Live Campus refused the camera setup token. Copy the current one from Admin > Places.", cam.name)
                return False
            log.warning("%s: can't reach Live Campus at %s yet. Trying again in %.0f s.", cam.name, cfg.server, backoff)
            self.stop.wait(backoff)
            backoff = min(backoff * 2, 30)
        return bool(cam.key)

    def run(self) -> None:
        cam = self.camera
        if not self.ensure_key():
            return
        smoother = Smoother(self.cfg.smoothing)
        backoff = 2.0
        while not self.stop.is_set():
            cap = self.opener(cam.source)
            if cap is None or not cap.isOpened():
                log.warning("%s: can't open %s. Trying again in %.0f s.", cam.name, redact(cam.source), backoff)
                self.stop.wait(backoff)
                backoff = min(backoff * 2, 60)
                continue
            log.info("%s: connected to %s", cam.name, redact(cam.source))
            backoff = 2.0
            try:
                if self._loop(cap, smoother) == "stop":
                    return
            finally:
                cap.release()
            if not self.stop.is_set():
                log.warning("%s: stream dropped. Reconnecting.", cam.name)
                self.stop.wait(2)

    def _loop(self, cap, smoother: Smoother) -> Optional[str]:
        cam, cfg = self.camera, self.cfg
        video_file = is_video_file(cam.source)
        frame_gap = 0.0
        if video_file:
            fps = 0.0
            try:
                import cv2

                fps = float(cap.get(cv2.CAP_PROP_FPS) or 0)
            except Exception:  # noqa: BLE001 - a fake capture in tests, or no cv2
                fps = 0.0
            frame_gap = 1.0 / fps if 1 <= fps <= 120 else 1.0 / 25
        next_at = 0.0
        while not self.stop.is_set():
            ok, frame = cap.read()  # keep reading so the newest frame is always next
            if not ok or frame is None:
                if video_file and self._rewind(cap):
                    continue  # a video file plays on a loop, like a camera that never stops
                return None
            if frame_gap:
                time.sleep(frame_gap)  # play a file at its real speed
            now = time.monotonic()
            if now < next_at:
                continue
            next_at = now + cfg.interval_seconds
            boxes = self.detector.detect(frame)
            people = smoother.add(len(boxes))
            if self.preview:
                show_preview(cam.name, frame, boxes, people)
            result = self.send(cfg.server, cam.key, people)
            if result == SendResult.OK:
                self.sent += 1
                log.info("%s: %d %s", cam.name, people, "person" if people == 1 else "people")
                if self.max_counts and self.sent >= self.max_counts:
                    return "stop"
            elif result == SendResult.BAD_KEY:
                # The key was replaced (another counter registered, or an admin made a new one).
                cam.key = ""
                if not cfg.agent_token:
                    log.error("%s: Live Campus refused the camera key. Copy the current key from Admin > Places.", cam.name)
                    return "stop"
                log.warning("%s: camera key no longer valid; registering again.", cam.name)
                if not self.ensure_key():
                    return "stop"
            elif result == SendResult.SLOW_DOWN:
                log.warning("%s: sending too often; waiting a minute.", cam.name)
                self.stop.wait(60)
            else:
                log.warning("%s: couldn't reach Live Campus at %s. Will keep trying.", cam.name, cfg.server)
        return None

    @staticmethod
    def _rewind(cap) -> bool:
        try:
            import cv2

            return bool(cap.set(cv2.CAP_PROP_POS_FRAMES, 0))
        except Exception:  # noqa: BLE001
            return False


def show_preview(name: str, frame, boxes, people: int) -> None:
    """A local window only. Nothing is saved or sent."""
    import cv2

    view = frame.copy()
    for x1, y1, x2, y2 in boxes:
        cv2.rectangle(view, (x1, y1), (x2, y2), (255, 120, 47), 2)
    cv2.putText(view, f"{name}: {people}", (12, 32), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 255), 2)
    cv2.imshow(f"Live Campus preview - {name}", view)
    cv2.waitKey(1)


def count_once(cfg: Config, detector) -> int:
    """Counts one frame from each camera and prints it. Sends nothing. Returns how many cameras failed."""
    failures = 0
    for cam in cfg.cameras:
        cap = open_source(cam.source)
        ok, frame = (cap.read() if cap.isOpened() else (False, None))
        cap.release()
        if not ok:
            print(f"{cam.name}: can't read a frame from {redact(cam.source)}")
            failures += 1
            continue
        print(f"{cam.name}: {len(detector.detect(frame))} people in this frame")
    return failures


def main(argv: Optional[list[str]] = None) -> int:
    p = argparse.ArgumentParser(description="Count people on CCTV and send the counts to Live Campus.")
    p.add_argument("--config", type=Path, default=Path(os.environ.get("LIVECAMPUS_CAMERAS", DEFAULT_CONFIG)))
    p.add_argument("--demo", action="store_true", help="count people in a public sample video instead of CCTV")
    p.add_argument("--once", action="store_true", help="count one frame per camera, print it and send nothing")
    p.add_argument("--preview", action="store_true", help="show a local window with the detected people")
    p.add_argument("--max-counts", type=int, default=0, help="stop after sending this many counts per camera")
    args = p.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")

    try:
        if args.demo:
            download_sample()
            cfg = demo_config(args.config)
        else:
            cfg = load_config(args.config)
    except (ConfigError, urllib.error.URLError, OSError) as e:
        print(f"Settings problem: {e}", file=sys.stderr)
        return 2

    log.info("Loading the person detector (%s). The first run downloads it.", cfg.model)
    detector = YoloPersonDetector(cfg.model, cfg.confidence)

    if args.once:
        return 1 if count_once(cfg, detector) else 0

    workers = [Worker(c, cfg, detector, preview=args.preview, max_counts=max(0, args.max_counts)) for c in cfg.cameras]
    threads = [threading.Thread(target=w.run, name=w.camera.name, daemon=True) for w in workers]
    for t in threads:
        t.start()
    log.info("Counting %d camera(s) every %.0f s. Press Ctrl+C to stop.", len(workers), cfg.interval_seconds)
    try:
        while any(t.is_alive() for t in threads):
            time.sleep(0.5)
    except KeyboardInterrupt:
        log.info("Stopping.")
        for w in workers:
            w.stop.set()
        return 0
    # With --max-counts, success means every camera sent its counts.
    if args.max_counts:
        return 0 if all(w.sent >= args.max_counts for w in workers) else 1
    # Otherwise the cameras only stop by themselves when Live Campus refused them.
    log.error("Every camera stopped. Fix the problem above and start the counter again.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
