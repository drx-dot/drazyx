#!/usr/bin/env python3
"""Probiert die fertigen Pakete aus: installiert Drazyx, startet es, sieht nach, ob alles geht, und entfernt es wieder.

  python3 pruefen.py [fertig [bilder]]      fertig: Ordner mit den Paketen, bilder: wohin die Fotos kommen

Das macht GitHub nach jeder Änderung, auf Windows und auf Linux (.github/workflows/bauen.yml). Auf einem Rechner, auf dem
Drazyx schon installiert ist, läuft es nicht: Am Ende wären sonst die Lesezeichen weg.
"""
import base64
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HIER = Path(__file__).resolve().parent
VERSION = (HIER / "VERSION").read_text().strip()
WINDOWS = os.name == "nt"
if WINDOWS:
    import winreg

    ORT = Path(os.environ["LOCALAPPDATA"], "Programs/Drazyx")
    PROFILE = [Path(os.environ[wo], "Drazyx") for wo in ("APPDATA", "LOCALAPPDATA")]
    PROGRAMM, PYTHON = ORT / "programm/drazyx.exe", ORT / "python/python.exe"
    MENUE = Path(os.environ["APPDATA"], "Microsoft/Windows/Start Menu/Programs/Drazyx.lnk")
    EINTRAG = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Drazyx"
else:
    ORT = Path.home() / ".local/lib/drazyx"
    PROFILE = [Path.home() / ".config/drazyx", Path.home() / ".cache/drazyx"]
    PROGRAMM, PYTHON = Path.home() / ".local/bin/drazyx", Path(sys.executable)
    MENUE = Path.home() / ".local/share/applications/drazyx.desktop"
TUER = 2828  # hier nimmt Firefox Befehle zum Fernsteuern an, wenn man es mit MOZ_MARIONETTE startet
FENSTER = "const w = Services.wm.getMostRecentWindow('navigator:browser');"
fehler = []


def pruefe(was, ok, mehr=""):
    print(f"  {'ok    ' if ok else 'FEHLER'}  {was}{f'  ({mehr})' if mehr != '' else ''}", flush=True)
    if not ok:
        fehler.append(was)
    return ok


def warte(sekunden, frage):
    ende = time.time() + sekunden
    while not (antwort := frage()) and time.time() < ende:
        time.sleep(1)
    return antwort


class Fernsteuerung:
    """Das Nötigste von Marionette, damit steuert Mozilla selbst Firefox in Tests."""

    def __init__(self):
        self.kabel = socket.create_connection(("127.0.0.1", TUER), timeout=10)
        self.kabel.settimeout(120)
        self.rest, self.nummer = b"", 0
        self.lies()
        self.sende("WebDriver:NewSession")

    def lies(self):
        def mehr():
            stueck = self.kabel.recv(1 << 16)
            if not stueck:
                raise ConnectionError("Drazyx ist nicht mehr da")
            self.rest += stueck

        while b":" not in self.rest:
            mehr()
        laenge, self.rest = self.rest.split(b":", 1)
        while len(self.rest) < int(laenge):
            mehr()
        antwort, self.rest = self.rest[: int(laenge)], self.rest[int(laenge) :]
        return json.loads(antwort)

    def sende(self, befehl, **werte):
        self.nummer += 1
        daten = json.dumps([0, self.nummer, befehl, werte]).encode()
        self.kabel.sendall(b"%d:%s" % (len(daten), daten))
        _, _, schief, ergebnis = self.lies()
        if schief:
            raise RuntimeError(f"{befehl}: {schief.get('message')}")
        return ergebnis

    def im(self, bereich):  # „chrome“ ist die Oberfläche vom Browser, „content“ die Seite im Tab
        self.sende("Marionette:SetContext", value=bereich)
        return self

    def js(self, skript, *werte):
        return self.sende("WebDriver:ExecuteScript", script=skript, args=list(werte), sandbox="system")["value"]

    def auf(self, adresse):
        self.im("content").sende("WebDriver:Navigate", url=adresse)
        return self

    def foto(self, datei):
        datei.write_bytes(base64.b64decode(self.im("chrome").sende("WebDriver:TakeScreenshot", full=False)["value"]))


