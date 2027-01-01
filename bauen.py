#!/usr/bin/env python3
"""Baut den Browser Drazyx aus einem Firefox.

Firefox liefert die Engine, hier kommen Name, Logo, Look, Startseite und
Datenschutz dazu. Dauert ein paar Sekunden und läuft nach jedem
Firefox-Update von allein noch mal.

  bauen.py --ziel ORDNER [--quelle QUELLE] [--alt]

Die Quelle ist entweder der Ordner vom installierten Firefox (Arch, CachyOS)
oder ein Paket direkt von Mozilla (.mar), das mozilla.py geladen hat.
Mit --alt entsteht es so, wie es alle haben, die es schon als DRX kannten (siehe namen.py).
"""
import argparse
import base64
import hashlib
import json
import re
import shutil
import struct
import subprocess
import sys
import time
import zlib
from pathlib import Path

import namen
from mozilla import LadeFehler, entpacke
from programm_win import ExeFehler, baue_exe

HIER = Path(__file__).resolve().parent
TEILE = HIER / "teile"
VERSION = (HIER / "VERSION").read_text().strip()
TEXT = {"encoding": "utf-8"}


class BauFehler(Exception):
    pass


class Omni(dict):
    """Name → Inhalt. „vorab“ nennt die Dateien, die der Browser schon beim Start braucht."""

    vorab = frozenset()


def lies_omni(pfad):
    """omni.ja lesen. Mozilla legt das Inhaltsverzeichnis an den Anfang,
    damit kommt Pythons zipfile nicht klar."""
    b = pfad.read_bytes()
    reicht_bis = struct.unpack("<I", b[:4])[0] if b[4:8] == b"PK\x01\x02" else 0
    ende = b.rfind(b"PK\x05\x06")
    if ende < 0:
        raise BauFehler(f"{pfad} ist kein Archiv")
    anzahl, _, p = struct.unpack("<HII", b[ende + 10 : ende + 20])
    dateien, vorab = Omni(), set()
    for _ in range(anzahl):
        if b[p : p + 4] != b"PK\x01\x02":
            raise BauFehler(f"{pfad}: Inhaltsverzeichnis kaputt")
        art = struct.unpack("<H", b[p + 10 : p + 12])[0]
        crc, klein, gross, n, x, k = struct.unpack("<IIIHHH", b[p + 16 : p + 34])
        ort = struct.unpack("<I", b[p + 42 : p + 46])[0]
        name = b[p + 46 : p + 46 + n].decode()
        p += 46 + n + x + k
        if name.endswith("/"):
            continue
        n2, x2 = struct.unpack("<HH", b[ort + 26 : ort + 30])
        daten = b[ort + 30 + n2 + x2 : ort + 30 + n2 + x2 + klein]
        if art == 8:
            daten = zlib.decompress(daten, -15)
        elif art != 0:
            raise BauFehler(f"{pfad}: {name} ist unbekannt gepackt ({art})")
        if len(daten) != gross or zlib.crc32(daten) != crc:
            raise BauFehler(f"{pfad}: {name} ist beschädigt")
        dateien[name] = daten
        if ort < reicht_bis:
            vorab.add(name)
    dateien.vorab = frozenset(vorab)
    return dateien


def schreib_omni(pfad, dateien, vorab=()):
    """So wie Mozilla: vorne das Inhaltsverzeichnis, gleich dahinter alles, was der Start braucht, und ganz am Anfang,
    bis wohin das reicht. Das holt der Browser dann in einem Zug von der Platte statt in tausend kleinen Stücken."""
    reihe = sorted(dateien, key=lambda name: name not in vorab)  # behält sonst Mozillas Reihenfolge
    datum = (2010 - 1980) << 9 | 1 << 5 | 1
    koepfe, verzeichnis, ort, start_bis = [], [], 0, 0
    for name in reihe:
        daten, n = dateien[name], name.encode()
        kopf = struct.pack("<HHHHHIIIHH", 10, 0, 0, 0, datum, zlib.crc32(daten), len(daten), len(daten), len(n), 0)
        koepfe.append(b"PK\x03\x04" + kopf + n)
        verzeichnis.append((kopf, n, ort))
        ort += len(koepfe[-1]) + len(daten)
        if name in vorab:
            start_bis = ort
    laenge = sum(46 + len(n) for _, n, _ in verzeichnis)
    ende = b"PK\x05\x06" + struct.pack("<HHHHIIH", 0, 0, len(reihe), len(reihe), laenge, 4, 0)
    davor = 4 + laenge + len(ende)
    with open(pfad, "wb") as f:
        f.write(struct.pack("<I", davor + start_bis))
        for kopf, n, o in verzeichnis:
            f.write(b"PK\x01\x02" + struct.pack("<H", 3 << 8 | 20) + kopf + struct.pack("<HHHII", 0, 0, 0, 0o100644 << 16, davor + o) + n)
        f.write(ende)
        for name, kopf in zip(reihe, koepfe):
            f.write(kopf)
            f.write(dateien[name])
        f.write(ende)  # noch mal am Schluss, da suchen es andere Programme


