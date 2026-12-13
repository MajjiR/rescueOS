"""The dashboard, and the same data for other programs over HTTP.

    GET  /api/state              everything, once
    GET  /api/events             everything, live (Server-Sent Events, named as in engine.py)
    GET  /api/presets            walkie-talkie presets
    POST /api/settings           change channels, band, gain, vocabulary or stt; send only what changes
    POST /api/radios             {"id", "name"} to name a handset, {"id", "forget": true} to remove it
    POST /api/transcribe         {"id"} to try a clip again
    GET  /clips/<id>.wav         audio; <id>.clean.wav is the cleaned version

client.py wraps this for Python. From another computer every request needs the access key,
as "Authorization: Bearer <key>". A browser opens /?key=<key> once and is then remembered.
On this computer, the pages of the command centre it is connected to may use it as well.
"""

from __future__ import annotations

import json
import queue
import secrets
import threading
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from .engine import RadioEngine
from .radio.channels import SAMPLE_RATES, Settings, load_presets

WEB = Path(__file__).parent / "web"
PAGES = {"/": "index.html", "/app.js": "app.js", "/app.css": "app.css", "/inter.woff2": "inter.woff2"}
EVENTS = ("status", "frame", "words", "clip", "radios", "settings", "rescue")
LOCAL = ("127.0.0.1", "localhost", "::1")


def _same_site(a: str, b: str) -> bool:
    """Same scheme, host and port. This computer has several names."""
    def site(url: str) -> tuple:
        u = urlsplit(url)
        return u.scheme, "localhost" if u.hostname in LOCAL else u.hostname, u.port or {"http": 80, "https": 443}.get(u.scheme)

    try:
        return bool(b) and site(a) == site(b)
    except ValueError:  # a port that is not a number
        return False


class Dashboard:
    def __init__(self, engine: RadioEngine, host: str = "127.0.0.1", port: int = 8730, save_to: Path | None = None, key: str = "") -> None:
        """`save_to` keeps changes made in the dashboard for the next start.
        `key` is what other computers need; without one, only this computer can connect."""
        if host not in LOCAL and not key:
            raise ValueError("set a key before letting other computers connect")
        self.key = key
        self.engine = engine
        self.save_to = save_to
        self.presets = load_presets()
        self.viewers: set[queue.Queue] = set()
        self.lock = threading.Lock()
        for event in EVENTS:
            engine.on(event, lambda data, event=event: self._send(event, data))
        handler = type("Handler", (_Handler,), {"app": self})
        self.http = ThreadingHTTPServer((host, port), handler)
        self.http.daemon_threads = True
        self.url = f"http://{'127.0.0.1' if host in LOCAL else host}:{self.http.server_port}"

    def start(self) -> None:
        threading.Thread(target=self.http.serve_forever, name="dashboard", daemon=True).start()

    def stop(self) -> None:
        self.http.shutdown()
        self.http.server_close()

    def _send(self, event: str, data: dict) -> None:
        message = f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n".encode()
        with self.lock:
            viewers = list(self.viewers)
        for q in viewers:
            try:
                q.put_nowait(message)
            except queue.Full:
                pass  # a stalled browser tab misses frames; it catches up from /api/state

    def change(self, patch: dict) -> dict:
        settings = Settings.from_dict({**self.engine.settings.to_dict(), **patch})
        settings.tuning()  # raises if it cannot work, before anything changes
        self.engine.configure(settings)
        if self.save_to:
            self.save_to.parent.mkdir(parents=True, exist_ok=True)
            self.save_to.write_text(json.dumps(settings.to_dict(), ensure_ascii=False, indent=2), encoding="utf-8")
        self._send("settings", settings.to_dict())
        return settings.to_dict()