def bildschirm(datei):
    """Der ganze Bildschirm, so wie man ihn vor sich hätte."""
    if WINDOWS:
        subprocess.run(["powershell", "-NoProfile", "-Command", f"""
            Add-Type -AssemblyName System.Windows.Forms, System.Drawing
            $r = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
            $b = New-Object System.Drawing.Bitmap $r.Width, $r.Height
            [System.Drawing.Graphics]::FromImage($b).CopyFromScreen(0, 0, 0, 0, $b.Size)
            $b.Save('{datei}')"""], timeout=60)  # fmt: skip


# ── Schritte ──


def installiere(fertig):
    beginn = time.time()
    if WINDOWS:
        ergebnis = subprocess.run([fertig / "Drazyx-Setup.exe", "/S"], timeout=1200).returncode
    else:
        with tempfile.TemporaryDirectory() as t:
            subprocess.run(["unzip", "-q", fertig / "Drazyx-Linux.zip", "-d", t], check=True)
            ergebnis = subprocess.run(["bash", f"{t}/drazyx/install.sh"], timeout=1200, stdin=subprocess.DEVNULL, start_new_session=True).returncode
    return pruefe("Installieren", ergebnis == 0, f"{time.time() - beginn:.0f} Sekunden" if ergebnis == 0 else f"Ergebnis {ergebnis}")


def sieh_nach_dateien():
    pruefe("Version", (ORT / "technik/VERSION").read_text().strip() == VERSION, VERSION)
    pruefe("Programm liegt da", PROGRAMM.exists(), PROGRAMM)
    pruefe("Eintrag im Startmenü", MENUE.exists(), MENUE)
    hinweise = json.loads((ORT / "programm/drx.json").read_text("utf-8"))["hinweise"]
    pruefe("Passt genau zu diesem Firefox", not hinweise, "\n".join(hinweise))
    if WINDOWS:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, EINTRAG) as k:
            pruefe("Eintrag unter Installierte Apps", winreg.QueryValueEx(k, "DisplayVersion")[0] == VERSION)


def starte():
    subprocess.Popen([PROGRAMM], env=os.environ | {"MOZ_MARIONETTE": "1", "MOZ_REMOTE_ALLOW_SYSTEM_ACCESS": "1", "MOZ_CRASHREPORTER_DISABLE": "1"})

    def versuche():
        try:
            return Fernsteuerung()
        except OSError:
            return None

    return warte(120, versuche)


def probiere(bilder):
    beginn = time.time()
    f = starte()
    if not pruefe("Drazyx startet", f, f"{time.time() - beginn:.0f} Sekunden"):
        return bildschirm(bilder / "start-fehlt.png")
    f.im("chrome")
    werte = f.js("return ['drx.version', 'browser.contentblocking.category', 'network.trr.default_provider_uri'].map(n => Services.prefs.getStringPref(n, '')).concat(Services.locale.appLocaleAsBCP47, Services.appinfo.version)")
    pruefe("Eigene Version im Browser", werte[0] == VERSION, f"mit der Technik von Firefox {werte[4]}")
    pruefe("Oberfläche auf Deutsch", werte[3].startswith("de"), werte[3])
    pruefe("Strenger Trackingschutz", warte(20, lambda: f.js("return Services.prefs.getStringPref('browser.contentblocking.category', '') == 'strict'")))

    ublock = "const { AddonManager } = ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs'); return AddonManager.getAddonByID(arguments[0]).then(a => a?.isActive ? a.version : '')"
    da = warte(180, lambda: f.js(ublock, "uBlock0@raymondhill.net"))
    pruefe("Werbeblocker ist da", da, da)

    f.auf("about:home")
    pruefe("Startseite mit Suchfeld", warte(20, lambda: f.js("return !!document.getElementById('eingabe') && document.getElementById('ziele').children.length > 0")))
    time.sleep(3)
    f.foto(bilder / "startseite.png")
    bildschirm(bilder / "bildschirm.png")

    f.auf("about:drazyx")
    bereiche = warte(20, lambda: f.js("return document.getElementById('bereiche').children.length"))
    pruefe("Eigene Einstellungen", bereiche >= 5, f"{bereiche} Bereiche")
    f.foto(bilder / "einstellungen.png")

    f.auf("https://example.com/")
    titel = f.js("return document.title")
    pruefe("Webseite öffnen", titel == "Example Domain", titel)
    f.foto(bilder / "webseite.png")

    f.im("chrome")
    klagen = f.js("""
      const eigen = t => /drx|drazyx/i.test(t);
      const skripte = Services.console.getMessageArray().filter(m => m instanceof Ci.nsIScriptError && !(m.flags & Ci.nsIScriptError.warningFlag) && eigen(m.sourceName)).map(m => `${m.errorMessage} (${m.sourceName}:${m.lineNumber})`);
      const meldungen = Cc["@mozilla.org/consoleAPI-storage;1"].getService(Ci.nsIConsoleAPIStorage).getEvents().filter(e => e.level == "error" && eigen(e.filename + e.arguments[0])).map(e => e.arguments.map(String).join(" "));
      return [...skripte, ...meldungen];""")
    pruefe("Keine Fehler in den Drazyx-Teilen", not klagen, "\n".join(klagen))

    f.sende("Marionette:Quit", flags=["eAttemptQuit"])

    def zu():
        try:
            socket.create_connection(("127.0.0.1", TUER), timeout=2).close()
        except OSError:
            return True

    pruefe("Drazyx geht wieder zu", warte(60, zu))
    time.sleep(5)