class Umbau:
    def __init__(self, omni):
        self.d = omni
        self.fehlt = []

    def finde(self, endung):
        """Mozilla schiebt Dateien gern in andere Ordner, deshalb nach Namen suchen."""
        treffer = [n for n in self.d if n == endung or n.endswith("/" + endung)]
        return treffer[0] if len(treffer) == 1 else None

    def ersetze(self, datei, muster, neu, *, was, pflicht=False, alle=False):
        """Ein Stück Text austauschen. Passt es nach einem Firefox-Update nicht
        mehr, läuft der Browser ohne diese eine Änderung weiter."""
        name = self.finde(datei)
        n = 0
        if name:
            text = self.d[name].decode()
            ersatz = neu if callable(neu) else (lambda _m: neu)
            text, n = re.subn(muster, ersatz, text, count=0 if alle else 1, flags=re.S)
            if n:
                self.d[name] = text.encode()
        if not n:
            if pflicht:
                raise BauFehler(f"{was}: passt nicht zu dieser Firefox-Version ({datei})")
            self.fehlt.append(was)
        return n

    def ersetze_zusammen(self, datei, stellen, *, was):
        """Mehrere Stellen in einer Datei, die nur miteinander Sinn ergeben: alle oder keine."""
        name = self.finde(datei)
        text = self.d[name].decode() if name else ""
        for muster, neu in stellen:
            text, n = re.subn(muster, neu, text, count=1, flags=re.S)
            if not n:
                self.fehlt.append(was)
                return
        self.d[name] = text.encode()

    def streiche_aufgaben(self):
        """Eine Zeile sagt: Wann, welches Modul, welche Funktion. Oder bei Zeitgebern: update-timer, Name, Modul."""
        def bleibt(zeile):
            teile = zeile.split()
            if not zeile.startswith("category ") or len(teile) < 4:
                return True
            modul = re.sub(r"^.*/|(\.sys)?\.m?js(#.*)?$", "", teile[2])
            return modul not in OHNE_AUFGABE

        liste = "components/components.manifest"
        self.d[liste] = "\n".join(z for z in self.d[liste].decode().split("\n") if bleibt(z)).encode()

    def haenge_an(self, datei, text, *, was, pflicht=False):
        name = self.finde(datei)
        if name:
            self.d[name] += ("\n" + text + "\n").encode()
        elif pflicht:
            raise BauFehler(f"{was}: {datei} fehlt")
        else:
            self.fehlt.append(was)


# Was Firefox beim Start und im Hintergrund anwirft, in Drazyx aber nichts zu tun hat: Statistik, Versuche mit Nutzern,
# Reklame für eigene Dienste, KI, Mozillas Konto und VPN, der Updater. Das kostet nur Speicher und Zeit.
OHNE_AUFGABE = {
    "browser-data-submission-info-bar", "BrowserUsageTelemetry", "CaptchaDetectionPingUtils", "Interactions", "PageDataService",
    "ProfileMetrics", "SearchSERPTelemetry", "SERPCategorization", "StartupTelemetry",
    "Normandy", "ContentRelevancyManager", "QuickSuggest", "QuickActionsLoaderMessaging", "WidgetManager",
    "ASRouterNewTabHook", "ASRouterTargeting", "AccountsGlue", "FxaSignedInWatcher", "SelectableProfileService", "ProfilesDatastoreService",
    "AIWindow", "GenAI", "LinkPreview", "MonitorAgent", "IPProtectionHelpers", "SharePageAction", "TabNotesController",
    "TaskbarTabsChrome", "TaskbarTabsPageAction", "UpdateListener", "UpdatePolicyEnforcer", "AppServicesTracing",
    "amGleanDaily", "nsUpdateService",
}
OHNE_BEILAGE = {"addons-search-detection@mozilla.com", "ipp-activator@mozilla.com"}


def system_von(ordner):
    return "win" if (ordner / "xul.dll").is_file() else "linux"


def ini(pfad):
    return dict(re.findall(r"^(\w+)=(.*)$", pfad.read_text(**TEXT), re.M))


def teil(name):
    return (TEILE / name).read_text(**TEXT)


def schrift_css(quelle):
    return (
        '@font-face { font-family: "Drazyx Saira"; font-weight: 100 900; font-stretch: 50% 125%; '
        f'src: url("{quelle}") format("woff2"); }}\n'
    )


def startseite(privat=False):
    """Alles in eine Datei packen: Die Seite lädt dann nichts nach, und
    Webseiten können nicht nach Drazyx-Dateien suchen."""
    schrift = base64.b64encode((TEILE / "schrift/saira.woff2").read_bytes()).decode()
    stil = schrift_css("data:font/woff2;base64," + schrift) + teil("start/start.css")
    skript = teil("start/start.js")
    summe = base64.b64encode(hashlib.sha256(skript.encode()).digest()).decode()
    csp = (
        '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; '
        f"style-src 'unsafe-inline'; font-src data:; img-src data: chrome: moz-newtab-wallpaper:; script-src 'sha256-{summe}'\">"
    )
    seite = teil("start/start.html")
    for marke, inhalt in (
        ("<!--CSP-->", csp),
        ("<!--STIL-->", f"<style>{stil}</style>"),
        ("<!--SKRIPT-->", f"<script>{skript}</script>"),
    ):
        if marke not in seite:
            raise BauFehler(f"Startseite: {marke} fehlt")
        seite = seite.replace(marke, inhalt)
    if privat:
        seite = seite.replace('<html lang="de">', '<html lang="de" class="privat">', 1)
        seite = seite.replace("<title>Neuer Tab</title>", "<title>Privates Fenster</title>", 1)
    return seite.encode()


def masse_von(svg):
    """Breite, Höhe und viewBox aus dem Kopf einer SVG-Datei."""
    kopf = svg[: svg.find(b">", svg.find(b"<svg")) + 1].decode()
    return dict(re.findall(r'\b(width|height|viewBox)="([^"]+)"', kopf))


def einpassen(form, kasten, masse):
    """Eigenes Bild in die Maße des Originals setzen. Wären sie anders, könnten Webseiten Drazyx daran erkennen."""
    x, y, breite, hoehe = (masse.get("viewBox") or f"0 0 {masse['width']} {masse['height']}").replace(",", " ").split()
    kopf = "".join(f' {k}="{w}"' for k, w in masse.items())
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg"{kopf} fill="none">'
        f'<svg x="{x}" y="{y}" width="{breite}" height="{hoehe}" viewBox="{kasten}">{form}</svg></svg>'
    ).encode()


def zeichen(name):
    """Das kleine Drazyx-Zeichen: Inhalt einer SVG-Datei ohne ihren Kopf."""
    svg = teil("marke/" + name)
    return svg[svg.index(">") + 1 : svg.rindex("</svg>")]


