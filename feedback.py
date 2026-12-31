#!/usr/bin/env python3
"""Verbindet Drazyx mit einem Kanal auf Discord und schickt neue Versionen an alle, die dein Drazyx haben.

  drazyx --feedback          fragt nach der Webhook-Adresse, richtet den Weg dorthin ein und schickt eine Testnachricht
  drazyx --feedback weg      trennt die Verbindung wieder
  drazyx --verteilen         legt die Drazyx-Version, die gerade installiert ist, für alle anderen bereit
  drazyx --webseite          lädt die Webseite hoch, mit dieser Version zum Herunterladen (siehe webseite.py)
  drazyx --schluessel        gibt dem Schlüssel, mit dem du Updates unterschreibst, ein Passwort oder ändert es

Es gibt zwei Wege. Über einen Briefkasten bei Cloudflare (briefkasten/) bleibt die Webhook-Adresse geheim, damit kann man
Drazyx auch veröffentlichen. Dort liegen auch die Updates, unterschrieben mit einem Schlüssel, der nur auf diesem Rechner ist (schluessel.py).
Direkt geht es ohne Konto, aber dann steckt die Adresse in jedem Drazyx, das man verschickt, und Updates gibt es keine.

Danach liegen in „Drazyx für Freunde“ im Download-Ordner die Pakete zum Verschicken, in denen alles schon eingetragen ist.
"""
import contextlib
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid
import zipfile
from pathlib import Path

import mozilla
import schluessel
import unterschrift
import webseite

HIER = Path(__file__).resolve().parent
ORT = HIER.parent
VERSION = (HIER / "VERSION").read_text().strip()
WEBHOOK = re.compile(r"https://(?:(?:ptb|canary)\.)?discord(?:app)?\.com/api(?:/v\d+)?/webhooks/\d+/[\w-]+")
MARKE, BLOCK = b"DRX-ADRESSEN=", 768  # so findet das Windows-Setup die Adressen an seinem eigenen Ende
NAME = "drazyx-feedback"
TEST = "Ab jetzt landet hier, was jemand in Drazyx unter „Feedback“ schreibt."
NOCHMAL = "drazyx --" + (sys.argv[1] if sys.argv[1:2] in (["verteilen"], ["webseite"]) else "feedback")

WOHER = """
So bekommst du die Webhook-Adresse, am PC in der Discord-App oder auf discord.com:
  1. Auf deinem Server oben links auf den Servernamen klicken, dann auf „Servereinstellungen“.
  2. Links auf „Integrationen“, dann auf „Webhook erstellen“ (gibt es schon welche: „Webhooks“, „Neuer Webhook“).
  3. Den neuen Webhook anklicken und den Kanal wählen, am besten einen, den nur du und deine Mods sehen.
  4. Auf „Webhook-URL kopieren“ klicken. Taucht unten „Änderungen speichern“ auf, das auch anklicken.
"""
WEGE = """
Wie soll Drazyx dort hineinschreiben?
  1  Über einen Briefkasten im Internet. Die Webhook-Adresse bleibt geheim, und wer spammt, wird gebremst.
     Außerdem bekommen alle, die dein Drazyx haben, neue Versionen von allein. Kostet nichts, braucht ein Konto bei Cloudflare.
  2  Direkt. Geht sofort, ist aber nur etwas unter Freunden: Die Adresse steckt dann in jedem Drazyx.
"""


class GehtNicht(Exception):
    pass


# ── Discord ──


