"""The listener talking to RescueOS, and other programs talking to the listener."""

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from edge import Channel, Ear, EarError, RadioEngine, Settings, Transcriber, connect
from edge.clips import read_meta, write_meta, write_wav
from edge.server import Dashboard

A = Channel("a", "Medical", 446.05e6)


class Silence:
    """A dongle that hears nothing."""

    dropped = 0

    def __iter__(self):
        while True:
            time.sleep(0.05)
            yield from ()
            return

    def close(self):
        pass


@pytest.fixture
def centre():
    """Stands in for the RescueOS command centre."""

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def _answer(self):
            body = self.rfile.read(int(self.headers["Content-Length"]))
            if server.code != 200:
                status, out = server.code, {"error": "No rescue operation with this code"}
            else:
                status, out = 200, {}
                (server.live if self.command == "PUT" else server.messages).append((self.path, body))
            data = json.dumps(out).encode()
            self.send_response(status)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        do_POST = do_PUT = _answer

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.code, server.live, server.messages = 200, [], []
    server.url = f"http://127.0.0.1:{server.server_port}"
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server
    server.shutdown()


@pytest.fixture
def engine(tmp_path):
    engine = RadioEngine(Settings([A], rate=256_000, centre_hz=446e6), tmp_path, Transcriber("off"), source=lambda *_: Silence())
    yield engine
    engine.stop()


def say(engine, name, text, at="2099-01-01T10:00:00+05:30"):
    folder = engine.clips / "2099-01-01" / "ch"
    folder.mkdir(parents=True, exist_ok=True)
    write_wav(folder / f"{name}.wav", [0.0] * 160, 16_000)
    meta = {"status": "transcribed", "audio": f"{name}.wav", "channelName": "Medical", "radioName": "Radio 1", "startedAt": at, "text": text, "textLang": "mr"}
    write_meta(folder / f"{name}.json", meta)
    engine._update(folder / f"{name}.json", meta)


def wait(check, seconds=5):
    until = time.monotonic() + seconds
    while not check():
        assert time.monotonic() < until, "nothing happened"
        time.sleep(0.02)


def test_messages_reach_the_command_centre_once(engine, centre):
    say(engine, "old", "said before", at="2020-01-01T10:00:00+05:30")
    connect(engine, centre.url, "e3br")
    engine.link.start()
    say(engine, "new", "ॲम्बुलन्स हवे आहे")
    wait(lambda: centre.messages)
    time.sleep(1.2)
    ((path, body),) = centre.messages  # not the old one, and not twice
    assert path == "/api/radio/E3BR"
    assert "ॲम्बुलन्स हवे आहे".encode() in body and b"Medical, Radio 1" in body and b"RIFF" in body
    assert read_meta(engine.clips / "2099-01-01" / "ch" / "new.json")["sentTo"].upper() == "E3BR"
    assert engine.link.status["state"] == "connected"


def test_messages_wait_until_the_command_centre_is_back(engine, centre, monkeypatch):
    monkeypatch.setattr("edge.rescue.RETRY_SEC", 0.1)
    centre.code = 404
    connect(engine, centre.url, "E3BR")
    engine.link.start()
    say(engine, "1", "first")
    wait(lambda: engine.link.status["state"] == "waiting")
    assert "No rescue operation" in engine.link.status["message"]
    say(engine, "2", "second")
    centre.code = 200
    wait(lambda: len(centre.messages) == 2)
    assert [b"first" in body for _, body in centre.messages] == [True, False]  # in the order they were said


def test_a_refused_message_does_not_block_the_next(engine, centre):
    centre.code = 415
    say(engine, "1", "bad")
    connect(engine, centre.url, "E3BR")
    engine.link._send_waiting(engine.link._target())
    centre.code = 200
    say(engine, "2", "good")
    engine.link._send_waiting(engine.link._target())
    assert len(centre.messages) == 1 and b"good" in centre.messages[0][1]


def test_the_command_centre_sees_who_is_talking(engine, centre):
    engine.heard = [A]
    connect(engine, centre.url, "E3BR")
    engine.link.start()
    engine._emit("words", {"channel": "a", "text": "we need"})
    engine._emit("frame", {"channels": [{"id": "a", "talking": True, "seconds": 2.0, "radio": "Harshal"}]})
    wait(lambda: any(b'"talking": true' in body for _, body in centre.live))
    said = json.loads(centre.live[-1][1])["channels"]
    assert said == [{"name": "Medical", "freqMhz": 446.05, "talking": True, "radio": "Harshal", "words": "we need"}]


@pytest.mark.parametrize("bad", [{"rescue_url": "localhost", "rescue_code": "E3BR"}, {"rescue_url": "http://x", "rescue_code": "../ops"}])
def test_a_wrong_address_or_code_is_refused(bad):
    with pytest.raises(ValueError):
        Settings.from_dict({"channels": [{"freq_mhz": 446}], **bad})


def test_another_program_gets_messages_and_can_name_things(engine):
    dashboard = Dashboard(engine, port=0)
    dashboard.start()
    try:
        ear = Ear(dashboard.url)
        engine.heard = [A]
        say(engine, "old", "already said")
        assert [m["text"] for m in ear.recent()] == ["already said"]

        got = []
        threading.Thread(target=lambda: got.extend([next(stream), next(stream)]), daemon=True).start() if (stream := ear.messages()) else None
        wait(lambda: dashboard.viewers)
        say(engine, "1", "one")
        say(engine, "2", "two")
        wait(lambda: len(got) == 2)
        assert [m["text"] for m in got] == ["one", "two"]
        assert ear.audio(got[0])[:4] == b"RIFF"

        ear.rename_channel("a", "Gate A")
        assert [c["name"] for c in ear.channels()] == ["Gate A"]
        with pytest.raises(EarError, match="no channel"):
            ear.rename_channel("zz", "x")
    finally:
        dashboard.stop()


def test_a_missing_listener_is_explained():
    with pytest.raises(EarError, match="Is it running"):
        Ear("http://127.0.0.1:9").state()


def test_the_client_does_not_load_signal_processing():
    import subprocess
    import sys

    code = "import sys; from edge import Ear; sys.exit('numpy' in sys.modules)"
    assert subprocess.run([sys.executable, "-c", code]).returncode == 0