def zeichnung(art):
    """Eigene Strichzeichnung anstelle von Mozillas Fuchs-Bildern."""
    if art.startswith("schild"):
        innen = {
            "schild-ok": "M38 51l9 9 16-19",
            "schild-warnung": "M50 34v20M50 61v5",
            "schild-aus": "M40 40l20 20M60 40L40 60",
        }[art]
        return (
            '<path d="M50 12 82 23v25c0 20-13 33-32 40-19-7-32-20-32-40V23z" stroke="#5d6975" stroke-width="3.5"/>'
            f'<path d="{innen}" stroke="#dfeeff" stroke-width="4.5"/>'
        )
    linie = "M36 50h9M55 50h9" if art == "bruch" else "M36 50h28"
    return f'<path d="M18 30 36 50 18 70M82 30 64 50l18 20{linie}" stroke="#dfeeff" stroke-width="2.5"/>'


def bilder_tauschen(u):
    for name, daten in list(u.d.items()):
        if not name.endswith(".svg") or "/devtools/" in name:
            continue
        kurz = name.rsplit("/", 1)[-1]
        if kurz in ("privateBrowsing.svg", "indicator-private-browsing.svg") or "/privatebrowsing/" in name:
            form, kasten = zeichen("zeichen-privat.svg"), "0 0 16 16"
        elif name.endswith(("/sidebar/firefox.svg", "/logos/firefox.svg")):
            form, kasten = zeichen("zeichen.svg"), "0 0 16 16"
        elif re.search(r"shield-(check|alert|cross|warning)|trustpanel-graphic", kurz):
            art = (
                "schild-ok" if re.search("check|enabled", kurz)
                else "schild-aus" if re.search("cross|disabled", kurz)
                else "schild-warnung"
            )
            form, kasten = zeichnung(art), "0 0 100 100"
        elif kurz == "security-error.svg":
            form, kasten = zeichnung("schild-warnung"), "0 0 100 100"
        elif (
            re.search(r"(^|[-_])(kit|fox|foxy)([-_.]|$)", kurz)
            or name.startswith("contentaccessible/illustrations/")
            or "/illustrations/error-" in name
            or "/firefoxview/" in name
        ):
            art = "bruch" if re.search("error|connection|sympathetic|concern", kurz) else "zeichen"
            form, kasten = zeichnung(art), "0 0 100 100"
        else:
            continue
        masse = masse_von(daten)
        if "viewBox" in masse or {"width", "height"} <= masse.keys():
            u.d[name] = einpassen(form, kasten, masse)


def marke_ftl(text):
    werte = {
        "-brand-shorter-name": "Drazyx",
        "-brand-short-name": "Drazyx",
        "-brand-shortcut-name": "Drazyx",
        "-brand-full-name": "Drazyx",
        "-brand-product-name": "Drazyx",
        "-vendor-short-name": "Drazyx",
        "trademarkInfo": "Drazyx basiert auf Firefox von Mozilla (MPL 2.0) und ist kein Produkt von Mozilla.",
    }
    for schluessel, wert in werte.items():
        text = re.sub(rf"^{schluessel} = .*$", f"{schluessel} = {wert}", text, flags=re.M)
    return text


def ftl_ersetzen(text, eigene):
    """Einzelne Fluent-Texte durch eigene ersetzen."""
    for block in re.split(r"\n(?=[a-zA-Z-])", eigene.strip()):
        schluessel = block.split("=", 1)[0].strip()
        text, n = re.subn(
            rf"^{re.escape(schluessel)} =.*?(?=^\S|\Z)", lambda _m: block + "\n", text, count=1, flags=re.M | re.S
        )
        if not n:
            text += "\n" + block + "\n"
    return text


def deutsch(gre, app, paket):
    """Deutsch fest einbauen statt als Sprachpaket nachzuladen."""
    m = json.loads(paket["manifest.json"])
    code = m["langpack_id"]
    zeilen = {"gre": [], "app": []}
    for name, ort in m["languages"][code]["chrome_resources"].items():
        if isinstance(ort, dict):
            ort = ort.get("linux")
        if not ort:
            continue
        ziel = "app" if ort.startswith("browser/") else "gre"
        zeilen[ziel].append(f"locale {name} {code} " + ort.removeprefix("browser/").removeprefix("chrome/"))
    for name, daten in paket.items():
        if name.startswith(("META-INF/", "manifest.json")):
            continue
        if name.startswith("browser/"):
            app.d[name.removeprefix("browser/")] = daten
        else:
            gre.d[name] = daten
    for u, z in ((gre, zeilen["gre"]), (app, zeilen["app"])):
        u.d["chrome/chrome.manifest"] += ("\n" + "\n".join(z) + "\n").encode()
        u.d.vorab |= {n.replace("/en-US/", f"/{code}/") for n in u.d.vorab}
        if "res/multilocale.txt" in u.d:
            u.d["res/multilocale.txt"] = b"de,en-US"


def richte_module(gre, app):
    """Mozilla räumt gern um. Liegt ein Modul, das Drazyx benutzt, jetzt woanders, trägt Drazyx den neuen Ort ein."""
    orte, namen = set(), {}
    for u, anfang in ((app, "resource:///"), (gre, "resource://gre/")):
        for name in u.d:
            if name.endswith(".sys.mjs"):
                ort = "moz-src:///" + name[8:] if name.startswith("moz-src/") else anfang + name
                orte.add(ort)
                namen.setdefault(name.rsplit("/", 1)[-1], ort)

    def ort_von(m):
        neu = m[1] if m[1] in orte else namen.get(m[2])
        if not neu:
            app.fehlt.append(m[2])
        return f'"{neu or m[1]}"'

    for name in app.d:
        if re.match(r"chrome/drx/.*js$", name):
            app.d[name] = re.sub(r'"((?:resource|moz-src)://[^"]*/([\w.-]+\.sys\.mjs))"', ort_von, app.d[name].decode()).encode()


SICHTBAR = re.compile(r"chrome/browser/(content/(browser|branding)|skin/classic/browser)/|contentaccessible/")