def rufe(adresse, daten=None, art="application/json", methode=None, ausweis=None):
    """Gibt (Status, Antwort) zurück. Ohne Netz ist der Status 0 und die Antwort der Grund."""
    # Den Namen, mit dem sich Python sonst meldet, lässt Discord nicht herein
    kopf = {"User-Agent": f"Drazyx/{VERSION}"} | ({"Content-Type": art} if daten is not None else {})
    if ausweis:
        kopf["Authorization"] = f"Bearer {ausweis}"
    try:
        anfrage = urllib.request.Request(adresse, daten, kopf, method=methode)
        with urllib.request.urlopen(anfrage, timeout=30, context=mozilla._sicher()) as a:
            status, text = a.status, a.read(4 << 20)
    except urllib.error.HTTPError as e:
        status, text = e.code, e.read(4 << 20)
    except OSError as e:
        return 0, {"grund": str(e)}
    try:
        inhalt = json.loads(text)
    except ValueError:
        inhalt = {}
    return status, inhalt if isinstance(inhalt, dict) else {}


def pruefe_webhook(adresse):
    """Fragt Discord, ob es den Webhook gibt, ohne etwas in den Kanal zu schreiben."""
    status, inhalt = rufe(adresse)
    if status == 200:
        return None
    if status in (401, 404):
        return "Diesen Webhook gibt es nicht. Kopier die Adresse noch mal komplett aus Discord."
    return f"Discord ist gerade nicht erreichbar ({inhalt.get('grund') or f'Fehler {status}'})."


def teste_direkt(webhook):
    nachricht = {
        "username": "Drazyx Feedback",
        "allowed_mentions": {"parse": []},
        "embeds": [{"title": "Verbunden", "description": TEST, "color": 0xDFEEFF, "footer": {"text": f"Drazyx {VERSION}"}}],
    }
    status, inhalt = rufe(webhook + "?wait=true", json.dumps(nachricht).encode())
    if inhalt.get("code") == 220001:  # Forum-Kanal: Jede Nachricht braucht eine Überschrift
        status, inhalt = rufe(webhook + "?wait=true", json.dumps(nachricht | {"thread_name": "Verbunden"}).encode())
    if status not in (200, 204):
        raise GehtNicht(f"Discord nimmt die Nachricht nicht an (Fehler {status}).")


# ── Briefkasten ──


