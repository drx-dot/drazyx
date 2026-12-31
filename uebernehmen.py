#!/usr/bin/env python3
"""Holt Lesezeichen, Verlauf und Passwörter aus Firefox, Waterfox oder LibreWolf nach Drazyx.

Liest nur mit, im alten Browser ändert sich nichts. Cookies bleiben mit
Absicht draußen: So startest du in Drazyx ohne alte Tracker und meldest dich auf
den Seiten einmal neu an.
(Aus Chrome, Edge und Co. holt Drazyx selbst: Neuer Tab, Anpassen, Passwörter übernehmen.)
"""
import configparser
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

import namen

WINDOWS = os.name == "nt"
HEIM = Path.home()
PROGRAMM = Path(__file__).resolve().parent.parent / "programm"

if WINDOWS:
    KONFIG = Path(os.environ.get("APPDATA") or HEIM / "AppData/Roaming")
    EIGENES = KONFIG / namen.HIER.haus / "Firefox"
    QUELLEN = [
        ("Firefox", KONFIG / "Mozilla/Firefox"),
        ("Waterfox", KONFIG / "Waterfox"),
        ("LibreWolf", KONFIG / "librewolf"),
    ]
else:
    KONFIG = Path(os.environ.get("XDG_CONFIG_HOME") or HEIM / ".config")
    EIGENES = KONFIG / namen.HIER.haus.lower() / "firefox"
    QUELLEN = [
        ("Waterfox", HEIM / ".waterfox"),
        ("Waterfox", KONFIG / "waterfox"),
        ("Waterfox", KONFIG / "waterfox/waterfox"),
        ("Waterfox", HEIM / ".var/app/net.waterfox.waterfox/.waterfox"),
        ("LibreWolf", HEIM / ".librewolf"),
        ("LibreWolf", KONFIG / "librewolf/librewolf"),
        ("Firefox", KONFIG / "mozilla/firefox"),
        ("Firefox", HEIM / ".mozilla/firefox"),
        ("Firefox", HEIM / "snap/firefox/common/.mozilla/firefox"),
        ("Firefox", HEIM / ".var/app/org.mozilla.firefox/.mozilla/firefox"),
    ]


def standardprofil(ordner):
    """Das Profil finden, das der Browser wirklich benutzt."""
    ini = ordner / "profiles.ini"
    if not ini.is_file():
        return None
    p = configparser.ConfigParser(interpolation=None, strict=False)
    p.optionxform = str
    p.read(ini, encoding="utf-8")
    kandidaten = [ordner / p[s]["Default"] for s in p.sections() if s.startswith("Install") and "Default" in p[s]]
    for s in p.sections():
        if s.startswith("Profile") and "Path" in p[s]:
            pfad = Path(p[s]["Path"])
            pfad = ordner / pfad if p[s].get("IsRelative", "1") == "1" else pfad
            kandidaten.insert(0, pfad) if p[s].get("Default") == "1" and not kandidaten else kandidaten.append(pfad)
    kandidaten = [k for k in kandidaten if (k / "places.sqlite").is_file()]
    return kandidaten[0] if kandidaten else None


def offen(profil):
    """Läuft der Browser noch? Unter Windows hält er „parent.lock“ fest, sonst zeigt „lock“ auf seine Prozessnummer."""
    if WINDOWS:
        try:
            with open(profil / "parent.lock", "r+b"):
                return False
        except PermissionError:
            return True
        except OSError:
            return False
    try:
        nummer = re.search(r"\+(\d+)$", os.readlink(profil / "lock"))
    except OSError:
        return False
    return bool(nummer) and Path(f"/proc/{nummer[1]}").exists()


def kopiere_db(von, nach):
    for rest in ("", "-wal", "-shm"):
        nach.with_name(nach.name + rest).unlink(missing_ok=True)
    q = sqlite3.connect(von.as_uri() + "?mode=ro", uri=True, timeout=5)
    z = sqlite3.connect(nach)
    try:
        q.backup(z)
        z.execute("PRAGMA journal_mode=DELETE")
    finally:
        z.close()
        q.close()


def zaehle(db, sql):
    c = sqlite3.connect(db.as_uri() + "?mode=ro", uri=True)
    try:
        return c.execute(sql).fetchone()[0]
    finally:
        c.close()