def aussen(name, daten):
    """Was eine Webseite von dieser Datei mitbekäme: von Stilvorlagen und Skripten alles, von Bildern nur die Größe."""
    if name.endswith((".css", ".js", ".mjs")):
        return daten
    if name.endswith(".png"):
        return daten[16:24]
    if name.endswith(".svg"):
        m = masse_von(daten)
        if m.keys() >= {"width", "height"}:
            return m["width"], m["height"]
        x, y, breite, hoehe = (float(z) for z in m.get("viewBox", "0 0 1 1").replace(",", " ").split())
        return m.get("width"), m.get("height"), round(breite / hoehe, 4)
    return None


def verraeter(u, vorher):
    """Manche Dateien im Browser dürfen auch Webseiten laden. Dort muss Drazyx von außen aussehen wie Firefox,
    sonst könnten sie ihn daran erkennen, und das wäre bei einem kleinen Browser fast so gut wie ein Name."""
    return [
        name for name, alt in vorher.items()
        if u.d.get(name) is not alt and (name not in u.d or aussen(name, u.d[name]) != aussen(name, alt))
    ]


KONTEN = 'ChromeUtils.importESModule("chrome://drx/content/DrxKonten.sys.mjs").DrxKonten'


def umbau_app(app):
    # Name
    for name in list(app.d):
        if name.endswith("branding/brand.ftl"):
            app.d[name] = marke_ftl(app.d[name].decode()).encode()
        elif name.endswith("branding/brand.properties"):
            app.d[name] = b"brandShorterName=Drazyx\nbrandShortName=Drazyx\nbrandFullName=Drazyx\n"
        elif re.match(r"localization/de/.*\.ftl$|chrome/de/.*\.properties$", name):
            text = app.d[name].decode()
            if "Firefox" in text:
                app.d[name] = re.sub(r"\bFirefox\b(?! (Relay|Monitor|View|Labs|Send|Lockwise))", "Drazyx", text).encode()

    # Logo
    logos = "chrome/browser/content/branding/"
    for datei in (TEILE / "marke").iterdir():
        name = logos + datei.name
        if name not in app.d:  # nur tauschen, nichts dazulegen: Diesen Ordner können Webseiten sehen
            continue
        app.d[name] = (
            einpassen(zeichen(datei.name), masse_von(datei.read_bytes())["viewBox"], masse_von(app.d[name]))
            if datei.name.endswith("wordmark.svg")
            else datei.read_bytes()
        )

    bilder_tauschen(app)

    # Eigene Dateien
    eigene = "chrome/drx/"
    for datei in (TEILE / "browser").iterdir():
        if datei.name != "farben.css":  # hängt weiter unten an Mozillas Farben dran
            app.d[eigene + datei.name] = datei.read_bytes()
    for datei in (TEILE / "bilder").iterdir():
        app.d[eigene + "bilder/" + datei.name] = datei.read_bytes()
    app.d[eigene + "saira.woff2"] = (TEILE / "schrift/saira.woff2").read_bytes()
    app.d[eigene + "zeichen.svg"] = (TEILE / "marke/zeichen.svg").read_bytes()
    app.d[eigene + "start.html"] = startseite()
    app.d.vorab |= {n for n in app.d if n.startswith(eigene) and not re.search(r"/bilder/|[Ee]instellungen|tresor\.|wache\.|[Ll]ader|frage|spiel", n)}
    seite = app.finde("browser/aboutPrivateBrowsing.html")
    if seite:
        app.d[seite] = startseite(privat=True)
    else:
        app.fehlt.append("Startseite im privaten Fenster")
    app.d["chrome/chrome.manifest"] += b"\ncontent drx drx/\n"
    app.d["components/components.manifest"] += (
        b"\ncategory browser-before-ui-startup chrome://drx/content/Drx.sys.mjs Drx.vorDemFenster"
        b"\ncategory browser-first-window-ready chrome://drx/content/Drx.sys.mjs Drx.erstesFenster"
        b"\ncategory browser-window-delayed-startup chrome://drx/content/DrxFenster.sys.mjs DrxFenster.richteEin\n"
    )

    app.streiche_aufgaben()
    beilagen = "browser/content/browser/built_in_addons.json"
    app.ersetze(
        beilagen,
        r"^.*$",
        lambda m: json.dumps(json.loads(m[0]) | {"builtins": [b for b in json.loads(m[0])["builtins"] if b["addon_id"] not in OHNE_BEILAGE]}),
        was="Mozillas Zähler und VPN-Reklame weglassen",
    )

    # Startseite statt der Firefox-Startseite mit Werbekacheln und Nachrichten
    weiche = "AboutNewTabRedirector.sys.mjs"
    app.ersetze(
        weiche,
        r"get defaultURL\(\) \{",
        'get defaultURL() {\n    return "chrome://drx/content/start.html";',
        was="Startseite",
        pflicht=True,
    )
    app.ersetze(
        weiche,
        r'ChromeUtils\.registerWindowActor\("AboutNewTab", \{.*?remoteTypes: \["privilegedabout"\],\s*\}\);',
        'ChromeUtils.registerWindowActor("AboutNewTab", {\n'
        '      parent: { esModuleURI: "chrome://drx/content/DrxStartParent.sys.mjs" },\n'
        "      child: {\n"
        '        esModuleURI: "chrome://drx/content/DrxStartChild.sys.mjs",\n'
        "        events: { DrxFrage: { wantUntrusted: true, capture: true } },\n"
        "      },\n"
        '      matches: ["about:home*", "about:newtab*"],\n'
        '      remoteTypes: ["privilegedabout"],\n'
        "    });",
        was="Verbindung zur Startseite",
        pflicht=True,
    )
    app.ersetze(weiche, r"if \(!this\.#addonInitialized\) \{", "if (false) {", was="Startseite ohne Wartezeit")
    app.ersetze(
        "AboutNewTab.sys.mjs",
        r"async onBrowserReady\(\) \{",
        "async onBrowserReady() {\n    return;",
        was="Nachrichten und Werbekacheln abschalten",
    )

    app.ersetze(
        "browser/content/browser/default-bookmarks.html",
        r'<dt><h3 data-l10n-id="default-bookmarks-\w+-heading">.*?</dl><p>',
        "",
        was="Mozilla-Lesezeichen weglassen",
    )

    # Look
    app.ersetze(
        "browser/content/browser/browser.xhtml",
        r'(<link rel="stylesheet" href="chrome://browser/skin/" />)',
        lambda m: m[1] + '\n  <link rel="stylesheet" href="chrome://drx/content/fenster.css" />',
        was="Look vom Fenster",
    )

    # Eigenes kommt hier immer als eigene Datei dazu. Mozillas Stilvorlagen und Skripte können auch Webseiten laden:
    # Wäre darin etwas anders als in Firefox, würden sie Drazyx daran erkennen (siehe verraeter).
    app.ersetze(
        "places.xhtml",
        r'(<html:link\s+rel="stylesheet"\s+href=")chrome://browser/skin/places/organizer\.css("\s*/>)',
        lambda m: f"{m[0]}\n    {m[1]}chrome://drx/content/bibliothek.css{m[2]}",
        was="Look der Bibliothek",
    )
    app.ersetze(
        "aboutLogins.html",
        r'(<template id="login-intro-template">(?:(?!</template>).)*?<ul)>',
        lambda m: m[1] + " hidden>",
        was="Passwörter: Hinweise auf Mozillas Konto weglassen",
    )
    app.ersetze(
        "preferences.xhtml",
        r'<script src="chrome://browser/content/preferences/preferences\.js"\s*/>',
        lambda m: m[0] + '\n  <script src="chrome://drx/content/firefoxseite.js"/>',
        was="Einstellungen: nur zeigen, was es in Drazyx auch gibt",
    )

    # Texte
    for datei, neu in (("browser/aboutDialog.ftl", "ueber.ftl"), ("browser/preferences/preferences.ftl", "einstellungen.ftl")):
        name = "localization/de/" + datei
        if name in app.d:
            app.d[name] = ftl_ersetzen(app.d[name].decode(), teil("texte/" + neu)).encode()
        else:
            app.fehlt.append("Texte: " + datei)


