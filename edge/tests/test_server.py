import json
import urllib.error
import urllib.request

import pytest

from edge import RadioEngine, Transcriber, load_settings
from edge.server import Dashboard


@pytest.fixture
def app(tmp_path):
    engine = RadioEngine(load_settings(), tmp_path / "clips", Transcriber("off"))
    dashboard = Dashboard(engine, port=0, save_to=tmp_path / "settings.json")
    dashboard.start()
    yield dashboard
    dashboard.stop()


def call(app, path, body=None, **headers):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(app.url + path, data, {"Content-Type": "application/json", **headers})
    try:
        with urllib.request.urlopen(request, timeout=5) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read()


def test_pages_and_state(app):
    assert b"RescueOS" in call(app, "/")[1]
    state = json.loads(call(app, "/api/state")[1])
    assert state["settings"]["channels"][0]["freq_mhz"] == 462.125


def test_changing_settings_is_checked_and_saved(app, tmp_path):
    assert call(app, "/api/settings", {"gain_db": 20})[0] == 200
    assert app.engine.settings.gain_db == 20
    assert json.loads((tmp_path / "settings.json").read_text())["gain_db"] == 20
    status, body = call(app, "/api/settings", {"channels": [{"freq_mhz": 5}]})
    assert status == 400 and b"outside" in body
    assert app.engine.settings.channels[0].freq_hz == 462_125_000


def test_live_events(app):
    with urllib.request.urlopen(app.url + "/api/events", timeout=5) as r:
        while not app.viewers:
            pass
        app.engine._emit("words", {"text": "ಡೆಕ್ ಬಿ"})
        assert r.readline() == b"event: words\n"
        assert json.loads(r.readline().decode().removeprefix("data: "))["text"] == "ಡೆಕ್ ಬಿ"


def test_other_websites_cannot_use_it(app):
    assert call(app, "/api/state", Host="evil.example")[0] == 401
    assert call(app, "/api/settings", {"gain_db": 1}, **{"Content-Type": "text/plain"})[0] == 415


def test_only_the_connected_command_centre_may_read_it(app):
    def allowed(origin):
        request = urllib.request.Request(app.url + "/api/settings", method="OPTIONS", headers={"Origin": origin})
        with urllib.request.urlopen(request, timeout=5) as r:
            return r.headers["Access-Control-Allow-Origin"]

    assert allowed("http://localhost:3000") is None  # not connected to anything yet
    call(app, "/api/settings", {"rescue_url": "http://localhost:3000", "rescue_code": "AB12"})
    assert allowed("http://localhost:3000") == "http://localhost:3000"
    assert allowed("http://127.0.0.1:3000") == "http://127.0.0.1:3000"
    for other in ("http://localhost:4000", "https://localhost:3000", "http://localhost.evil.example:3000", "null", "http://x:y"):
        assert allowed(other) is None


def test_other_computers_need_the_key(app):
    app.key = "secret"
    elsewhere = {"Host": "192.168.1.20:8730"}
    assert call(app, "/api/state", **elsewhere)[0] == 401
    assert call(app, "/api/state", Authorization="Bearer wrong", **elsewhere)[0] == 401
    assert call(app, "/api/state", Authorization="Bearer secret", **elsewhere)[0] == 200
    assert call(app, "/api/state", Cookie="ear_key=secret", **elsewhere)[0] == 200
    assert call(app, "/?key=wrong", **elsewhere)[0] == 401


def test_it_is_never_shared_without_a_key(app):
    with pytest.raises(ValueError, match="key"):
        Dashboard(app.engine, "0.0.0.0", port=0)


def test_only_clips_can_be_downloaded(app, tmp_path):
    (tmp_path / "secret.wav").write_bytes(b"x")
    assert call(app, "/clips/../secret.wav")[0] == 404
    assert call(app, "/clips/%2e%2e/secret.wav")[0] == 404