def werkzeug():
    """Wrangler, das Werkzeug von Cloudflare. Es kommt in genau der Fassung, die in briefkasten/werkzeug steht, mit einer Prüfsumme zu
    jedem der rund hundert Teile. Nähme man immer das Neueste, reichte es, eins davon zu kapern, und beim nächsten Verteilen liefe
    fremder Code auf diesem PC, während du das Passwort für deinen Schlüssel eintippst."""
    plan = HIER / "briefkasten/werkzeug"
    fassung = hashlib.sha256((plan / "package-lock.json").read_bytes()).hexdigest()[:12]
    lager = Path(os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache") / "drazyx-werkzeug"
    return plan, lager / fassung, lager / fassung / "node_modules/.bin/wrangler"


def wrangler(ordner, *befehl, **mehr):
    umgebung = os.environ | {
        "WRANGLER_SEND_METRICS": "false",
        "WRANGLER_HIDE_BANNER": "true",
        "WRANGLER_OUTPUT_FILE_PATH": str(ordner / "ausgabe.jsonl"),
    }
    return subprocess.run([str(werkzeug()[2]), *befehl], cwd=ordner, env=umgebung, **mehr)


def name_vom(briefkasten):
    """Einer, der schon steht, behält seinen Namen: An seiner Adresse hängen alle, die den Browser schon haben."""
    steht = re.match(r"https://([\w-]+)\.[\w-]+\.workers\.dev", briefkasten)
    return steht[1] if steht else NAME


@contextlib.contextmanager
def anmeldung(ordner, bisher):
    """Meldet sich bei Cloudflare an, wenn es nötig ist, und danach wieder ab. So bleibt kein offener Zugang zurück."""
    schon_da = wrangler(ordner, "whoami", "--json", capture_output=True).returncode == 0
    if not schon_da:
        print("\nGleich geht im Browser eine Seite von Cloudflare auf.")
        if bisher:
            print("  Nimm dort das Konto, in dem dein Briefkasten steht.")
        else:
            print("  Noch kein Konto? Leg dort eins an (kostenlos) und klick auf den Link in der Mail, die dann kommt.")
        print("  Danach auf der Seite erlauben, dass „Wrangler“ zugreifen darf („Allow“).")
        input("Enter drücken, wenn es losgehen soll: ")
        if wrangler(ordner, "login").returncode:
            raise GehtNicht(f"Die Anmeldung bei Cloudflare hat nicht geklappt. Starte noch mal  {NOCHMAL}")
    try:
        waehle_konto(ordner, bisher)
        yield
    finally:
        if not schon_da:
            wrangler(ordner, "logout", capture_output=True)


def frage_cloudflare(ordner):
    """Gibt eine Funktion zurück, die etwas im Konto nachsieht oder ändert. None, wenn das ohne Ausweis nicht geht."""
    lauf = wrangler(ordner, "auth", "token", "--json", capture_output=True, text=True)
    try:
        ausweis = json.loads(lauf.stdout[lauf.stdout.index("{") :])["token"]
    except (ValueError, KeyError):
        return None
    api = os.environ.get("CLOUDFLARE_API_BASE_URL", "https://api.cloudflare.com/client/v4")
    return lambda pfad, daten=None: rufe(api + pfad, daten and json.dumps(daten).encode(), methode="PUT" if daten else None, ausweis=ausweis)


def waehle_konto(ordner, bisher):
    """Steht der Briefkasten schon, muss es das Konto sein, in dem er steht. Sonst gäbe es einen zweiten, von dem kein Drazyx weiß.
    Ein neues Konto hat noch keine eigene Adresse. Cloudflare würde auf Englisch danach fragen, das geht auch ohne.
    Der Name ist zufällig und nicht der vom Konto, denn die Adresse kann später jeder sehen."""
    frage = frage_cloudflare(ordner)
    if not frage:
        return
    namen = {}
    for konto in frage("/accounts")[1].get("result") or []:
        status, inhalt = frage(f"/accounts/{konto['id']}/workers/subdomain")
        if status in (200, 404):
            namen[konto["id"]] = (inhalt.get("result") or {}).get("subdomain") or ""
    alt = re.search(r"\.([\w-]+)\.workers\.dev", bisher)
    if alt and namen:
        passend = [kennung for kennung, name in namen.items() if name == alt[1]]
        if not passend:
            raise GehtNicht(
                "Das ist ein anderes Konto bei Cloudflare als das, in dem dein Briefkasten steht. "
                f"Öffne dash.cloudflare.com, melde dich ab und mit dem richtigen Konto wieder an. Starte dann noch mal  {NOCHMAL}\n"
                "(Soll er in ein anderes Konto umziehen, trenn ihn erst mit  drazyx --feedback weg)"
            )
        os.environ["CLOUDFLARE_ACCOUNT_ID"] = passend[0]
    elif len(namen) == 1 and "" in namen.values():
        frage(f"/accounts/{next(iter(namen))}/workers/subdomain", {"subdomain": f"drazyx-{uuid.uuid4().hex[:6]}"})


HINDERNISSE = {  # was Cloudflare auf Englisch meldet, und was der Nutzer dann tun muss
    "code: 10034]": (
        "Cloudflare macht erst weiter, wenn deine E-Mail-Adresse bestätigt ist.\n"
        "  Klick auf den Link in der Mail von Cloudflare, schau auch im Spam-Ordner.\n"
        "  Kam keine, schickt dash.cloudflare.com eine neue: oben auf „Resend“ klicken."
    ),
    "externally managed DNS records": (
        f"Unter {webseite.DOMAIN} steht bei Cloudflare noch ein alter Eintrag, meistens die leere Seite vom Verkäufer der Domain.\n"
        f"  Öffne dash.cloudflare.com, klick auf {webseite.DOMAIN}, dann links auf „DNS“ und „Records“.\n"
        f"  Beim Eintrag „A“ mit dem Namen {webseite.DOMAIN} auf „Edit“ klicken, dann auf „Delete“ und noch mal auf „Delete“."
    ),
}


def lade_hoch(ordner, was, *mehr):
    """Gibt die Adresse zurück, die Cloudflare dafür nennt."""
    while True:
        lauf = wrangler(ordner, "deploy", *mehr, capture_output=True, text=True, encoding="utf-8", errors="replace", stdin=subprocess.DEVNULL)
        if not lauf.returncode:
            break
        hinweis = next((text for meldung, text in HINDERNISSE.items() if meldung in lauf.stdout + lauf.stderr), None)
        if hinweis:
            print("\n" + hinweis)
            input("Enter drücken, wenn das erledigt ist: ")
            print("Versuche es noch mal …", flush=True)
            continue
        # Woran es sonst liegt, sagt Cloudflare selbst am besten. Und wenn es etwas fragt, kann man so antworten
        if wrangler(ordner, "deploy", *mehr).returncode:
            raise GehtNicht(f"{was} ließ sich nicht hochladen. Warum, steht in den Zeilen darüber. Danach noch mal  {NOCHMAL}")
        break
    treffer = re.search(r"https://[\w.-]+\.workers\.dev", (ordner / "ausgabe.jsonl").read_text("utf-8"))
    return treffer and treffer[0] + "/"


def hole_werkzeug():
    if not shutil.which("npm") and shutil.which("pacman") and schluessel.frage_ja("Dafür fehlt noch das Paket npm. Jetzt installieren?"):
        subprocess.run(["sudo", "pacman", "-S", "--needed", "npm"])
    if not shutil.which("npm"):
        raise GehtNicht(f"Dafür braucht es npm (Node.js). Installier es und starte noch mal  {NOCHMAL}")
    plan, ort, programm = werkzeug()
    if programm.exists():
        return
    print("\nHole das Werkzeug von Cloudflare. Beim ersten Mal dauert das ein bisschen.", flush=True)
    shutil.rmtree(ort.parent, ignore_errors=True)  # auch das von früher
    halb = ort.with_suffix(".neu")
    shutil.copytree(plan, halb)
    # Skripte, die Pakete beim Installieren starten wollen, bleiben aus: So kommt Schadcode am häufigsten auf Rechner
    if subprocess.run(["npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund", "--no-update-notifier", "--loglevel=error"], cwd=halb).returncode:
        raise GehtNicht(f"Das Werkzeug von Cloudflare ließ sich nicht laden. Bist du online? Starte dann noch mal  {NOCHMAL}")
    halb.rename(ort)


def teste_briefkasten(adresse):
    grenze = uuid.uuid4().hex
    daten = json.dumps({"art": "test", "text": TEST, "angaben": f"Drazyx {VERSION}"})
    formular = f'--{grenze}\r\nContent-Disposition: form-data; name="daten"\r\n\r\n{daten}\r\n--{grenze}--\r\n'
    for pause in (3, 6, 12, 0):  # ein frisch aufgestellter Briefkasten braucht manchmal noch einen Moment
        status, inhalt = rufe(adresse, formular.encode(), f"multipart/form-data; boundary={grenze}")
        if status in (200, 400, 429) or not pause:
            break
        time.sleep(pause)
    if status != 200:
        raise GehtNicht(f"Der Briefkasten steht, aber die Testnachricht kam nicht durch ({inhalt.get('grund') or status}).")


def lege_updates(ordner):
    """Das Paket mit dieser Drazyx-Version, unterschrieben. Gibt den öffentlichen Schlüssel dazu zurück."""
    paket = finde(downloads(), "Drazyx-Linux*.zip", version_linux)
    if not paket:
        raise GehtNicht(f"Drazyx-Linux.zip in Version {VERSION} liegt nicht in {downloads()}. Lade es dorthin und starte noch mal  {NOCHMAL}")
    geheim = schluessel.hole(bool(lies(ORT / "adressen.json").get("schluessel")))
    ordner.mkdir(parents=True)
    shutil.copy(paket, ordner / "Drazyx-Linux.zip")
    info = {"version": VERSION, "datei": "Drazyx-Linux.zip", "sha256": hashlib.sha256(paket.read_bytes()).hexdigest()}
    (ordner / "drx.json").write_text(json.dumps(unterschrift.unterschreibe_update(geheim, info), indent=1) + "\n")
    return unterschrift.oeffentlich(geheim).hex()


def stelle_auf(webhook=None, bisher=""):
    """Bringt den Briefkasten mit der neuesten Drazyx-Version ins Internet. Ohne webhook behält er den, den er schon hat.
    Gibt zurück, was danach in adressen.json gehört."""
    hole_werkzeug()
    with tempfile.TemporaryDirectory(prefix="drx-briefkasten-") as t:
        ordner = Path(t)  # darf nur dieser Nutzer lesen, und am Ende ist er weg
        for name in ("briefkasten.js", "wrangler.jsonc"):
            shutil.copy(HIER / "briefkasten" / name, ordner)
        plan = ordner / "wrangler.jsonc"
        plan.write_text(plan.read_text("utf-8").replace(f'"{NAME}"', f'"{name_vom(bisher)}"'), "utf-8")
        oeffentlich = lege_updates(ordner / "dateien/updates")
        geheim = ordner / "geheim.json"
        if webhook:
            geheim.write_text(json.dumps({"WEBHOOK": webhook}))

        with anmeldung(ordner, bisher):
            print("\nStelle den Briefkasten auf …" if webhook else f"\nLege Drazyx {VERSION} in den Briefkasten …", flush=True)
            adresse = lade_hoch(ordner, "Der Briefkasten", *(("--secrets-file", geheim.name) if webhook else ()))
    if not adresse:
        raise GehtNicht(f"Cloudflare hat keine Adresse für den Briefkasten genannt. Starte noch mal  {NOCHMAL}")
    if webhook:
        print(f"Er steht: {adresse}")
        if not re.search(r"\.(drx|drazyx)-", adresse):
            print("Diese Adresse kann jeder sehen, der Drazyx hat. Stört dich etwas am Namen, änderst du ihn bei Cloudflare unter „Workers“.")

    print("Warte, bis alles erreichbar ist ", end="", flush=True)
    ende = time.time() + 300  # eine ganz neue Adresse braucht manchmal ein paar Minuten
    while True:
        updates = rufe(adresse + "updates/drx.json")[1].get("version") == VERSION
        bereit = rufe(adresse)[1].get("bereit")
        if updates and bereit:
            print(" da.")
            return {"feedback": adresse, "updates": adresse + "updates", "schluessel": oeffentlich}
        if updates and bereit is False and not webhook:
            print()
            raise GehtNicht("Der Briefkasten kennt deinen Webhook nicht mehr. Starte  drazyx --feedback  und trag ihn neu ein.")
        if time.time() > ende:
            print()
            raise GehtNicht(f"{adresse} antwortet noch nicht. Warte ein paar Minuten und starte dann noch mal  {NOCHMAL}")
        print(".", end="", flush=True)
        time.sleep(4)


# ── Eintragen ──


def lies(datei):
    try:
        return json.loads(datei.read_text("utf-8"))
    except (OSError, ValueError):
        return {}


def trage_ein(neu):
    for datei in (ORT / "adressen.json", HIER / "adressen.json"):
        daten = {k: w for k, w in lies(datei).items() if k != "getrennt"} | neu
        halb = datei.with_suffix(".neu")
        halb.write_text(json.dumps(daten, indent=2) + "\n", "utf-8")
        halb.replace(datei)


# ── Pakete für Freunde ──


def stempel(setup, adressen):
    """Hängt die Adressen hinten an das fertige Setup. Windows stört das nicht, und das Setup liest sie dort beim Installieren."""
    if MARKE in setup[-BLOCK:]:
        setup = setup[:-BLOCK]
    zeile = b"\r\n" + MARKE + json.dumps(adressen).encode("ascii") + b"\r\n"
    if len(zeile) > BLOCK:
        raise GehtNicht("Die Adresse ist zu lang.")
    return setup + zeile.rjust(BLOCK)


def neu_packen(alt, neu, aendere):
    """Zip kopieren und dabei einzelne Dateien ändern."""
    halb = neu.with_suffix(".teil")
    with zipfile.ZipFile(alt) as a, zipfile.ZipFile(halb, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as n:
        for eintrag in a.infolist():
            daten = a.read(eintrag)
            n.writestr(eintrag, aendere[eintrag.filename](daten) if eintrag.filename in aendere else daten)
    halb.replace(neu)


def version_linux(z):
    return z.read("drazyx/VERSION").decode().strip()


def version_windows(z):
    return re.search(r"Drazyx ([\d.]+)", z.read("Anleitung.txt").decode("utf-8-sig"))[1]


def finde(ordner, muster, version):
    """Das neueste Paket mit genau dieser Drazyx-Version, auch wenn der Browser es „Drazyx-Linux(2).zip“ genannt hat."""
    for datei in sorted(ordner.glob(muster), key=lambda d: d.stat().st_mtime, reverse=True):
        try:
            with zipfile.ZipFile(datei) as z:
                if version(z) == VERSION:
                    return datei
        except (OSError, KeyError, TypeError, ValueError, zipfile.BadZipFile):
            continue
    return None


def downloads():
    try:
        ort = subprocess.run(["xdg-user-dir", "DOWNLOAD"], capture_output=True, text=True).stdout.strip()
    except OSError:
        ort = ""
    return Path(ort) if ort and Path(ort).is_dir() and Path(ort) != Path.home() else Path.home() / "Downloads"


def packe_in(ziel):
    """Legt die Pakete dieser Version in den Ordner ziel, mit allen Adressen darin. Gibt zurück, was da ist und was fehlt."""
    adressen = {k: w for k, w in lies(ORT / "adressen.json").items() if w and k in ("updates", "feedback", "schluessel")}
    pakete = [
        ("Drazyx-Windows.zip", "Drazyx-Windows*.zip", version_windows, {"Drazyx-Setup.exe": lambda d: stempel(d, adressen)}),
        ("Drazyx-Linux.zip", "Drazyx-Linux*.zip", version_linux, {"drazyx/adressen.json": lambda d: (json.dumps(json.loads(d) | adressen, indent=2) + "\n").encode()}),
    ]
    funde = {name: finde(downloads(), muster, version) for name, muster, version, _ in pakete}
    # Stehen in dieser Version von Haus aus schon dieselben Adressen, bleiben die Pakete, wie sie sind. So passen sie weiter zur
    # Prüfsumme auf GitHub, und eine Unterschrift am Setup bleibt gültig
    passt = False
    if funde["Drazyx-Linux.zip"]:
        with zipfile.ZipFile(funde["Drazyx-Linux.zip"]) as z:
            passt = json.loads(z.read("drazyx/adressen.json")) == adressen
    fertig, fehlt = [], []
    for name, _, _, aendere in pakete:
        if not funde[name]:
            fehlt.append(name)
            continue
        ziel.mkdir(exist_ok=True)
        if passt:
            shutil.copyfile(funde[name], ziel / name)
        else:
            neu_packen(funde[name], ziel / name, aendere)
        fertig.append(name)
    return fertig, fehlt


def packe():
    ziel = downloads() / "Drazyx für Freunde"
    fertig, fehlt = packe_in(ziel)
    if fertig:
        print(f"\nZum Verschicken, da ist alles schon eingetragen:\n  {ziel}")
        for name in fertig:
            print(f"    {name:<19} für {'Windows' if 'Windows' in name else 'Linux'}")
    for name in fehlt:
        print(f"\n{name} in Version {VERSION} liegt nicht in {downloads()}. Lade es dorthin und starte noch mal  {NOCHMAL}")


# ── Webseite ──


def lade_webseite_hoch(bisher):
    """Baut die Webseite mit den Paketen dieser Version und bringt sie ins Internet: erst unter einer Adresse von Cloudflare,
    und sobald die Domain dort angekommen ist, unter der eigenen."""
    angaben = webseite.angaben()
    hole_werkzeug()
    domain = webseite.DOMAIN
    with tempfile.TemporaryDirectory(prefix="drazyx-webseite-") as t:
        ordner = Path(t)
        fehlt = packe_in(ordner / "pakete")[1]
        if fehlt:
            raise GehtNicht(f"{' und '.join(fehlt)} in Version {VERSION} liegt nicht in {downloads()}. Lade alles dorthin und starte noch mal  {NOCHMAL}")
        with zipfile.ZipFile(ordner / "pakete/Drazyx-Windows.zip") as z:
            setup = z.read("Drazyx-Setup.exe")
        webseite.baue(ordner / "seite", setup, (ordner / "pakete/Drazyx-Linux.zip").read_bytes(), angaben)

        with anmeldung(ordner, bisher):
            frage = frage_cloudflare(ordner)
            zone = next(iter(frage and frage(f"/zones?name={domain}")[1].get("result") or []), {})
            fertig = zone.get("status") == "active"
            (ordner / "wrangler.json").write_text(json.dumps(webseite.plan("seite", fertig)))
            print("\nLade die Webseite hoch …", flush=True)
            adresse = lade_hoch(ordner, "Die Webseite")
    if fertig:
        adresse = f"https://{domain}/"
    if not adresse:
        raise GehtNicht(f"Cloudflare hat keine Adresse für die Webseite genannt. Starte noch mal  {NOCHMAL}")
    webseite.merke(steht=True)

    print("Warte, bis sie erreichbar ist ", end="", flush=True)
    ende = time.time() + 300
    while not webseite.antwortet(adresse) and time.time() < ende:
        print(".", end="", flush=True)
        time.sleep(4)
    if time.time() >= ende:
        print(
            f"\nHochgeladen ist sie, aber von hier aus noch nicht zu sehen: {adresse}\n"
            "Bei einer neuen Adresse kann das bis zu einem Tag dauern. So lange merkt sich dein Internet manchmal noch die alte.\n"
            "Am Handy ohne WLAN siehst du sie meistens schon."
        )
    else:
        print(f" da.\n\nDeine Webseite:  {adresse}")
    if not fertig:
        print(webseite.was_fehlt(zone))
    return 0


def frage_webhook():
    print(WOHER)
    while True:
        treffer = WEBHOOK.search(input("Adresse einfügen (Strg+Umschalt+V) und Enter drücken: ").strip())
        if not treffer:
            print("Das ist keine Webhook-Adresse. Sie fängt mit https://discord.com/api/webhooks/ an.\n")
            continue
        fehler = pruefe_webhook(treffer[0])
        if not fehler:
            return treffer[0]
        print(fehler + "\n")


def trenne(bisher):
    trage_ein({"feedback": "", "updates": "", "getrennt": True})
    print("Getrennt. Feedback aus deinem Drazyx landet wieder in der Zwischenablage.")
    if bisher and not WEBHOOK.fullmatch(bisher):
        print("Soll es bei allen aufhören, muss der Briefkasten weg.")
        if input("Briefkasten bei Cloudflare löschen? [j/N] ").strip().lower().startswith("j"):
            hole_werkzeug()
            with tempfile.TemporaryDirectory() as t:
                wrangler(Path(t), "delete", "--name", name_vom(bisher))
    elif bisher:
        print("Soll es bei allen aufhören, lösch den Webhook in Discord.")
    return 0


def verteile(bisher):
    if not bisher or WEBHOOK.fullmatch(bisher):
        raise GehtNicht("Dafür braucht es den Briefkasten. Stell ihn erst auf, mit  drazyx --feedback  und der Wahl 1.")
    auch_webseite = webseite.gemerkt().get("steht")
    hole_werkzeug()
    with tempfile.TemporaryDirectory() as t, anmeldung(Path(t), bisher) if auch_webseite else contextlib.nullcontext():  # einmal anmelden reicht für beides
        trage_ein(stelle_auf(bisher=bisher))
        print(f"\nFertig. Wer deinen Browser schon hat, bekommt Drazyx {VERSION} innerhalb von einem Tag von allein.")
        if auch_webseite:
            try:
                lade_webseite_hoch(bisher)
            except GehtNicht as e:
                print(f"\nNur auf der Webseite liegt noch die alte Version. {e}\nDie lädst du einzeln hoch mit  drazyx --webseite")
    packe()
    return 0


def main():
    if sys.argv[1:] == ["schluessel"]:
        return schluessel.verwalte()
    if not (ORT / "programm").is_dir():
        raise GehtNicht("Installier Drazyx erst mit  bash install.sh  und starte dann  drazyx --feedback")
    bisher = lies(ORT / "adressen.json").get("feedback") or lies(HIER / "adressen.json").get("feedback") or ""
    if sys.argv[1:] == ["weg"]:
        return trenne(bisher)
    if sys.argv[1:] == ["verteilen"]:
        return verteile(bisher)
    if sys.argv[1:2] == ["webseite"]:
        if sys.argv[2:] == ["impressum"]:
            webseite.angaben(neu=True)
        return lade_webseite_hoch("" if WEBHOOK.fullmatch(bisher) else bisher)

    print("\nDrazyx-Feedback mit Discord verbinden")
    direkt = WEBHOOK.fullmatch(bisher)
    if direkt:
        print("\nDein Drazyx schreibt gerade direkt in den Kanal. Besser ist ein Briefkasten, den kannst du jetzt aufstellen.")
        print("Nimm dafür am besten einen neuen Webhook und lösch den alten, denn der steckt schon in jedem verschickten Drazyx.")
    elif bisher:
        print(f"\nDein Briefkasten steht schon: {bisher}")
        print("(Eine neue Drazyx-Version schickst du mit  drazyx --verteilen  an alle.)")
        if schluessel.frage_ja("Alles so lassen und nur die Pakete für Freunde neu machen?"):
            packe()
            return 0
        print("Dann trag jetzt eine neue Webhook-Adresse ein. Jedes Drazyx schreibt danach dorthin, ohne Update.")
    webhook = frage_webhook()

    weg = "1"
    if direkt or not bisher:
        print(WEGE)
        while (weg := input("1 oder 2 (Enter nimmt 1): ").strip() or "1") not in ("1", "2"):
            pass
    if weg == "1":
        neu = stelle_auf(webhook, "" if direkt else bisher)
        trage_ein(neu)  # erst merken, dann testen: Hakt es gerade nur bei Discord, muss man nicht von vorn anfangen
        teste_briefkasten(neu["feedback"])
    else:
        trage_ein({"feedback": webhook, "updates": ""})
        teste_direkt(webhook)
    print("\nFertig. Schau in deinen Kanal, da steht jetzt eine Testnachricht.")
    print("In Drazyx geht es ab dem nächsten neuen Tab, unten links auf „Feedback“.")
    packe()
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (EOFError, KeyboardInterrupt):
        print("\nAbgebrochen, es hat sich nichts geändert.")
        sys.exit(1)
    except (GehtNicht, schluessel.KeinSchluessel, OSError, zipfile.BadZipFile) as e:
        sys.exit(f"Fehler: {e}")
