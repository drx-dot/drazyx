#!/usr/bin/env python3
"""Hält Drazyx aktuell. Drazyx startet das selbst im Hintergrund.

  aktualisieren.py                nachsehen, laden, bauen und testen. Getauscht wird, sobald Drazyx zugeht
  aktualisieren.py --einrichten   erste Installation (macht der Installer)
        --aus NAME                dabei Lesezeichen, Verlauf und Passwörter von dort holen, zum Beispiel aus Firefox
        --fortschritt DATEI       Stand für den Installer aufschreiben
  aktualisieren.py --tauschen     warten, bis Drazyx zu ist, und das fertige Update einsetzen
        --starten [ADRESSE …]     danach Drazyx öffnen
  aktualisieren.py --sofort       nicht auf den nächsten Prüftermin warten
  aktualisieren.py --standard     die Windows-Einstellung öffnen, in der man Drazyx zum Standardbrowser macht
  aktualisieren.py --beenden ORDNER
                                  Läufe von dort stoppen, bevor das Setup Dateien ersetzt; Ergebnis 3 heißt: Drazyx selbst ist noch offen

So liegt alles im Drazyx-Ordner:
  technik/    diese Skripte und die Drazyx-Teile     programm/   der fertige Browser
  lager/      das Firefox-Paket von Mozilla       bereit/     ein fertiges Update, das auf den Tausch wartet
  quelle      „mozilla“ oder auf Arch und CachyOS „system“: Dann kommt Firefox von pacman, und der Befehl drazyx baut neu
"""
import argparse
import contextlib
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import zipfile
from pathlib import Path

# Das kleine Python unter Windows sucht Module nur in technik/. Wird ein Update geprüft, soll es aber dessen eigene nehmen
sys.path.insert(0, str(Path(__file__).resolve().parent))

import bauen
import mozilla
import namen
import unterschrift

HIER = Path(__file__).resolve().parent
ORT = HIER.parent
WINDOWS = os.name == "nt"
SYSTEMPAKET = (ORT / "quelle").is_file() and (ORT / "quelle").read_text().strip() == "system"
SYSTEMFIREFOX = Path(os.environ.get("DRX_FIREFOX") or "/usr/lib/firefox")
PROGRAMM, BEREIT, LAGER = ORT / "programm", ORT / "bereit", ORT / "lager"
STAND, PROTOKOLL = ORT / "stand.json", ORT / "protokoll.txt"
EXE = namen.HIER.programm + (".exe" if WINDOWS else "")
EINTRAG = rf"Software\Microsoft\Windows\CurrentVersion\Uninstall\{namen.HIER.eintrag}"
STUNDE = 3600
ABSTAND = 4 * STUNDE  # so oft sieht Drazyx nach Updates
LEISE = {"creationflags": 0x08000000} if WINDOWS else {}  # kein schwarzes Fenster


# ── Kleine Helfer ──


def notiere(text):
    zeile = f"{time.strftime('%d.%m.%Y %H:%M:%S')}  {text}"
    try:
        alt = PROTOKOLL.read_text("utf-8").splitlines()[-300:] if PROTOKOLL.is_file() else []
        PROTOKOLL.write_text("\n".join(alt + [zeile]) + "\n", "utf-8")
    except OSError:
        pass


def lies_stand():
    try:
        return json.loads(STAND.read_text("utf-8"))
    except (OSError, ValueError):
        return {}


def schreib_stand(**neu):
    stand = {k: w for k, w in (lies_stand() | neu).items() if w is not None}
    halb = STAND.with_suffix(".neu")
    halb.write_text(json.dumps(stand, ensure_ascii=False, indent=1), "utf-8")
    halb.replace(STAND)