def lege_profil_an():
    """Drazyx einmal unsichtbar starten, damit es sein Profil anlegt."""
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as t:
        ok = Path(t) / "ok"
        umgebung = {k: w for k, w in os.environ.items() if k not in ("DISPLAY", "WAYLAND_DISPLAY")}
        umgebung["DRX_PRUEFUNG"] = str(ok)
        if WINDOWS:
            befehl = [PROGRAMM / f"{namen.HIER.programm}.exe", "-wait-for-browser"]
        else:
            befehl = [PROGRAMM / namen.HIER.programm]
            umgebung["XUL_APP_FILE"] = str(PROGRAMM / "browser/application.ini")
        subprocess.run(
            [*befehl, "--headless", "about:home"],
            env=umgebung, timeout=120, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            creationflags=0x08000000 if WINDOWS else 0,  # kein schwarzes Fenster
        )
        if not ok.exists():
            raise RuntimeError("Drazyx hat kein Profil angelegt")
    return standardprofil(EIGENES)


def uebernimm(alt, neu):
    kopiere_db(alt / "places.sqlite", neu / "places.sqlite")
    if (alt / "favicons.sqlite").is_file():
        kopiere_db(alt / "favicons.sqlite", neu / "favicons.sqlite")

    passwoerter = 0
    if (alt / "key4.db").is_file() and ((alt / "logins.json").is_file() or (alt / "logins.db").is_file()):
        for name in ("logins.json", "logins-backup.json", "logins.db", "logins.db-wal", "logins.db-shm"):
            (neu / name).unlink(missing_ok=True)
        kopiere_db(alt / "key4.db", neu / "key4.db")
        if (alt / "logins.json").is_file():
            shutil.copy(alt / "logins.json", neu / "logins.json")
            passwoerter = len(json.loads((alt / "logins.json").read_text("utf-8")).get("logins", []))
        # In die Datenbank gehören die Passwörter erst, wenn Firefox dort schon umgezogen ist
        prefs = (alt / "prefs.js").read_text("utf-8", "replace") if (alt / "prefs.js").is_file() else ""
        if (alt / "logins.db").is_file() and re.search(r'^user_pref\("signon\.storage\.rust\.active", true\)', prefs, re.M):
            kopiere_db(alt / "logins.db", neu / "logins.db")
            with open(neu / "prefs.js", "a", encoding="utf-8") as f:
                f.write('user_pref("signon.storage.rust.enabled", true);\nuser_pref("signon.storage.rust.active", true);\n')
    if (alt / "persdict.dat").is_file():
        shutil.copy(alt / "persdict.dat", neu / "persdict.dat")
    return passwoerter


def addons(profil):
    try:
        liste = json.loads((profil / "extensions.json").read_text("utf-8"))["addons"]
    except (OSError, ValueError, KeyError):
        return []
    return sorted(
        a["defaultLocale"]["name"]
        for a in liste
        if a.get("type") == "extension" and a.get("location") == "app-profile" and a.get("active") and a["id"] != "uBlock0@raymondhill.net"
    )


def finde(name):
    """Das Profil eines Browsers mit diesem Namen."""
    for n, ordner in QUELLEN:
        if n == name and (profil := standardprofil(ordner)):
            return profil
    return None


def hole(name):
    """Ohne Fragen übernehmen, für den Installer unter Windows. Ein vorhandenes Drazyx-Profil bleibt, wie es ist."""
    alt = finde(name)
    if not alt:
        raise RuntimeError(f"In {name} liegt kein Profil")
    if offen(alt):
        raise RuntimeError(f"{name} ist noch offen")
    if standardprofil(EIGENES):
        raise RuntimeError("Drazyx hat schon eigene Daten")
    return uebernimm(alt, lege_profil_an())


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "--offen":
        profil = finde(sys.argv[2])
        return 3 if profil and offen(profil) else 0
    for name, ordner in QUELLEN:
        alt = standardprofil(ordner)
        if not alt:
            continue
        print(f"\n{name} gefunden.")
        a = input("Lesezeichen, Verlauf und Passwörter von dort nach Drazyx holen? [J/n] ")
        if a.strip().lower().startswith("n"):
            continue
        while offen(alt):
            input(f"Bitte {name} kurz ganz schließen und dann Enter drücken. ")
        neu = lege_profil_an()
        n = uebernimm(alt, neu)
        lesezeichen = zaehle(neu / "places.sqlite", "SELECT COUNT(*) FROM moz_bookmarks WHERE type = 1")
        seiten = zaehle(neu / "places.sqlite", "SELECT COUNT(*) FROM moz_places WHERE visit_count > 0")
        print(f"Übernommen: {lesezeichen} Lesezeichen, {seiten} Seiten im Verlauf, {n} Passwörter.")
        if liste := addons(alt):
            print("Diese Add-ons musst du in Drazyx einmal neu installieren: " + ", ".join(liste))
        return 0
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (EOFError, KeyboardInterrupt):
        print("\nÜbersprungen.")
        sys.exit(0)
    except (OSError, sqlite3.Error, RuntimeError, ValueError, subprocess.SubprocessError) as e:
        print(f"Fehler: {e}", file=sys.stderr)
        sys.exit(1)
