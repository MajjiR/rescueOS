"""Use a running listener from another program, on this computer or another one.

    from edge import Ear

    ear = Ear()                                     # this computer
    ear = Ear("http://192.168.1.20:8730", key="...")  # another one; it prints its key at start

    for message in ear.messages():                  # waits for new messages, for ever
        print(message["channelName"], message.get("radioName"), message["text"])

No dongle is needed here, and several programs can connect at once.
"""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Iterator


class EarError(Exception):
    pass


class Ear:
    def __init__(self, url: str = "http://127.0.0.1:8730", key: str | None = None) -> None:
        self.url = url.rstrip("/")
        self._headers = {"Authorization": f"Bearer {key}"} if key else {}

    # ---------- reading ----------

    def state(self) -> dict:
        """Everything at once: settings, channels, handsets, recent messages, connection."""
        return self._json("/api/state")

    def channels(self) -> list[dict]:
        """The channels being listened to right now."""
        state = self.state()
        return [c for c in state["settings"]["channels"] if c["id"] in state["heard"]]

    def recent(self) -> list[dict]:
        """Messages already transcribed, newest first."""
        return [c for c in self.state()["clips"] if c.get("text")]

    def messages(self) -> Iterator[dict]:
        """New messages as they are transcribed. Reconnects by itself; nothing is repeated."""
        seen = {c["id"] for c in self.recent()}
        while True:
            try:
                for event, data in self.events():
                    # after a lost connection, "open" is the moment to pick up what was missed
                    found = reversed(self.recent()) if event == "open" else [data] if event == "clip" else []
                    for clip in found:
                        if clip.get("text") and clip["id"] not in seen:
                            seen.add(clip["id"])
                            yield clip
            except EarError:
                time.sleep(2.0)

    def events(self) -> Iterator[tuple[str, dict]]:
        """Everything live, as (event, data): "open" first, then the events listed in engine.py.
        Raises EarError when the connection is lost."""
        with self._open("/api/events", timeout=30) as response:
            yield "open", {}
            event = ""
            try:
                for raw in response:
                    line = raw.decode().rstrip("\n")
                    if line.startswith("event: "):
                        event = line[7:]
                    elif line.startswith("data: "):
                        yield event, json.loads(line[6:])
            except OSError as exc:
                raise EarError("the connection to the listener was lost") from exc
        raise EarError("the listener has stopped")

    def audio(self, message: dict) -> bytes:
        """The recording of a message, as a WAV file."""
        folder = message["id"].rpartition("/")[0]
        with self._open("/clips/" + urllib.parse.quote(f"{folder}/{message['audio']}")) as response:
            return response.read()

    # ---------- changing ----------

    def rename_channel(self, channel_id: str, name: str) -> None:
        channels = self.state()["settings"]["channels"]
        if not any(c["id"] == channel_id for c in channels):
            raise EarError(f"no channel {channel_id}")
        self._json("/api/settings", {"channels": [{**c, "name": name} if c["id"] == channel_id else c for c in channels]})

    def rename_handset(self, handset_id: str, name: str) -> None:
        self._json("/api/radios", {"id": handset_id, "name": name})

    def connect(self, url: str, code: str) -> None:
        """Send what is heard to an operation in the RescueOS command centre."""
        self._json("/api/settings", {"rescue_url": url, "rescue_code": code})

    # ---------- ----------

    def _open(self, path: str, body: dict | None = None, timeout: float = 10):
        data = None if body is None else json.dumps(body).encode()
        request = urllib.request.Request(self.url + path, data, {**self._headers, "Content-Type": "application/json"})
        try:
            return urllib.request.urlopen(request, timeout=timeout)
        except urllib.error.HTTPError as exc:
            try:
                why = json.load(exc)["error"]
            except (ValueError, KeyError, TypeError):
                why = f"the listener answered {exc.code}"
            raise EarError(why) from exc
        except OSError as exc:
            raise EarError(f"no listener at {self.url}. Is it running?") from exc

    def _json(self, path: str, body: dict | None = None) -> dict:
        with self._open(path, body) as response:
            return json.load(response)