def adressen():
    """Wohin Feedback geht, woher neue Drazyx-Versionen kommen und mit welchem Schlüssel sie unterschrieben sein müssen.
    Liegt neben technik/, damit es neue Pakete ohne Adressen übersteht."""
    paket, eigene = {}, {}
    with contextlib.suppress(OSError, ValueError):
        paket = json.loads((HIER / "adressen.json").read_text("utf-8"))
    with contextlib.suppress(OSError, ValueError):
        eigene = json.loads((ORT / "adressen.json").read_text("utf-8"))
    if eigene.get("getrennt"):  # mit „drazyx --feedback weg“, dann holt auch ein neues Paket die Adressen nicht zurück
        paket = {}
    gilt = {k: paket.get(k) or eigene.get(k) or "" for k in ("updates", "feedback", "schluessel")}
    if any(gilt[k] != eigene.get(k) for k in gilt if gilt[k]):
        (ORT / "adressen.json").write_text(json.dumps(gilt, indent=2) + "\n", "utf-8")
    return gilt


def angaben(ordner):
    """Was in einem gebauten Drazyx steckt."""
    try:
        return json.loads((ordner / "drx.json").read_text("utf-8"))
    except (OSError, ValueError):
        return {}


def raeume(ordner):
    for _ in range(20):
        shutil.rmtree(ordner, ignore_errors=True)
        if not ordner.exists():
            return
        time.sleep(0.5)  # unter Windows hält manchmal noch der Virenscanner eine Datei fest


def benenne(von, nach):
    for versuch in range(40):
        try:
            von.rename(nach)
            return
        except OSError:
            if versuch == 39:
                raise
            time.sleep(0.5)


def ersetze(neu, ziel, alt):
    """Einen Ordner gegen einen neuen austauschen. Klappt etwas nicht, bleibt der bisherige da."""
    raeume(alt)
    if ziel.exists():
        benenne(ziel, alt)
    try:
        benenne(neu, ziel)
    except OSError:
        if alt.exists():
            benenne(alt, ziel)
        raise
    raeume(alt)


