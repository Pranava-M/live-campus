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
    ({"name": "A", "source": "rtsp://x/1", "key": KEY, "type": "garden"}, "type"),
    ({"name": "A", "source": "rtsp://x/1", "key": KEY, "capacity": 0}, "capacity"),
    ({"name": "A", "source": "rtsp://x/1", "key": KEY, "capacity": "lots"}, "capacity"),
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
    def __init__(self, status, reply=b"", get_body=b""):
        self.received = []
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                length = int(self.headers["Content-Length"])
                key = self.headers["X-Camera-Key"] or self.headers["X-Agent-Token"]
                outer.received.append((self.path, key, json.loads(self.rfile.read(length))))
                self.send_response(status)
                self.end_headers()
                self.wfile.write(reply)

            def do_GET(self):
                self.send_response(status)
                self.end_headers()
                self.wfile.write(get_body)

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


def make_worker(frames, results, interval=0.0, key=KEY, token="", registers=None, max_counts=0):
    cfg = counter.Config(server="http://test", cameras=[], interval_seconds=interval, smoothing=1, agent_token=token)
    sent = []
    capture = FakeCapture(frames)
    register_calls = []

    def send(server, k, people):
        sent.append((k, people))
        return results.pop(0) if results else counter.SendResult.OK

    def register(server, tok, cam):
        register_calls.append(tok)
        return (registers or [(counter.SendResult.OK, "lc_cam_" + "n" * 32)]).pop(0)

    w = counter.Worker(counter.Camera("Mess", "0", key), cfg, FakeDetector(), send=send, register=register,
                       opener=lambda s: capture, max_counts=max_counts)
    w.register_calls = register_calls
    return w, sent, capture


def counts(sent):
    return [p for _, p in sent]


def test_counts_each_frame_and_sends_it():
    w, sent, capture = make_worker([3, 5, 2], [])
    assert w._loop(capture, counter.Smoother(1)) is None  # stream ended
    assert counts(sent) == [3, 5, 2]


def test_a_refused_key_stops_that_camera_when_it_cannot_register():
    w, sent, capture = make_worker([3, 5, 2], [counter.SendResult.BAD_KEY])
    w.run()
    assert counts(sent) == [3]
    assert capture.released


def test_frames_between_counts_are_read_but_not_sent():
    w, sent, capture = make_worker([1, 2, 3, 4], [], interval=60)
    w._loop(capture, counter.Smoother(1))
    assert counts(sent) == [1]
    assert capture.frames == []


def test_a_camera_without_a_key_registers_first_then_sends():
    w, sent, capture = make_worker([4, 6], [], key="", token="tok", max_counts=2)
    w.run()
    assert w.register_calls == ["tok"]
    assert sent == [("lc_cam_" + "n" * 32, 4), ("lc_cam_" + "n" * 32, 6)]


def test_registration_waits_for_a_backend_that_is_still_starting(monkeypatch):
    w, sent, capture = make_worker([4], [], key="", token="tok", max_counts=1,
                                   registers=[(counter.SendResult.FAILED, ""), (counter.SendResult.OK, KEY)])
    monkeypatch.setattr(w.stop, "wait", lambda s: False)
    w.run()
    assert len(w.register_calls) == 2
    assert sent == [(KEY, 4)]


def test_a_wrong_setup_token_stops_that_camera():
    w, sent, capture = make_worker([4], [], key="", token="bad", registers=[(counter.SendResult.BAD_KEY, "")])
    w.run()
    assert sent == []


def test_a_replaced_key_is_renewed_with_the_setup_token():
    w, sent, capture = make_worker([3, 5], [counter.SendResult.BAD_KEY], token="tok")
    w._loop(capture, counter.Smoother(1))
    assert w.register_calls == ["tok"]
    assert sent == [(KEY, 3), ("lc_cam_" + "n" * 32, 5)]


def test_max_counts_stops_the_camera():
    w, sent, capture = make_worker([1, 2, 3, 4], [], max_counts=2)
    assert w._loop(capture, counter.Smoother(1)) == "stop"
    assert counts(sent) == [1, 2]