AUS = (
    "MOZ_DATA_REPORTING", "MOZ_TELEMETRY_REPORTING", "MOZ_CRASHREPORTER", "MOZ_NORMANDY",
    # Um Updates kümmert sich aktualisieren.py. Mozillas Updater würde Drazyx mit Firefox überschreiben.
    "MOZ_UPDATER", "MOZ_UPDATE_AGENT", "MOZ_MAINTENANCE_SERVICE",
)


def umbau_gre(gre):
    konstanten = gre.finde("AppConstants.sys.mjs")
    for konstante in AUS:
        if konstanten and not re.search(rb"\b" + konstante.encode() + rb":\s*(//[^\n]*\n\s*)?true", gre.d[konstanten]):
            continue  # ist schon aus oder gibt es in dieser Version nicht mehr
        gre.ersetze(
            "AppConstants.sys.mjs",
            rf"(\b{konstante}:\s*(?://[^\n]*\n\s*)?)true",
            lambda m: m[1] + "false",
            was=f"{konstante} abschalten",
        )
    gre.streiche_aufgaben()
    wegwerf_tabs(gre)
    # uBlock Origin schaltet beim Start alles ab, was Verbindungen vorbereitet. Den Klick auf einen Link soll es Drazyx lassen
    gre.ersetze(
        "ext-privacy.js",
        r'\n *"network\.http\.speculative-parallel-limit"(,|: value \? undefined : 0,)(?=\n)',
        "",
        was="Verbindung beim Klick",
        alle=True,
    )
    for muster, neu, was in (
        (r"lazy\.PreonboardingSplash\.maybeShowStartupSplash\(\);", "", "Begrüßung"),
        (r"lazy\.(BrowserUsageTelemetry|SearchSERPTelemetry|Interactions|PageDataService)\.init\(\);", "", "Statistik"),
        (r"lazy\.ASRouterNewTabHook\.createInstance\(lazy\.ASRouterDefaultConfig\(\)\);", "", "Tipps und Reklame"),
        (r"(lazy\.PushService\.wrappedJSObject\.ensureReady\(\);)", r'if (Services.prefs.getBoolPref("dom.push.connection.enabled")) \1', "Push"),
    ):
        gre.ersetze("BrowserGlue.sys.mjs", muster, lambda m, neu=neu: m.expand(neu), was=f"Start ohne {was}", alle=True)
    bilder_tauschen(gre)
    gre.haenge_an("tokens-shared.css", teil("browser/farben.css"), was="Farben")
    gre.haenge_an(
        "global/print.css",
        "#orientation-control { --button-padding-inline-small: var(--space-xsmall); }",
        was="Drucken: Platz für „Hochformat“ und „Querformat“",
    )
    passwoerter(gre)
    gre.ersetze(
        "global/commonDialog.xhtml",
        r'(<html:link\s+rel="stylesheet"\s+href="chrome://global/skin/commonDialog\.css"\s*/>)',
        lambda m: m[1] + '\n      <html:link rel="stylesheet" href="chrome://drx/content/frage.css" />',
        was="Look der Fragefenster",
    )
    gre.ersetze(
        "Prompter.sys.mjs",
        r"(nsIPrompt_promptPassword\(channel, title, text, pass\) \{.*?if \(ok\) \{\s+pass\.value = args\.pass;)",
        lambda m: m[1]
        + '\n      if (text == Services.strings.createBundle("chrome://pipnss/locale/pipnss.properties").GetStringFromName("CertPasswordPromptDefault")) {'
        '\n        ChromeUtils.importESModule("chrome://drx/content/DrxTresor.sys.mjs").DrxTresor.merkeEingabe(args.pass);\n      }',
        was="Hauptpasswort verstärken",
    )
    gre.ersetze(
        "de/pipnss/pipnss.properties",
        r"(CertPasswordPromptDefault\s*=\s*)[^\n]*",
        lambda m: m[1] + "Drazyx braucht dein Hauptpasswort.",
        was="Frage nach dem Hauptpasswort",
    )
    gre.ersetze(
        "CustomizableUI.sys.mjs",
        r"let navbarPlacements = \[.*?\]\.filter\(name => name\);",
        'let navbarPlacements = ["back-button", "forward-button", "stop-reload-button", "spring", '
        '"vertical-spacer", "urlbar-container", "spring", "downloads-button", '
        'lazy.fireButtonEnabled ? "fire-button" : null].filter(name => name);',
        was="Aufgeräumte Leiste",
    )
    for name in list(gre.d):
        if re.match(r"localization/de/.*\.ftl$", name):
            text = gre.d[name].decode()
            if "Firefox" in text:
                gre.d[name] = re.sub(r"\bFirefox\b(?! (Relay|Monitor|View|Labs|Send|Lockwise))", "Drazyx", text).encode()