class Sperre:
    """Sorgt dafür, dass nie zwei gleichzeitig an Drazyx bauen."""

    def __enter__(self):
        self.datei = open(ORT / ".sperre", "a+")
        try:
            if WINDOWS:
                import msvcrt

                self.datei.seek(0)
                msvcrt.locking(self.datei.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(self.datei, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return True
        except OSError:
            return False

    def __exit__(self, *_):
        self.datei.close()


def programme():
    """Nummern und Pfade aller laufenden Programme."""
    if not WINDOWS:
        for p in Path("/proc").iterdir():
            if p.name.isdigit():
                try:
                    yield int(p.name), os.readlink(p / "exe")
                except OSError:
                    pass
        return
    import ctypes
    from ctypes import wintypes

    k = ctypes.WinDLL("kernel32", use_last_error=True)
    k.OpenProcess.restype = wintypes.HANDLE
    k.QueryFullProcessImageNameW.argtypes = (wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD))
    k.CloseHandle.argtypes = (wintypes.HANDLE,)
    nummern, belegt = (wintypes.DWORD * 8192)(), wintypes.DWORD()
    k.K32EnumProcesses(nummern, ctypes.sizeof(nummern), ctypes.byref(belegt))
    for nummer in nummern[: belegt.value // 4]:
        h = k.OpenProcess(0x1000, False, nummer)  # nur den Namen abfragen
        if h:
            puffer, laenge = ctypes.create_unicode_buffer(1024), wintypes.DWORD(1024)
            if k.QueryFullProcessImageNameW(h, 0, puffer, ctypes.byref(laenge)):
                yield nummer, puffer.value
            k.CloseHandle(h)


def programme_in(ordner):
    ordner = os.path.normcase(str(ordner) + os.sep)
    return [nummer for nummer, pfad in programme() if os.path.normcase(pfad).startswith(ordner)]


def laeuft():
    return bool(programme_in(PROGRAMM))


def beende(ordner):
    """Vor dem Überschreiben oder Entfernen (nur Windows): Update-Läufe von diesem Drazyx stoppen, sonst sind ihre Dateien gesperrt."""
    if programme_in(ordner / "programm"):
        return 3
    if namen.ALT and ordner == ORT:  # das Deinstallationsprogramm von früher sucht die Verknüpfungen unter dem alten Namen
        nenne_verknuepfungen(namen.NAME, namen.HIER.eintrag)
    for nummer in programme_in(ordner / "python"):
        if nummer != os.getpid():
            try:
                os.kill(nummer, signal.SIGTERM)
            except OSError:
                pass
    return 0


# ── Bauen und testen ──


def teste(ordner):
    """Den neuen Browser einmal unsichtbar starten. Erst wenn sich seine Startseite meldet, taugt er."""
    with tempfile.TemporaryDirectory(prefix="drx-", ignore_cleanup_errors=True) as t:
        t = Path(t)
        ok = t / "ok"
        umgebung = {k: w for k, w in os.environ.items() if k not in ("DISPLAY", "WAYLAND_DISPLAY", "MOZ_APP_LAUNCHER")}
        umgebung["DRX_PRUEFUNG"] = str(ok)
        if not WINDOWS:
            umgebung |= {"HOME": str(t), "XDG_CONFIG_HOME": str(t / "c"), "XDG_CACHE_HOME": str(t / "k"), "XDG_DATA_HOME": str(t / "d")}
            umgebung["XUL_APP_FILE"] = str(ordner / "browser" / "application.ini")
        (t / "profil").mkdir()
        # Ein Tab reicht zum Prüfen, das spart Arbeitsspeicher, während daneben der echte Browser läuft
        (t / "profil/user.js").write_text('user_pref("dom.ipc.processPrelaunch.enabled", false);\n')
        befehl = [str(ordner / EXE)] + (["-wait-for-browser"] if WINDOWS else [])
        befehl += ["--headless", "--no-remote", "--profile", str(t / "profil"), "about:home"]
        lauf = subprocess.Popen(
            befehl, env=umgebung, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **LEISE
        )
        # Beim allerersten Start prüft der Virenscanner jede Datei, das kann dauern
        ende = time.time() + 240
        while time.time() < ende and lauf.poll() is None and not ok.exists():
            time.sleep(0.25)
        gut = ok.exists()
        try:
            lauf.wait(20 if gut else 1)
        except subprocess.TimeoutExpired:
            lauf.kill()
            lauf.wait(10)
        return gut


def fehlende_teile(ordner):
    """Auf sehr schlanken Linux-Systemen fehlt manchmal eine Bibliothek, zum Beispiel GTK 3."""
    if WINDOWS or not shutil.which("ldd"):
        return ""
    aus = "".join(
        subprocess.run(["ldd", str(ordner / n)], capture_output=True, text=True, env=os.environ | {"LD_LIBRARY_PATH": str(ordner)}).stdout
        for n in (EXE, "libxul.so", "libmozgtk.so")
    )
    return ", ".join(sorted(set(re.findall(r"^\s*(\S+) => not found", aus, re.M))))


@contextlib.contextmanager
def laeuft_weiter(zeige, von, bis, sekunden, text):
    """Bauen und Testen haben keinen Zwischenstand. Damit die Anzeige nicht steht, nähert sie sich langsam dem Ende."""
    genug = threading.Event()

    def male():
        beginn = time.monotonic()
        while not genug.wait(0.15):
            zeige(bis - (bis - von) * 0.5 ** ((time.monotonic() - beginn) * 2 / sekunden), text)

    zeige(von, text)
    maler = threading.Thread(target=male, daemon=True)
    maler.start()
    try:
        yield
    finally:
        genug.set()
        maler.join()


def gelernt():
    """Mozillas Schlüssel aus dem Firefox, das zuletzt eingebaut wurde. Nur gebraucht, wenn Mozilla sie einmal wechselt."""
    return [s for s in lies_stand().get("mozilla") or () if re.fullmatch(r"[\w+/]{683}=", str(s))]


def baue(zeige, bremse=0):
    """Firefox holen, Drazyx daraus bauen und testen. Danach liegt es fertig in bereit/."""
    if SYSTEMPAKET:
        paket = SYSTEMFIREFOX
    else:
        firefox = passende_version()
        paket = mozilla.lade(
            firefox, LAGER, lambda p: zeige(3 + p * 0.68, f"Firefox {firefox} wird von Mozilla geladen"), bremse=bremse, gelernt=gelernt()
        )
        for alt in LAGER.iterdir():
            if alt != paket:
                alt.unlink()
    halb = ORT / "halb"
    with laeuft_weiter(zeige, 71, 85, 6, "Drazyx wird gebaut"):
        raeume(halb)
        v, fehlt = bauen.baue(paket, halb)
    for f in fehlt:
        notiere(f"Hinweis: „{f}“ passt nicht zu Firefox {v['Version']} und wurde ausgelassen")
    with laeuft_weiter(zeige, 85, 98, 8, "Drazyx wird getestet"):
        heil = teste(halb)
    if not heil:
        fehlt = fehlende_teile(halb)
        raeume(halb)
        raise bauen.BauFehler("Der Selbsttest hat nicht geklappt" + (f". Dem System fehlt: {fehlt}" if fehlt else ""))
    if not SYSTEMPAKET:
        with contextlib.suppress(OSError, ValueError, mozilla.LadeFehler):  # dann bleibt es bei den bisherigen
            if neue := mozilla.schluessel_in(paket):
                schreib_stand(mozilla=neue)
    raeume(BEREIT)
    benenne(halb, BEREIT)
    notiere(f"Drazyx {bauen.VERSION} mit Firefox {v['Version']} ist fertig gebaut")


def tausche():
    """Neues Drazyx an die Stelle vom alten setzen. Klappt etwas nicht, bleibt das alte da."""
    if WINDOWS:
        import ctypes

        if ctypes.windll.user32.GetSystemMetrics(0x2000):  # Windows fährt gerade runter, da fehlt die Zeit
            return
    ersetze(BEREIT, PROGRAMM, ORT / "alt")
    da = angaben(PROGRAMM)
    schreib_stand(firefox=da.get("firefox"), drx=da.get("drx"))
    if WINDOWS:
        import winreg

        try:  # damit in „Installierte Apps“ die richtige Version steht
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, EINTRAG, 0, winreg.KEY_SET_VALUE) as k:
                winreg.SetValueEx(k, "DisplayVersion", 0, winreg.REG_SZ, da.get("drx", ""))
        except OSError:
            pass  # den Eintrag macht das Setup erst ganz am Ende
    else:  # daran erkennt der Befehl drazyx, ob er neu bauen muss
        (ORT / "stand").write_text(f"{da.get('basis')}-{da.get('drx')}\n")
    notiere(f"Drazyx {da.get('drx')} mit Firefox {da.get('firefox')} ist eingesetzt")


# ── Von DRX zu Drazyx ── Wer noch DRX installiert hat, findet den Browser nach dem Update unter seinem neuen Namen.


def nenne_verknuepfungen(von, nach):
    """Startmenü und Desktop unter Windows. Wo sie liegen, weiß nur Windows selbst, zum Beispiel in OneDrive."""
    import ctypes

    for nummer in (0x02, 0x10):
        puffer = ctypes.create_unicode_buffer(260)
        ctypes.windll.shell32.SHGetFolderPathW(None, nummer, None, 0, puffer)
        with contextlib.suppress(OSError):
            (Path(puffer.value) / f"{von}.lnk").replace(Path(puffer.value) / f"{nach}.lnk")


def heisse_neu():
    """Ordner und Kennungen bleiben, wie sie sind (siehe namen.py). Nur was man liest, ändert sich. Ist das schon so, passiert nichts."""
    if not namen.ALT or mozilla.als_zahl(angaben(PROGRAMM).get("drx") or "0") < (2, 5):
        return
    try:
        if WINDOWS:
            heisse_neu_windows()
        else:
            heisse_neu_linux()
    except OSError as e:
        notiere(f"Der neue Name steht noch nicht überall: {type(e).__name__}: {e}")


def heisse_neu_windows():
    import ctypes
    import winreg

    alt, neu = namen.HIER.eintrag, namen.NAME
    nenne_verknuepfungen(alt, neu)
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, EINTRAG) as k:
            if winreg.QueryValueEx(k, "DisplayName")[0] == neu:
                return
    except OSError:
        return  # das Setup ist noch nicht durch und trägt gleich selbst alles ein
    browser = rf"Software\Clients\StartMenuInternet\{alt}"
    arten = [rf"Software\Classes\Firefox{art}-{namen.HIER.haus}\Application" for art in ("URL", "HTML", "PDF")]
    for schluessel, werte in (
        (browser, [""]),
        (browser + r"\Capabilities", ["ApplicationName"]),
        *((art, ["ApplicationName", "ApplicationCompany"]) for art in arten),
        (EINTRAG, ["Publisher", "DisplayName"]),
    ):
        with contextlib.suppress(OSError), winreg.OpenKey(winreg.HKEY_CURRENT_USER, schluessel, 0, winreg.KEY_SET_VALUE) as k:
            for wert in werte:
                winreg.SetValueEx(k, wert, 0, winreg.REG_SZ, neu)
    ctypes.windll.shell32.SHChangeNotify(0x08000000, 0, None, None)  # Bescheid sagen, sonst zeigt Windows noch den alten Namen


