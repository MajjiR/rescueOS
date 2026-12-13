"""Sends what the radio hears to an operation in the RescueOS command centre.

    from edge import RadioEngine, connect, load_settings

    engine = RadioEngine(load_settings())
    connect(engine, "http://localhost:3000", "E3BR")  # the code shown in the command centre
    engine.run()

The command centre shows who is talking, and files each message for an officer to review.
When it cannot be reached, messages wait here and are sent later.
"""

from __future__ import annotations

import json
import threading
import time
import urllib.error
import urllib.request
import uuid
from dataclasses import replace
from datetime import datetime
from pathlib import Path

HEARTBEAT_SEC = 5.0  # the command centre forgets a listener after 15 seconds
RETRY_SEC = 5.0


class RescueError(Exception):
    """The command centre cannot be reached, or the operation is gone. Trying later may work."""


class Refused(Exception):
    """The command centre does not want this one message. Trying again will not help."""


class RescueOS:
    """The command centre's radio API, for one operation."""

    def __init__(self, url: str, code: str) -> None:
        self.url = f"{url.rstrip('/')}/api/radio/{code.strip().upper()}"

    def send(self, id: str, audio: bytes, text: str, lang: str | None, source: str) -> dict:
        """File one recording and its words. Sending the same id again is safe."""
        mark = uuid.uuid4().hex
        fields = {"id": id, "text": text, "textLang": lang or "", "source": source}
        body = b"".join(
            f'--{mark}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items()
        )
        body += f'--{mark}\r\nContent-Disposition: form-data; name="file"; filename="clip.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode()
        return self._call("POST", body + audio + f"\r\n--{mark}--\r\n".encode(), f"multipart/form-data; boundary={mark}")

    def live(self, channels: list[dict]) -> dict:
        """Say which channels are being heard, and who is talking."""
        return self._call("PUT", json.dumps({"channels": channels}).encode(), "application/json")

    def _call(self, method: str, body: bytes, kind: str) -> dict:
        request = urllib.request.Request(self.url, body, {"Content-Type": kind}, method=method)
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                return json.load(response)
        except urllib.error.HTTPError as exc:
            try:
                why = str(json.load(exc)["error"])
            except (ValueError, KeyError, TypeError):
                why = f"answered {exc.code}"
            if exc.code in (400, 413, 415):
                raise Refused(why) from exc
            raise RescueError(why) from exc
        except (OSError, ValueError) as exc:
            raise RescueError("RescueOS cannot be reached") from exc


def connect(engine, url: str, code: str) -> None:
    """Send everything heard from now on to this operation."""
    engine.configure(replace(engine.settings, rescue_url=url, rescue_code=code))


class Link:
    """Keeps an engine connected to the operation named in its settings. The engine runs this."""

    def __init__(self, engine) -> None:
        self.engine = engine
        self.status = {"state": "off", "message": ""}
        self._live: dict[str, dict] = {}
        self._words: dict[str, str] = {}
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        engine.on("frame", self._frame)
        engine.on("words", lambda w: self._words.update({w["channel"]: w["text"]}))

    def start(self) -> None:
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name="rescue", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=15)
        if self.engine.settings.rescue_code:
            try:
                self._send_waiting(self._target())  # the last words before closing
            except RescueError:
                pass  # they are sent on the next start

    def _frame(self, frame: dict) -> None:
        self._live = {c["id"]: c for c in frame["channels"]}
        for c in frame["channels"]:
            if not c["seconds"]:
                self._words.pop(c["id"], None)

    def _set(self, state: str, message: str = "") -> None:
        status = {"state": state, "message": message}
        if status != self.status:
            self.status = status
            self.engine._emit("rescue", status)

    def _target(self) -> RescueOS:
        return RescueOS(self.engine.settings.rescue_url, self.engine.settings.rescue_code)

    def _channels(self) -> list[dict]:
        said = []
        for c in list(self.engine.heard):
            now = self._live.get(c.id, {})
            talking = bool(now.get("seconds")) and now.get("sure", True) and not now.get("echo")
            said.append({
                "name": c.name, "freqMhz": c.freq_hz / 1e6, "talking": talking,
                "radio": now.get("radio") if talking else None, "words": self._words.get(c.id) if talking else None,
            })
        return said

    def _run(self) -> None:
        told, told_at, target = None, 0.0, None
        while not self._stop.wait(0.5):
            settings = self.engine.settings
            if not settings.rescue_code:
                self._set("off")
                told = None
                continue
            try:
                channels, now = self._channels(), time.monotonic()
                key = (settings.rescue_url, settings.rescue_code)
                if channels != told or key != target or now - told_at > HEARTBEAT_SEC:
                    self._target().live(channels)
                    told, told_at, target = channels, now, key
                self._send_waiting(self._target())
                self._set("connected")
            except RescueError as exc:
                self._set("waiting", str(exc))
                told = None
                self._stop.wait(RETRY_SEC)
            except Exception as exc:  # whatever happens here, keep trying
                self._set("waiting", f"unexpected problem: {exc!r}")
                self._stop.wait(RETRY_SEC)

    def _send_waiting(self, target: RescueOS) -> None:
        settings = self.engine.settings
        since = datetime.fromisoformat(settings.rescue_since)
        for clip in reversed(list(self.engine.recent)):  # oldest first
            if not clip.get("text") or "sendError" in clip or clip.get("sentTo") == settings.rescue_code:
                continue
            if datetime.fromisoformat(clip["startedAt"]) < since:
                continue  # said before this operation was connected
            path: Path = self.engine.clips / f"{clip['id']}.json"
            handset = self.engine.radios.name_of(clip.get("radio")) or clip.get("radioName")
            source = ", ".join(x for x in (clip["channelName"], handset) if x)
            try:
                target.send(clip["id"], path.with_name(clip["audio"]).read_bytes(), clip["text"], clip.get("textLang"), source)
                self.engine.mark(clip["id"], sentTo=settings.rescue_code)
            except Refused as exc:
                self.engine.mark(clip["id"], sendError=str(exc))
            except OSError:
                self.engine.mark(clip["id"], sendError="the recording is missing")