def wegwerf_tabs(gre):
    """Was in einem Wegwerf-Tab passiert, merkt sich auch die Technik darunter nicht. Die Zahl steht in DrxWegwerf.sys.mjs."""
    for datei, muster, neu, was in (
        (
            "Tabbrowser.sys.mjs",
            r'(\bb\.setAttribute\("usercontextid", userContextId\);)',
            r'\1\n      if (userContextId >= 5000000) b.setAttribute("disableglobalhistory", "true"); // Drazyx: Wegwerf-Tab',
            "Verlauf",
        ),
        (
            "SessionStore.sys.mjs",
            r"(#shouldSaveTabState\(aTabState\) \{\n)",
            r"\1    if (aTabState.userContextId >= 5000000) return false; // Drazyx: Wegwerf-Tab\n",
            "zuletzt geschlossene Tabs",
        ),
        (
            "SessionStore.sys.mjs",
            r"(#shouldSaveTab\(aTabState\) \{\n)",
            r"\1    if (aTabState.userContextId >= 5000000) return false; // Drazyx: Wegwerf-Tab\n",
            "Tabs vom letzten Mal",
        ),
        (
            "SessionCookies.sys.mjs",
            r"(\n  add\(cookie\) \{\n)",
            r"\1    if (cookie.originAttributes.userContextId >= 5000000) return; // Drazyx: Wegwerf-Tab\n",
            "Cookies in der Sitzung",
        ),
        (
            "FormHistoryParent.sys.mjs",
            r"if \((this\.browsingContext\?\.usePrivateBrowsing \?\? true)\) \{",
            r"if ((\1) || this.browsingContext.originAttributes.userContextId >= 5000000) {",
            "Eingaben in Formularen",
        ),
    ):
        gre.ersetze(datei, muster, lambda m, neu=neu: m.expand(neu), was=f"Wegwerf-Tab: {was}")