# ---------------------------------------------------------------- setup token and demo


def test_cameras_without_keys_need_a_setup_token(tmp_path, monkeypatch):
    monkeypatch.delenv("LIVECAMPUS_AGENT_TOKEN", raising=False)
    monkeypatch.setattr(counter, "LOCAL_TOKEN_FILE", tmp_path / "missing.txt")
    data = {"server": "http://localhost:8090", "cameras": [{"name": "Mess", "type": "mess", "source": "rtsp://cam/1"}]}
    with pytest.raises(counter.ConfigError, match="setup token"):
        counter.load_config(write(tmp_path, data))

    token_file = tmp_path / "camera-agent-token.txt"
    token_file.write_text("lc_agent_from_backend\n", encoding="utf-8")
    monkeypatch.setattr(counter, "LOCAL_TOKEN_FILE", token_file)
    cfg = counter.load_config(write(tmp_path, data))
    assert cfg.agent_token == "lc_agent_from_backend"
    assert cfg.cameras[0].type == "MESS"
    assert cfg.cameras[0].key == ""

    monkeypatch.setenv("LIVECAMPUS_AGENT_TOKEN", "from-env")
    assert counter.load_config(write(tmp_path, data)).agent_token == "from-env"
    assert counter.load_config(write(tmp_path, {**data, "agent_token": "from-file"})).agent_token == "from-file"


def test_register_sends_the_place_details_and_returns_the_key():
    server = _Server(200, reply=json.dumps({"placeId": 1, "name": "Mess", "created": True, "cameraKey": KEY}).encode())
    try:
        cam = counter.Camera("Mess", "rtsp://x", type="MESS", capacity=120, location="Block A")
        assert counter.register_camera(server.url, "tok", cam) == (counter.SendResult.OK, KEY)
        assert server.received == [("/api/camera/register", "tok",
                                    {"name": "Mess", "type": "MESS", "capacity": 120, "location": "Block A"})]
    finally:
        server.close()


def test_register_reports_a_refused_token():
    server = _Server(401)
    try:
        assert counter.register_camera(server.url, "bad", counter.Camera("Mess", "0"))[0] == counter.SendResult.BAD_KEY
    finally:
        server.close()


def test_demo_uses_the_sample_video_and_the_local_token(tmp_path, monkeypatch):
    token_file = tmp_path / "camera-agent-token.txt"
    token_file.write_text("lc_agent_local", encoding="utf-8")
    monkeypatch.setattr(counter, "LOCAL_TOKEN_FILE", token_file)
    monkeypatch.delenv("LIVECAMPUS_AGENT_TOKEN", raising=False)
    cfg = counter.demo_config(tmp_path / "no-settings.json")
    assert cfg.server == "http://localhost:8090"
    assert cfg.agent_token == "lc_agent_local"
    assert cfg.cameras[0].name.startswith("Demo")
    assert cfg.cameras[0].source.endswith("vtest.avi")


def test_sample_download_saves_the_whole_file(tmp_path):
    payload = b"x" * 1_200_000
    server = _Server(200, get_body=payload)
    try:
        target = counter.download_sample(server.url + "/vtest.avi", tmp_path / "samples" / "vtest.avi")
        assert target.read_bytes() == payload
        # A second call reuses the file.
        assert counter.download_sample("http://127.0.0.1:9/never", target) == target
    finally:
        server.close()


def test_main_exits_with_an_error_when_every_camera_is_refused(tmp_path, monkeypatch):
    server = _Server(401)
    try:
        data = {"server": server.url, "agent_token": "lc_agent_wrong_token_wrong_token",
                "cameras": [{"name": "Mess", "source": "rtsp://cam/1"}]}
        monkeypatch.setattr(counter, "YoloPersonDetector", lambda model, conf: FakeDetector())
        assert counter.main(["--config", str(write(tmp_path, data))]) == 1
    finally:
        server.close()
