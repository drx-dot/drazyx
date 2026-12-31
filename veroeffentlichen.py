#!/usr/bin/env python3
"""Macht aus diesem Ordner alles, was man zum Verteilen braucht.

  python3 veroeffentlichen.py [zielordner]      sonst landet es in fertig/
  python3 veroeffentlichen.py zielordner linux|setup|windows      nur dieses eine
  python3 veroeffentlichen.py --neues           was in dieser Version neu ist, für die Seite „Releases“ auf GitHub

  Drazyx-Linux.zip     für Linux, und zugleich das Paket, mit dem sich Drazyx überall selbst aktualisiert
  Drazyx-Setup.exe     für Windows (braucht das Programm makensis)
  Drazyx-Windows.zip   das Setup mit Anleitung, zum Verschicken

Aus demselben Stand in Git kommt überall genau dasselbe Setup heraus. So kann jeder nachprüfen, dass darin nichts anderes
steckt als dieser Quellcode. Auch der Inhalt der Zip-Dateien ist immer gleich, nur packt sie nicht jedes Python gleich klein.
Auf GitHub macht das .github/workflows/bauen.yml.

So kommt eine neue Version zu allen, die Drazyx schon haben:
  1. In VERSION die Nummer erhöhen (2.0 -> 2.1) und dieses Skript starten.
  2. Die neue Version selbst installieren, Drazyx-Linux.zip und Drazyx-Windows.zip in den Download-Ordner legen.
  3. drazyx --verteilen  legt sie unterschrieben in den Briefkasten. Von dort holt sie sich jedes Drazyx.

Was in adressen.json steht, trägt  drazyx --feedback  ein, auch in die Pakete für Freunde:
  feedback     der Briefkasten (siehe briefkasten/) oder ein Webhook von Discord. Ein Webhook gehört nicht in ein
               öffentliches Paket, denn wer ihn kennt, kann in den Kanal schreiben. Auch möglich ist eine Seite für
               Vorschläge, {text} wird durch den Text ersetzt: https://github.com/NAME/drazyx/issues/new?body={text}
  updates      Adresse, unter der drx.json und Drazyx-Linux.zip liegen
  schluessel   öffentlicher Schlüssel. Nur damit unterschriebene Updates nimmt Drazyx an
"""
import os
import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path

HIER = Path(__file__).resolve().parent
NICHT = {"__pycache__", ".git", ".github", ".ruff_cache", "fertig", "aus"}


def zeitpunkt():
    """Alle Dateien in den Paketen bekommen dieselbe Zeit: die der letzten Änderung in Git. Sonst sähe jeder Bau anders aus."""
    if "SOURCE_DATE_EPOCH" not in os.environ:
        lauf = (HIER / ".git").exists() and subprocess.run(["git", "-C", HIER, "log", "-1", "--format=%ct"], capture_output=True, text=True)
        os.environ["SOURCE_DATE_EPOCH"] = lauf.stdout.strip() if lauf and not lauf.returncode else str(int((HIER / "VERSION").stat().st_mtime))
    return time.gmtime(int(os.environ["SOURCE_DATE_EPOCH"]))[:6]


def packe(ziel, dateien):
    """dateien: {Name im Paket: (Inhalt, ausführbar)}"""
    zeit = zeitpunkt()
    with zipfile.ZipFile(ziel, "w") as z:
        for name in sorted(dateien):
            inhalt, programm = dateien[name]
            eintrag = zipfile.ZipInfo(name, zeit)
            eintrag.create_system, eintrag.compress_type = 3, zipfile.ZIP_DEFLATED
            eintrag.external_attr = (0o100755 if programm else 0o100644) << 16
            z.writestr(eintrag, inhalt, compresslevel=9)
    print(f"{ziel.name} ist fertig: {ziel.stat().st_size / 1e6:.1f} MB")


def linux(ziel):
    dateien = {}
    for datei in HIER.rglob("*"):
        teile = datei.relative_to(HIER).parts
        if datei.is_file() and not NICHT & set(teile) and ziel not in datei.parents:
            dateien["/".join(("drazyx", *teile))] = datei.read_bytes(), bool(datei.stat().st_mode & 0o100)
    packe(ziel / "Drazyx-Linux.zip", dateien)


def setup(ziel):
    if not shutil.which("makensis"):
        sys.exit("Drazyx-Setup.exe fehlt: Dafür braucht es das Programm makensis (Paket nsis).")
    subprocess.run([sys.executable, "-B", HIER / "windows/bauen.py", ziel / "Drazyx-Setup.exe"], check=True)


def windows(ziel):
    anleitung = (HIER / "windows/Anleitung.txt").read_text("utf-8").replace("{version}", (HIER / "VERSION").read_text().strip())
    packe(ziel / "Drazyx-Windows.zip", {
        "Drazyx-Setup.exe": ((ziel / "Drazyx-Setup.exe").read_bytes(), False),
        "Anleitung.txt": (anleitung.replace("\n", "\r\n").encode("utf-8-sig"), False),
    })  # fmt: skip


def neues():
    version = (HIER / "VERSION").read_text().strip()
    abschnitte = dict(abschnitt.split("\n", 1) for abschnitt in ("\n" + (HIER / "CHANGELOG.md").read_text("utf-8")).split("\n## ")[1:])
    if version not in abschnitte:
        sys.exit(f"In CHANGELOG.md steht noch nichts über {version}.")
    print(
        f"{abschnitte[version].strip()}\n\n"
        "**Windows:** `Drazyx-Setup.exe` herunterladen und starten.\n"
        "**Linux:** `Drazyx-Linux.zip` herunterladen, entpacken und im Ordner `bash install.sh` starten.\n\n"
        "Wer Drazyx schon hat, bekommt neue Versionen von allein."
    )


def main():
    if sys.argv[1:] == ["--neues"]:
        return neues()
    ziel = Path(sys.argv[1] if len(sys.argv) > 1 else HIER / "fertig").resolve()
    ziel.mkdir(parents=True, exist_ok=True)
    alle = {"linux": linux, "setup": setup, "windows": windows}
    for name in sys.argv[2:] or alle:
        alle[name](ziel)


if __name__ == "__main__":
    main()