def passwoerter(gre):
    """Das richtige Passwort zuerst. Was richtig heißt, steht in DrxKonten.sys.mjs, hier wird es nur eingebaut."""
    gre.ersetze_zusammen(
        "LoginManagerChild.sys.mjs",
        (
            # Beim Laden der Seite: das zuletzt benutzte Konto, nie ein überholtes Passwort
            (
                r"(\n +)(foundLogins = this\._filterForExactFormOriginLogins\(foundLogins, form\);)",
                r"\1if (foundLogins.length > 1 && usernameField) drxMehrere.add(usernameField);"
                rf"\1foundLogins = {KONTEN}.zumAusfuellen(foundLogins, form.ownerDocument.documentURI, !usernameField && this.browsingContext);"
                r"\1var drxErstes = foundLogins[0];\1\2",
            ),
            # nur ausfüllen, was auch in der Liste oben steht
            (
                r"\} else if \(logins\.length == 1\) \{(\s+)selectedLogin = logins\[0\];",
                r"} else if (drxErstes && logins[0] != drxErstes) {\1autofillResult = AUTOFILL_RESULT.MULTIPLE_LOGINS;\1return;"
                r"\1} else if (logins.length == 1) {\1selectedLogin = logins[0];",
            ),
            # Firefox füllt bei mehreren Konten gar nichts aus
            (r"if \(matchingLogins\.length != 1\) \{", "if (!matchingLogins.length) {"),
            # die anderen Konten beim Anklicken trotzdem zeigen
            (
                r"if \(this\.#isLoginAlreadyFilled\(focusedField\)\) \{",
                "if (this.#isLoginAlreadyFilled(focusedField) && !drxMehrere.has(focusedField)) {",
            ),
            (r"\Z", "\nconst drxMehrere = new WeakSet(); // Felder, für die es mehr als ein Konto gibt\n"),
            # Name eingetippt, dann ins Passwortfeld: auch da kein überholtes
            (
                r"(loginsFound = this\._filterForExactFormOriginLogins\(\s*)loginData\.loginsFound,",
                rf"\1{KONTEN}.gueltige(loginData.loginsFound, formOrigin),",
            ),
            # Erst eine Seite für den Namen, dann eine fürs Passwort: den Namen merken, zum Ausfüllen und zum Speichern
            (
                r"(if \(usernameField != acInputField\) \{\s*return;\s*\}\s*if \(!passwordField\) \{)",
                rf"\1\n      {KONTEN}.merkeEingabe(this.browsingContext, doc.documentURI, usernameField.value);",
            ),
            (
                r"(\n +)(docState\.mockUsernameOnlyField = \{)",
                rf"\1{KONTEN}.merkeEingabe(this.browsingContext, form.ownerDocument.documentURI, fields.usernameField.value);\1\2",
            ),
            (
                r"(\n +)(if \(docState\.mockUsernameOnlyField\) \{)",
                rf"\1docState.mockUsernameOnlyField ??= {KONTEN}.feldVonDavor(this.browsingContext, doc.documentURI);\1\2",
            ),
            # Für die Liste unter dem Passwortfeld: Welcher Name steht schon da?
            (
                r"(\n +)(actor: this,)(\s+isSecure,)",
                r"\1\2\1drxName: input.hasBeenTypePassword && "
                rf"(this.stateForDocument(input.ownerDocument)._getFormFields(form).usernameField?.value || {KONTEN}.eingabe(this.browsingContext, formOrigin)),\3",
            ),
        ),
        was="Passwörter: das richtige ausfüllen",
    )
    # Für jedes Formular fragt Firefox im Hauptprogramm nach Passwörtern. Baut eine Seite hunderte pro Sekunde, steht der ganze Browser
    gre.ersetze_zusammen(
        "LoginManagerChild.sys.mjs",
        (
            (r"(\n  #fetchLoginsFromParentAndFillForm\(form\) \{\n)", r"\1    if (drxZuViele()) return;\n"),
            (
                r"\Z",
                "\nlet drxFormulare = 0, drxSeit = 0;\n"
                "function drxZuViele() {\n"
                "  if (Date.now() - drxSeit > 10_000) [drxFormulare, drxSeit] = [0, Date.now()];\n"
                "  return ++drxFormulare > 60;\n"
                "}\n",
            ),
        ),
        was="Bremse, wenn eine Seite dauernd neue Anmeldeformulare baut",
    )
    gre.ersetze_zusammen(
        "LoginAutoComplete.sys.mjs",
        (
            (
                r"matchingLogins\.sort\(loginSort\.bind\(null, formHostPort\)\);\s+let duplicateUsernames = findDuplicates\(matchingLogins\);",
                f"{KONTEN}.ordne(matchingLogins, formOrigin, arguments[4].drxName);\n    let duplicateUsernames = new Set();",
            ),
            (
                r"secondary:(\s+isOriginMatched && login\.httpRealm === null\s+\?[^:]+:\s*login\.displayOrigin)",
                rf"secondary: {KONTEN}.zeile(login) || (\1)",
            ),
        ),
        was="Passwörter: Reihenfolge in der Liste",
    )
    for datei, muster, neu, was in (
        (
            "LoginAutoComplete.sys.mjs",
            r"(function isFooterEnabled\(\) \{)",
            r"\1\n      if (!matchingLogins.length && !generatedPassword && !autocompleteItems?.length && !importableBrowsers) return false;",
            "keine Liste, wenn nichts drinsteht",
        ),
        ("LoginManagerParent.sys.mjs", r"(\n    )return deduped;", rf"\1return {KONTEN}.ordne(deduped, formOrigin);", "Reihenfolge"),
        (
            "LoginManagerParent.sys.mjs",
            r"return match && match\.toLowerCase\(\)\.startsWith\(searchStringLower\);",
            r"return match && (match.toLowerCase().startsWith(searchStringLower) || logins.some(l => l.username.toLowerCase() == searchStringLower));",
            "alle Konten, auch wenn schon eins im Feld steht",
        ),
        (
            "LoginManagerParent.sys.mjs",
            r"this\.#onHandleImportable\(data\.browserId\);",
            'ChromeUtils.importESModule("chrome://drx/content/DrxTresor.sys.mjs").DrxTresor.oeffne(this.getRootBrowser(), "quellen");',
            "Umzug über das Fenster von Drazyx",
        ),
        ("LoginManagerContextMenu.sys.mjs", r"(// Sort logins in alphabetical order and by date\.)", rf"return {KONTEN}.ordne(logins, formOrigin);\n    \1", "Menü"),
        ("LoginManagerAuthPrompter.sys.mjs", r"(\n      )(this\.log\(`\$\{foundLogins\.length\} matching logins remain)", rf"\1foundLogins = {KONTEN}.ordne(foundLogins, origin);\1\2", "Anmeldefenster"),
        # In der Passwortliste „Home Assistant“ statt 192.168.178.50:8123, und welches von zwei Passwörtern das ältere ist
        ("AboutLoginsParent.sys.mjs", r'(let title = )(login\.displayOrigin\.replace\(SUBDOMAIN_REGEX, ""\));', rf"\1{KONTEN}.titel(login, \2);", "Namen in der Liste"),
        (
            "AboutLoginsParent.sys.mjs",
            r"(let logins = await lazy\.LoginHelper\.getAllUserFacingLogins\(\);)(\s+return logins\s+\.map)",
            rf"\1\n      await {KONTEN}.bereiteListeVor(logins).catch(console.error);\2",
            "Namen für die Liste holen",
        ),
    ):
        gre.ersetze(datei, muster, lambda m, neu=neu: m.expand(neu), was=f"Passwörter: {was}")


def einstellungen(system):
    return (teil("einstellungen.js") + "\n" + teil(f"einstellungen-{system}.js")).replace("@VERSION@", VERSION)


def hole_quelle(quelle, ziel):
    """Unverändertes Firefox in den Zielordner legen. Auf btrfs kostet die Kopie dank reflink keinen Platz."""
    if quelle.is_file():
        entpacke(quelle, ziel)
    else:
        subprocess.run(["cp", "-a", "--reflink=auto", f"{quelle}/.", str(ziel)], check=True)


def programm_linux(ziel, heisst):
    # In manchen Paketen ist „firefox“ nur ein Vorprogramm und „firefox-bin“ das eigentliche
    echt = max(
        (p for p in (ziel / "firefox", ziel / "firefox-bin") if p.is_file() and not p.is_symlink()),
        key=lambda p: p.stat().st_size,
    )
    echt.rename(ziel / heisst.programm)
    return heisst.programm, ("firefox", "firefox-bin")


def programm_windows(ziel, v, nummer, heisst):
    """Eigenes Programm mit eigenem Namen und Symbol. Mozillas firefox.exe bleibt daneben liegen:
    Der Kopierschutz von Netflix und Co. will ihre Unterschrift sehen."""
    (ziel / f"{heisst.programm}.exe").write_bytes(
        baue_exe(
            (ziel / "firefox.exe").read_bytes(), heisst,
            kennung_alt=v["RemotingName"], baunummer_alt=v["BuildID"], baunummer=nummer, firefox=v["Version"],
            symbol=(TEILE / "marke/symbol.ico").read_bytes(),
            symbol_privat=(TEILE / "marke/privat.ico").read_bytes(),
        )
    )
    kachel = ziel / "browser/VisualElements"
    for k in (70, 150):
        shutil.copy(TEILE / f"marke/kachel{k}.png", kachel / f"VisualElements_{k}.png")
    alt = ziel / "firefox.VisualElementsManifest.xml"
    if alt.is_file():
        text = re.sub(r"BackgroundColor='[^']*'", "BackgroundColor='#000000'", alt.read_text())
        (ziel / f"{heisst.programm}.VisualElementsManifest.xml").write_text(text)
        alt.unlink()
    return heisst.fenster, ()


