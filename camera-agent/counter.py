"""
Live Campus camera counter.

Reads CCTV streams (RTSP or HTTP), or a local webcam, counts the people in each frame
with a YOLO person detector, and sends only the number to Live Campus.

Privacy: frames stay in memory. Nothing is written to disk or sent anywhere except the
count. Nobody is identified; the detector only finds "a person" boxes.

Usage:
    python counter.py                     # uses cameras.json next to this file
    python counter.py --config my.json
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
PLACEHOLDER_MARKERS = ("PASTE", "CHANGE_ME", "user:password@camera-ip")


# --------------------------------------------------------------------------- config


@dataclass
class Camera:
    name: str
    source: str
    key: str


@dataclass
class Config:
    server: str
    cameras: list[Camera]
    interval_seconds: float = 5.0
    confidence: float = 0.4
    model: str = "yolov8n.pt"
    smoothing: int = 3


class ConfigError(Exception):
    pass


def load_config(path: Path) -> Config:
    if not path.exists():
        raise ConfigError(
            f"No settings file at {path}. Copy cameras.example.json to cameras.json and fill it in."
        )
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise ConfigError(f"{path.name} isn't valid JSON: {e}") from e

    server = str(raw.get("server", "")).rstrip("/")
    if not server.startswith(("http://", "https://")):
        raise ConfigError('"server" must be the Live Campus address, e.g. "http://localhost:8090".')

    cams = []
    for i, c in enumerate(raw.get("cameras") or [], start=1):
        name = str(c.get("name") or f"camera {i}")
        source = str(c.get("source", "")).strip()
        key = str(c.get("key", "")).strip()
        if not source or any(m in source for m in PLACEHOLDER_MARKERS):
            raise ConfigError(f'Camera "{name}": set "source" to its stream address, or "0" for this computer\'s webcam.')
        if not key.startswith("lc_cam_") or any(m in key for m in PLACEHOLDER_MARKERS):
            raise ConfigError(f'Camera "{name}": set "key" to the camera key from Live Campus > Admin > Places.')
        cams.append(Camera(name=name, source=source, key=key))
    if not cams:
        raise ConfigError('Add at least one camera to "cameras".')

    cfg = Config(server=server, cameras=cams)
    cfg.interval_seconds = max(1.0, float(raw.get("interval_seconds", cfg.interval_seconds)))
    cfg.confidence = min(0.95, max(0.05, float(raw.get("confidence", cfg.confidence))))
    cfg.model = str(raw.get("model", cfg.model))
    cfg.smoothing = max(1, int(raw.get("smoothing", cfg.smoothing)))
    return cfg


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


# --------------------------------------------------------------------------- sending


class SendResult:
    OK = "ok"
    BAD_KEY = "bad_key"
    SLOW_DOWN = "slow_down"
    FAILED = "failed"


def send_count(server: str, key: str, people: int, timeout: float = 10.0) -> str:
    body = json.dumps({"people": int(people)}).encode("utf-8")
    req = urllib.request.Request(
        f"{server}/api/camera/count",
        data=body,
        method="POST",
        headers={"Content-Type": "application/json", "X-Camera-Key": key},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return SendResult.OK if 200 <= res.status < 300 else SendResult.FAILED
    except urllib.error.HTTPError as e:
        if e.code == 401:
            return SendResult.BAD_KEY
        if e.code == 429:
            return SendResult.SLOW_DOWN
        return SendResult.FAILED
    except (urllib.error.URLError, TimeoutError, ConnectionError, OSError):
        return SendResult.FAILED


# --------------------------------------------------------------------------- camera loop


def open_source(source: str):
    import cv2

    target = int(source) if source.isdigit() else source
    cap = cv2.VideoCapture(target)
    # Keep only the newest frame so counts don't lag behind a busy stream.
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    return cap


@dataclass
class Worker:
    camera: Camera
    cfg: Config
    detector: object
    send: Callable[[str, str, int], str] = send_count
    opener: Callable[[str], object] = open_source
    preview: bool = False
    stop: threading.Event = field(default_factory=threading.Event)

    def run(self) -> None:
        cam, cfg = self.camera, self.cfg
        smoother = Smoother(cfg.smoothing)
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
                if self._loop(cap, smoother) == "bad_key":
                    return
            finally:
                cap.release()
            if not self.stop.is_set():
                log.warning("%s: stream dropped. Reconnecting.", cam.name)
                self.stop.wait(2)

    def _loop(self, cap, smoother: Smoother) -> Optional[str]:
        cam, cfg = self.camera, self.cfg
        next_at = 0.0
        while not self.stop.is_set():
            ok, frame = cap.read()  # keep reading so the newest frame is always next
            if not ok or frame is None:
                return None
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
                log.info("%s: %d %s", cam.name, people, "person" if people == 1 else "people")
            elif result == SendResult.BAD_KEY:
                log.error(
                    "%s: Live Campus refused the camera key. Copy the current key from Admin > Places into the settings file.",
                    cam.name,
                )
                return "bad_key"
            elif result == SendResult.SLOW_DOWN:
                log.warning("%s: sending too often; waiting a minute.", cam.name)
                self.stop.wait(60)
            else:
                log.warning("%s: couldn't reach Live Campus at %s. Will keep trying.", cam.name, cfg.server)
        return None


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
    p.add_argument("--once", action="store_true", help="count one frame per camera, print it and send nothing")
    p.add_argument("--preview", action="store_true", help="show a local window with the detected people")
    args = p.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")

    try:
        cfg = load_config(args.config)
    except ConfigError as e:
        print(f"Settings problem: {e}", file=sys.stderr)
        return 2

    log.info("Loading the person detector (%s). The first run downloads it.", cfg.model)
    detector = YoloPersonDetector(cfg.model, cfg.confidence)

    if args.once:
        return 1 if count_once(cfg, detector) else 0

    workers = [Worker(c, cfg, detector, preview=args.preview) for c in cfg.cameras]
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


if __name__ == "__main__":
    sys.exit(main())