class _Handler(BaseHTTPRequestHandler):
    app: Dashboard
    protocol_version = "HTTP/1.1"

    def log_message(self, *_) -> None:
        pass

    def _allowed(self) -> bool:
        # checking the name as well stops another website from using the visitor's browser to get in
        host = urlsplit(f"//{self.headers.get('Host', '')}").hostname
        if self.client_address[0] in LOCAL and host in LOCAL:
            return True
        try:
            cookie = SimpleCookie(self.headers.get("Cookie", "")).get("ear_key")
        except CookieError:
            cookie = None
        given = self.headers.get("Authorization", "").removeprefix("Bearer ").strip() or (cookie.value if cookie else "")
        if self.app.key and secrets.compare_digest(given.encode(), self.app.key.encode()):
            return True
        self._json({"error": "an access key is needed; the listener shows it when it starts"}, 401)
        return False

    def _site_headers(self) -> None:
        """Lets the pages of the connected command centre read the answer, and no other website."""
        origin = self.headers.get("Origin", "")
        if origin and _same_site(origin, self.app.engine.settings.rescue_url):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Vary", "Origin")

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._site_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _signing_in(self) -> bool:
        """/?key=... remembers the key in a cookie and takes it out of the address bar."""
        url = urlsplit(self.path)
        given = parse_qs(url.query).get("key", [""])[0]
        if url.path != "/" or not self.app.key or not secrets.compare_digest(given.encode(), self.app.key.encode()):
            return False
        self.send_response(303)
        self.send_header("Location", "/")
        self.send_header("Set-Cookie", f"ear_key={self.app.key}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000")
        self.send_header("Content-Length", "0")
        self.end_headers()
        return True

    def _reply(self, body: bytes, kind: str, status: int = 200) -> None:
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._site_headers()
        self.end_headers()
        self.wfile.write(body)

    def _json(self, data, status: int = 200) -> None:
        self._reply(json.dumps(data, ensure_ascii=False).encode(), "application/json; charset=utf-8", status)

    def do_GET(self) -> None:
        if self._signing_in() or not self._allowed():
            return
        path = unquote(urlsplit(self.path).path)
        if path in PAGES:
            file = WEB / PAGES[path]
            kinds = {".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2"}
            self._reply(file.read_bytes(), kinds.get(file.suffix, "text/html; charset=utf-8"))
        elif path == "/api/state":
            self._json(self.app.engine.state())
        elif path == "/api/presets":
            self._json({"presets": self.app.presets, "rates": SAMPLE_RATES})
        elif path == "/api/events":
            self._events()
        elif path.startswith("/clips/") and path.endswith(".wav"):
            root = self.app.engine.clips.resolve()
            file = (root / path.removeprefix("/clips/")).resolve()
            if file.is_relative_to(root) and file.is_file():
                self._reply(file.read_bytes(), "audio/wav")
            else:
                self._json({"error": "no such clip"}, 404)
        else:
            self._json({"error": "not found"}, 404)

    def _events(self) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self._site_headers()
        self.send_header("Connection", "close")
        self.end_headers()
        q: queue.Queue[bytes] = queue.Queue(maxsize=64)
        with self.app.lock:
            self.app.viewers.add(q)
        try:
            while True:
                try:
                    self.wfile.write(q.get(timeout=10))
                except queue.Empty:
                    self.wfile.write(b": still here\n\n")
        except OSError:
            pass  # the tab was closed
        finally:
            with self.app.lock:
                self.app.viewers.discard(q)
            self.close_connection = True

    def do_POST(self) -> None:
        length = self.headers.get("Content-Length", "")
        if not length.isdigit() or int(length) > 200_000:
            self.close_connection = True
            return self._json({"error": "too large, or no Content-Length"}, 413)
        raw = self.rfile.read(int(length))  # read even if refused, or the browser sees a broken connection
        if not self._allowed():
            return
        # browsers may not send JSON to another site without asking first, so this blocks forged requests
        if self.headers.get_content_type() != "application/json":
            return self._json({"error": "send application/json"}, 415)
        try:
            body = json.loads(raw)
            if not isinstance(body, dict):
                raise ValueError("send a JSON object")
            result = self._post(self.path, body)
        except (TypeError, ValueError, KeyError) as exc:
            return self._json({"error": str(exc)}, 400)
        self._json(result if result is not None else {"error": "not found"}, 200 if result is not None else 404)

    def _post(self, path: str, body: dict) -> dict | None:
        engine = self.app.engine
        if path == "/api/settings":
            return self.app.change(body)
        if path == "/api/radios":
            radios = engine.radios
            done = radios.forget(str(body["id"])) if body.get("forget") else radios.rename(str(body["id"]), str(body["name"]))
            listed = {"radios": radios.as_list()}
            self.app._send("radios", listed)
            return listed if done else None
        if path == "/api/transcribe":
            clip = next((c for c in engine.recent if c["id"] == body["id"]), None)
            return engine.transcribe(engine.clips / f"{clip['id']}.json") if clip and clip.get("cleanAudio") else None
        return None