def suche_updates():
    ergebnis = subprocess.run([PYTHON, "-B", ORT / "technik/aktualisieren.py", "--sofort"], timeout=900).returncode
    stand = json.loads((ORT / "stand.json").read_text("utf-8"))
    pruefe("Nach Updates sehen", ergebnis == 0 and not stand.get("fehler") and time.time() - stand.get("geprueft", 0) < 900, stand.get("fehler") or "")


def entferne():
    if WINDOWS:
        subprocess.run([ORT / "Deinstallieren.exe", "/S"], timeout=300)
    else:
        subprocess.run([PROGRAMM, "--entfernen"], input="j\nj\n", text=True, timeout=300)
    pruefe("Entfernen", warte(90, lambda: not ORT.exists() and not MENUE.exists()), ORT)
    if WINDOWS:
        def ausgetragen():
            try:
                winreg.OpenKey(winreg.HKEY_CURRENT_USER, EINTRAG).Close()
            except OSError:
                return True

        pruefe("Eintrag unter Installierte Apps ist weg", warte(20, ausgetragen))  # das macht es erst nach dem Ordner
        for ordner in PROFILE:
            shutil.rmtree(ordner, ignore_errors=True)


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    fertig = Path(sys.argv[1] if len(sys.argv) > 1 else "fertig").resolve()
    bilder = Path(sys.argv[2] if len(sys.argv) > 2 else "bilder").resolve()
    alt = [ordner for ordner in (ORT, *PROFILE, ORT.parent / ("DRX Browser" if WINDOWS else "drx-browser")) if ordner.exists()]
    if alt:
        sys.exit(f"Hier ist oder war Drazyx schon installiert ({alt[0]}). Zum Prüfen braucht es einen Rechner ohne.")
    bilder.mkdir(parents=True, exist_ok=True)

    print(f"Drazyx {VERSION} auf {'Windows' if WINDOWS else 'Linux'}")
    try:
        if installiere(fertig):
            sieh_nach_dateien()
            probiere(bilder)
            suche_updates()
            print("Noch mal installieren, wie bei einem Update von Hand:")
            installiere(fertig)
    except Exception as e:
        pruefe(f"Ablauf bricht ab, {type(e).__name__}: {e}", False)
    if fehler and (ORT / "protokoll.txt").exists():
        print("\nprotokoll.txt:\n" + (ORT / "protokoll.txt").read_text("utf-8", "replace"))
    if ORT.exists():
        entferne()
    print(f"\n{'Alles gut.' if not fehler else 'Das ging nicht: ' + ', '.join(fehler)}")
    return bool(fehler)


if __name__ == "__main__":
    sys.exit(main())