# Was Drazyx nicht braucht: Absturzberichte, Telemetrie-Bote, Mozillas Updater, KI-Teile, fremde Beilagen
WEG = {
    "linux": (
        "crashreporter", "crashhelper", "pingsender", "updater", "updater.ini", "update-settings.ini", "icons",
        "libonnxruntime.so", "libmozinference.so",
    ),
    "win": (
        "crashreporter.exe", "crashhelper.exe", "pingsender.exe", "updater.exe", "updater.ini", "update-settings.ini",
        "maintenanceservice.exe", "maintenanceservice_installer.exe", "default-browser-agent.exe", "uninstall",
        "private_browsing.exe", "private_browsing.VisualElementsManifest.xml", "desktop-launcher", "nmhproxy.exe",
        "browser/VisualElements/PrivateBrowsing_70.png", "browser/VisualElements/PrivateBrowsing_150.png",
        "onnxruntime.dll", "mozinference.dll",
    ),
}
WEG_IMMER = ("application.ini", "distribution", "browser/extensions", "removed-files", "precomplete", "updatev2.manifest", "updatev3.manifest")


def baue(quelle, ziel, heisst=namen.HIER):
    if ziel.exists():
        shutil.rmtree(ziel)
    ziel.mkdir(parents=True)
    hole_quelle(quelle, ziel)
    system = system_von(ziel)
    v = ini(ziel / "application.ini")

    # Pakete von Mozilla sind schon deutsch, bei Arch liegt die Sprache extra dabei
    gre, app = Umbau(lies_omni(ziel / "omni.ja")), Umbau(lies_omni(ziel / "browser/omni.ja"))
    if not any(n.startswith("localization/de/") for n in app.d):
        sprache = ziel / "browser/extensions/langpack-de@firefox.mozilla.org.xpi"
        if not sprache.exists():
            raise BauFehler("Das deutsche Sprachpaket fehlt (Paket firefox-i18n-de)")
        deutsch(gre, app, lies_omni(sprache))

    # Eigene, immer neuere Baunummer: Daran merkt der Browser, dass er seinen Zwischenspeicher leeren muss
    nummer = time.strftime("%Y%m%d%H%M%S", time.gmtime())
    kennung, auch_weg = programm_windows(ziel, v, nummer, heisst) if system == "win" else programm_linux(ziel, heisst)
    for weg in WEG[system] + WEG_IMMER + auch_weg:
        p = ziel / weg
        if p.is_symlink() or p.is_file():
            p.unlink()
        elif p.is_dir():
            shutil.rmtree(p)
    (ziel / "browser/application.ini").write_text(
        "[App]\nVendor={}\nName=Firefox\nRemotingName={}\nCodeName=Drazyx\n"
        "Version={Version}\nBuildID={nummer}\nSourceRepository={SourceRepository}\nSourceStamp={SourceStamp}\nID={ID}\n\n"
        "[Gecko]\nMinVersion={MinVersion}\nMaxVersion={MaxVersion}\n\n[XRE]\nEnableProfileMigrator=1\n".format(heisst.haus, kennung, nummer=nummer, **v)
    )

    vorher = [(u, {n: d for n, d in u.d.items() if SICHTBAR.match(n)}) for u in (gre, app)]
    umbau_gre(gre)
    umbau_app(app)
    richte_module(gre, app)
    erkennbar = [name for u, alt in vorher for name in verraeter(u, alt)]
    (ziel / "omni.ja").unlink()
    (ziel / "browser/omni.ja").unlink()
    schreib_omni(ziel / "omni.ja", gre.d, gre.d.vorab)
    schreib_omni(ziel / "browser/omni.ja", app.d, app.d.vorab)

    vorgaben = ziel / "browser/defaults/preferences"
    vorgaben.mkdir(parents=True, exist_ok=True)
    for alt in vorgaben.glob("*.js"):
        alt.unlink()
    (vorgaben / "drx.js").write_text(einstellungen(system), encoding="utf-8")

    symbole = ziel / "browser/chrome/icons/default"
    symbole.mkdir(parents=True, exist_ok=True)
    for groesse in (16, 32, 48, 64, 128):
        shutil.copy(TEILE / f"marke/icon{groesse}.png", symbole / f"default{groesse}.png")

    hinweise = [f"„{f}“ passt nicht zu dieser Firefox-Version und wurde ausgelassen" for f in gre.fehlt + app.fehlt]
    hinweise += [f"Webseiten könnten Drazyx an dieser Datei erkennen: {name}" for name in erkennbar]
    (ziel / "drx.json").write_text(
        json.dumps({"drx": VERSION, "firefox": v["Version"], "basis": v["BuildID"], "hinweise": hinweise}, ensure_ascii=False, indent=1),
        encoding="utf-8",
    )
    return v, hinweise


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--quelle", type=Path, default=Path("/usr/lib/firefox"))
    a.add_argument("--ziel", type=Path, required=True)
    a.add_argument("--alt", action="store_true")
    o = a.parse_args()
    try:
        v, hinweise = baue(o.quelle, o.ziel, namen.namen(True) if o.alt else namen.HIER)
    except (BauFehler, ExeFehler, LadeFehler, OSError, KeyError, subprocess.CalledProcessError) as e:
        print(f"Bau fehlgeschlagen: {e}", file=sys.stderr)
        return 1
    print(f"Drazyx {VERSION} gebaut, Engine: Firefox {v['Version']}")
    for h in hinweise:
        print("  Hinweis:", h)
    return 0


if __name__ == "__main__":
    sys.exit(main())