def heisse_neu_linux():
    start, befehl = HIER / "drazyx", Path.home() / ".local/bin/drazyx"
    start.chmod(0o755)
    if not befehl.exists():
        befehl.unlink(missing_ok=True)
        befehl.symlink_to(start)
    menue = Path.home() / f".local/share/applications/{namen.HIER.programm}.desktop"
    if menue.is_file() and f"\nName={namen.NAME}\n" not in menue.read_text("utf-8"):
        vorlage = (HIER / "teile/drazyx.desktop").read_text("utf-8")
        menue.write_text(vorlage.replace("@START@", str(befehl)).replace("@KURZ@", namen.HIER.programm), "utf-8")
        if shutil.which("update-desktop-database"):
            subprocess.run(["update-desktop-database", str(menue.parent)], stderr=subprocess.DEVNULL)


# ── Neue Drazyx-Version (nur, wenn in adressen.json eine Adresse und ein Schlüssel stehen) ──


def neues_drx():
    """Neue Drazyx-Teile laden. Gibt True zurück, wenn sich etwas geändert hat."""
    eigene = adressen()
    adresse = eigene["updates"].rstrip("/")
    if not adresse or not eigene["schluessel"]:
        return False
    info = json.loads(mozilla.hole(adresse + "/drx.json", hoechstens=1 << 16))
    if mozilla.als_zahl(info["version"]) <= mozilla.als_zahl(bauen.VERSION):
        return False
    if not unterschrift.update_stimmt(eigene["schluessel"], info):
        raise mozilla.LadeFehler("Das Drazyx-Update hat keine gültige Unterschrift")
    if not re.fullmatch(r"[\w.-]+\.zip", info["datei"]):
        raise mozilla.LadeFehler("Seltsamer Dateiname im Update")
    LAGER.mkdir(exist_ok=True)
    paket = LAGER / "drx-teile.zip"
    paket.write_bytes(mozilla.hole(f"{adresse}/{info['datei']}", hoechstens=100 << 20, frist=900))
    if mozilla.summe(paket, "sha256") != info["sha256"]:
        paket.unlink()
        raise mozilla.LadeFehler("Das Drazyx-Update ist beschädigt, die Prüfsumme stimmt nicht")
    neu, alt = ORT / "technik.neu", ORT / "technik.alt"
    raeume(neu)
    with zipfile.ZipFile(paket) as z:
        for n in z.namelist():
            if n.startswith("/") or ".." in n.split("/") or ":" in n or "\\" in n:
                raise mozilla.LadeFehler("Unerlaubter Dateiname im Update")
        z.extractall(neu)
    paket.unlink()
    (ordner,) = neu.iterdir()  # im Paket steckt genau ein Ordner
    if (ordner / "VERSION").read_text().strip() != info["version"]:
        raise mozilla.LadeFehler("Im Drazyx-Update steckt die falsche Version")
    if WINDOWS:
        shutil.copy(ordner / "windows/zertifikate.pem", ordner / "zertifikate.pem")
    else:
        (ordner / "drazyx").chmod(0o755)
    # Läuft das neue Update-Skript überhaupt? Sonst käme Drazyx nie wieder an Updates
    probe = [sys.executable, "-X", "utf8", str(ordner / "aktualisieren.py"), "--help"]
    if subprocess.run(probe, stdout=subprocess.DEVNULL, **LEISE).returncode:
        raise mozilla.LadeFehler("Im Drazyx-Update steckt ein kaputtes Skript")
    ersetze(ordner, HIER, alt)
    raeume(neu)
    notiere(f"Drazyx {info['version']} geladen")
    return True


