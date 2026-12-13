"""RescueOS Ear: listen to walkie-talkies, get words.

Run the radio here:        RadioEngine, see engine.py
Use one running elsewhere: Ear, see client.py
Send to RescueOS:          connect, see rescue.py
"""

from importlib import import_module

# loaded when first used, so a program that only needs Ear does not load the signal processing
_WHERE = {
    "Channel": "radio.channels", "Settings": "radio.channels", "load_presets": "radio.channels", "load_settings": "radio.channels",
    "Ear": "client", "EarError": "client",
    "RadioEngine": "engine",
    "Radios": "radio.identity",
    "RescueError": "rescue", "RescueOS": "rescue", "connect": "rescue",
    "Transcriber": "stt", "Transcript": "stt",
}
__all__ = sorted(_WHERE)


def __getattr__(name: str):
    if name not in _WHERE:
        raise AttributeError(f"module 'edge' has no attribute {name!r}")
    return getattr(import_module(f".{_WHERE[name]}", __name__), name)
