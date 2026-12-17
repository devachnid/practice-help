"""Capture-only clock. Python loads this file in every process that has this
folder on PYTHONPATH (the apps, manage.py shell, login.py). Without CAPTURE_NOW
nothing happens.

Time starts at CAPTURE_NOW and then runs on. When CAPTURE_ANCHOR_FILE names a
file holding a real epoch (written by capture/apps.ts when the apps start), the
clock is CAPTURE_NOW plus the real time since that epoch, so a sign-in made in
a later process agrees with the server's clock and its 10 minute session does
not look already expired."""
import os
import time

_now = os.environ.get("CAPTURE_NOW")
if _now:
    import datetime as _dt

    import time_machine

    _target = _dt.datetime.fromisoformat(_now)
    _anchor = os.environ.get("CAPTURE_ANCHOR_FILE")
    if _anchor and os.path.exists(_anchor):
        try:
            with open(_anchor) as _f:
                _target += _dt.timedelta(seconds=max(0.0, time.time() - float(_f.read().strip())))
        except (OSError, ValueError):
            pass
    time_machine.travel(_target, tick=True).start()
