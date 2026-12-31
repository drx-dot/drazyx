"""Wie der Browser auf diesem Rechner heißt.

Bis Version 2.4 hieß er DRX. Wer ihn da schon hatte, behält die alten Ordner und Kennungen: So bleiben Profil, Passwörter,
angeheftete Symbole und die Wahl als Standardbrowser, wie sie sind. Zu sehen ist davon nichts, da steht überall Drazyx.
"""
from pathlib import Path
from types import SimpleNamespace

NAME = "Drazyx"
ORT = Path(__file__).resolve().parent.parent  # darin liegen technik/ und programm/
ALT = ORT.name in ("drx-browser", "DRX Browser")


def namen(alt):
    """haus: Ordner mit den Profilen, programm: auch Symbol und Eintrag im Startmenü, eintrag: Registry und Ordner unter
    Windows, fenster: daran erkennt Windows, welches Fenster zu wem gehört."""
    if alt:
        return SimpleNamespace(haus="DRX", programm="drx-browser", eintrag="DRX Browser", fenster="drx")
    return SimpleNamespace(haus=NAME, programm="drazyx", eintrag=NAME, fenster="drazyx")


HIER = namen(ALT)