def uebernimm(name, zeige):
    """Daten aus einem anderen Browser holen. Geht das schief, ist Drazyx trotzdem fertig installiert, nur eben leer."""
    zeige(99, f"Deine Daten kommen aus {name}")
    try:
        import uebernehmen

        uebernehmen.hole(name)
        return f"Lesezeichen, Verlauf und Passwörter aus {name} sind schon drin."
    except Exception as e:
        notiere(f"Übernahme aus {name}: {type(e).__name__}: {e}")
        return f"Die Daten aus {name} ließen sich nicht übernehmen. Drazyx startet leer."


# ── Ablauf ──


def passende_version():
    """Das neueste Firefox, aber nie ein älteres als bisher: Damit ginge das Profil nicht mehr auf."""
    return max(mozilla.neueste(), angaben(PROGRAMM).get("firefox") or "0", key=mozilla.als_zahl)


def nachsehen(sofort):
    stand = lies_stand()
    if BEREIT.is_dir() or not sofort and time.time() < stand.get("naechste", 0):
        return
    try:
        try:
            neu = neues_drx()
        except Exception as e:
            # Die Sicherheitsupdates von Firefox dürfen nicht daran hängen, dass die Adresse von Drazyx gerade klemmt
            neu = False
            notiere(f"Neue Drazyx-Version ließ sich nicht holen: {type(e).__name__}: {e}")
        if neu and not SYSTEMPAKET:
            # Ab hier mit den neuen Skripten weiter
            umgebung = os.environ | {"DRX_SPERRE": "gehört schon uns"}
            subprocess.run([sys.executable, str(HIER / "aktualisieren.py"), "--bauen"], env=umgebung, check=True, **LEISE)
        elif not SYSTEMPAKET:
            da = angaben(PROGRAMM)
            if passende_version() != da.get("firefox") or da.get("drx") != bauen.VERSION:
                baue(lambda *_: None, bremse=5 << 20)
        schreib_stand(geprueft=int(time.time()), naechste=int(time.time()) + ABSTAND, fehler=None)
    except Exception as e:
        # Egal was schiefgeht: Das alte Drazyx läuft weiter, und später gibt es den nächsten Versuch
        # (nach einem gescheiterten Bau etwas später, sonst rechnet der Rechner alle zwei Stunden umsonst)
        fehler = stand.get("fehler") or {"seit": int(time.time())}
        pause = 12 if isinstance(e, bauen.BauFehler) else 2
        schreib_stand(naechste=int(time.time()) + pause * STUNDE, fehler=fehler | {"text": f"{type(e).__name__}: {e}"[:400]})
        notiere(f"Update hat nicht geklappt: {type(e).__name__}: {e}")


