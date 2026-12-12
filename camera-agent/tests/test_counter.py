import json
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import counter  # noqa: E402

KEY = "lc_cam_" + "a" * 32


def write(tmp_path, data):
    p = tmp_path / "cameras.json"
    p.write_text(json.dumps(data), encoding="utf-8")
    return p


# ---------------------------------------------------------------- settings


def test_loads_a_valid_settings_file(tmp_path):
    cfg = counter.load_config(write(tmp_path, {
        "server": "http://localhost:8090/",
        "interval_seconds": 0.2,
        "cameras": [{"name": "Mess", "source": "0", "key": KEY}],
    }))
    assert cfg.server == "http://localhost:8090"
    assert cfg.interval_seconds == 1.0  # never faster than once a second
    assert cfg.cameras[0].name == "Mess"


def test_the_example_file_is_refused_until_filled_in():
    example = Path(counter.__file__).with_name("cameras.example.json")
    with pytest.raises(counter.ConfigError, match="source"):
        counter.load_config(example)


@pytest.mark.parametrize("camera, message", [
    ({"name": "A", "source": "", "key": KEY}, "source"),
    ({"name": "A", "source": "rtsp://x/1", "key": "not-a-key"}, "key"),
    ({"name": "A", "source": "rtsp://x/1", "key": "PASTE the camera key"}, "key"),
])
def test_explains_what_is_missing(tmp_path, camera, message):
    with pytest.raises(counter.ConfigError, match=message):
        counter.load_config(write(tmp_path, {"server": "http://localhost:8090", "cameras": [camera]}))


def test_missing_file_says_how_to_create_it(tmp_path):
    with pytest.raises(counter.ConfigError, match="cameras.example.json"):
        counter.load_config(tmp_path / "nope.json")


def test_stream_passwords_are_hidden_in_logs():
    assert counter.redact("rtsp://admin:s3cret@10.0.0.5:554/s1") == "rtsp://***@10.0.0.5:554/s1"
    assert counter.redact("0") == "0"


# ---------------------------------------------------------------- counting


def test_smoother_ignores_a_single_odd_frame():
    s = counter.Smoother(3)
    assert s.add(10) == 10
    assert s.add(10) == 10
    assert s.add(0) == 10  # one missed detection doesn't drop the count to 0
    assert s.add(12) == 10
    assert s.add(12) == 12


# ---------------------------------------------------------------- sending


class _Server:
    def __init__(self, status):
        self.received = []
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                length = int(self.headers["Content-Length"])
                outer.received.append((self.path, self.headers["X-Camera-Key"], json.loads(self.rfile.read(length))))
                self.send_response(status)
                self.end_headers()

            def log_message(self, *args):
                pass

        self.httpd = HTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.httpd.server_port}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def close(self):
        self.httpd.shutdown()


@pytest.mark.parametrize("status, expected", [
    (200, counter.SendResult.OK),
    (401, counter.SendResult.BAD_KEY),
    (429, counter.SendResult.SLOW_DOWN),
    (500, counter.SendResult.FAILED),
])
def test_sends_only_the_count_with_the_key(status, expected):
    server = _Server(status)
    try:
        assert counter.send_count(server.url, KEY, 7) == expected
        assert server.received == [("/api/camera/count", KEY, {"people": 7})]
    finally:
        server.close()


def test_an_unreachable_server_is_a_failure_not_a_crash():
    assert counter.send_count("http://127.0.0.1:9", KEY, 1, timeout=1) == counter.SendResult.FAILED


# ---------------------------------------------------------------- the camera loop


class FakeCapture:
    def __init__(self, frames):
        self.frames = list(frames)
        self.released = False

    def isOpened(self):
        return True

    def read(self):
        if not self.frames:
            return False, None
        return True, self.frames.pop(0)

    def release(self):
        self.released = True


class FakeDetector:
    """Each "frame" is just the number of people in it."""

    def detect(self, frame):
        return [(0, 0, 1, 1)] * frame


def make_worker(frames, results, interval=0.0):
    cfg = counter.Config(server="http://test", cameras=[], interval_seconds=interval, smoothing=1)
    sent = []
    capture = FakeCapture(frames)

    def send(server, key, people):
        sent.append(people)
        return results.pop(0) if results else counter.SendResult.OK

    w = counter.Worker(counter.Camera("Mess", "0", KEY), cfg, FakeDetector(), send=send, opener=lambda s: capture)
    return w, sent, capture


def test_counts_each_frame_and_sends_it():
    w, sent, capture = make_worker([3, 5, 2], [])
    assert w._loop(capture, counter.Smoother(1)) is None  # stream ended
    assert sent == [3, 5, 2]


def test_a_refused_key_stops_that_camera():
    w, sent, capture = make_worker([3, 5, 2], [counter.SendResult.BAD_KEY])
    w.run()
    assert sent == [3]
    assert capture.released


def test_frames_between_counts_are_read_but_not_sent():
    w, sent, capture = make_worker([1, 2, 3, 4], [], interval=60)
    w._loop(capture, counter.Smoother(1))
    assert sent == [1]
    assert capture.frames == []