def warte_und_tausche(frei):
    """Drazyx geht gerade zu. Sobald sein letzter Prozess weg ist, kommt das Update an seinen Platz."""
    ende = time.time() + 60
    while BEREIT.is_dir() and time.time() < ende:
        if frei and not laeuft():  # sonst tauscht schon ein anderer Lauf
            try:
                tausche()
            except OSError as e:  # dann eben beim nächsten Mal, das bisherige Drazyx ist noch da
                notiere(f"Das Update ließ sich nicht einsetzen: {type(e).__name__}: {e}")
            return
        time.sleep(0.2)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for schalter in ("einrichten", "bauen", "tauschen", "starten", "sofort", "standard"):
        a.add_argument("--" + schalter, action="store_true")
    a.add_argument("--aus")
    a.add_argument("--fortschritt", type=Path)
    a.add_argument("--beenden", type=Path)
    a.add_argument("adressen", nargs="*")
    o = a.parse_args()
    if o.beenden:
        return beende(o.beenden.resolve())
    if o.standard:
        os.startfile("ms-settings:defaultapps?registeredAppUser=" + urllib.parse.quote(namen.HIER.eintrag))
        return 0
    os.chdir(ORT)  # nicht in programm/ stehen bleiben, sonst lässt Windows den Ordner nicht tauschen

    def zeige(prozent, text):
        if o.fortschritt:
            # In Hundertsteln, damit die Linie im Setup weich läuft
            halb = o.fortschritt.with_suffix(".neu")
            halb.write_bytes(f"{round(prozent * 100)}\r\n{text}\r\n".encode("utf-16le"))
            for _ in range(20):
                try:
                    halb.replace(o.fortschritt)
                    break
                except OSError:  # der Installer liest gerade
                    time.sleep(0.05)
        elif prozent < 0:
            print("\n" + text)
        elif sys.stdout:
            print(f"\r{int(prozent):3} %  {text:<60}", end="" if prozent < 100 else "\n", flush=True)

    with Sperre() as frei:
        frei = frei or "DRX_SPERRE" in os.environ
        if o.einrichten or o.bauen:
            if not frei:
                zeige(-1, "Drazyx baut gerade schon ein Update. Warte kurz und versuch es noch mal.")
                return 1
            try:
                adressen()
                baue(zeige)
                if o.einrichten:
                    zeige(98, "Drazyx wird eingesetzt")
                    tausche()
                    heisse_neu()
                    schreib_stand(geprueft=int(time.time()), naechste=int(time.time()) + ABSTAND, fehler=None)
                zeige(100, uebernimm(o.aus, zeige) if o.aus else "" if o.fortschritt else "Fertig")
                return 0
            except Exception as e:
                notiere(f"Fehler: {type(e).__name__}: {e}")
                zeige(-1, str(e))
                return 1
        if o.tauschen:
            warte_und_tausche(frei)
        elif frei:
            # Im Hintergrund mit niedriger Priorität, damit nebenbei kein Spiel ruckelt
            if WINDOWS:
                import ctypes

                ctypes.windll.kernel32.SetPriorityClass(ctypes.c_void_p(-1), 0x4000)
            else:
                os.nice(10)
            nachsehen(o.sofort)
            if BEREIT.is_dir() and not laeuft():
                tausche()
    heisse_neu()
    if o.starten:
        start = [str(PROGRAMM / EXE)] if WINDOWS else ["bash", str(HIER / "drazyx")]
        subprocess.Popen([*start, *o.adressen], start_new_session=not WINDOWS)
    return 0


if __name__ == "__main__":
    sys.exit(main())
