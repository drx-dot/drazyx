#!/usr/bin/env python3
"""Die Webseite von Drazyx. Hochgeladen wird sie mit  drazyx --webseite  (siehe feedback.py).

Die Seiten liegen in webseite/, die Bilder sind die aus dem Browser, dazu kommen die Pakete zum Herunterladen. Fürs Impressum
fragt Drazyx beim ersten Mal nach Name und Anschrift. Das steht nur in webseite.json auf diesem Rechner und auf der Seite selbst,
nie in einem Paket. Ändern geht mit  drazyx --webseite impressum

  python3 webseite.py ORDNER SETUP LINUX    baut die Seite nur, zum Ansehen
"""
import hashlib
import html
import json
import re
import shutil
import sys
import time
import urllib.request
from pathlib import Path

import mozilla
import schluessel

HIER = Path(__file__).resolve().parent
VERSION = (HIER / "VERSION").read_text().strip()
DOMAIN = "drazyx.de"
QUELLCODE = "https://github.com/drx-dot/drazyx"
ABLAGE = schluessel.ORT.parent / "webseite.json"
MONATE = "Januar Februar März April Mai Juni Juli August September Oktober November Dezember".split()
FELDER = {  # was ins Impressum gehört: die Frage dazu, und woran man merkt, dass etwas fehlt
    "name": ("Vor- und Nachname", r"\S+ .*\S", "Vor- und Nachname, bitte beides."),
    "strasse": ("Straße und Hausnummer", r".*\w.*\d.*", "Da fehlt die Hausnummer."),
    "ort": ("PLZ und Ort", r"\d{5} .*\w.*", "Zum Beispiel: 12345 Musterstadt"),
    "email": ("E-Mail-Adresse", r"[^\s@]+@[^\s@]+\.[^\s@]+", "Das ist keine E-Mail-Adresse."),
}


# ── Merken ──


def gemerkt():
    try:
        return json.loads(ABLAGE.read_text("utf-8"))
    except (OSError, ValueError):
        return {}


def merke(**neu):
    ABLAGE.parent.mkdir(parents=True, exist_ok=True)
    halb = ABLAGE.with_suffix(".neu")
    halb.touch(0o600)
    halb.write_text(json.dumps(gemerkt() | neu, ensure_ascii=False, indent=1) + "\n", "utf-8")
    halb.replace(ABLAGE)


def angaben(neu=False):
    """Name und Anschrift fürs Impressum. Gefragt wird nur beim ersten Mal."""
    da = gemerkt().get("impressum")
    if da and not neu:
        return da
    print(
        "\nEine Webseite für alle braucht in Deutschland ein Impressum: Wer steht dahinter, und unter welcher Anschrift kommt Post an?\n"
        "Das kann dann jeder im Internet lesen. Bist du unter 18, trag nicht dich ein, sondern deine Mutter oder deinen Vater.\n"
        "Frag sie vorher. (Strg+C bricht ab, dann passiert nichts.)\n"
    )
    while True:
        antworten = {}
        for feld, (frage, muster, fehler) in FELDER.items():
            while not re.fullmatch(muster, wert := input(f"{frage}: ").strip()):
                print("  " + fehler)
            antworten[feld] = wert
        print("\n" + "".join(f"    {wert}\n" for wert in antworten.values()))
        if schluessel.frage_ja("Stimmt das so?"):
            merke(impressum=antworten)
            return antworten


# ── Bauen ──


def baue(ziel, setup, linux, impressum):
    """setup und linux sind die fertigen Pakete."""
    quelle = HIER / "webseite"
    shutil.copytree(quelle, ziel, ignore=shutil.ignore_patterns("kopf.txt"))
    shutil.copy(quelle / "kopf.txt", ziel / "_headers")
    for bild in [*(HIER / "teile/bilder").glob("*.avif"), HIER / "teile/marke/symbol.svg"]:
        shutil.copy(bild, ziel / "bilder")
    (ziel / "download").mkdir()
    (ziel / "download/Drazyx-Setup.exe").write_bytes(setup)
    (ziel / "download/Drazyx-Linux.zip").write_bytes(linux)
    # Hier sehen Leute nach, die eine Sicherheitslücke gefunden haben (RFC 9116). Mit jeder neuen Version verlängert sich das Datum
    (ziel / ".well-known").mkdir()
    (ziel / ".well-known/security.txt").write_text(
        f"Contact: {QUELLCODE}/security/advisories/new\n"
        f"Expires: {time.strftime('%Y-%m-%dT00:00:00Z', time.gmtime(time.time() + 360 * 86400))}\n"
        f"Preferred-Languages: de, en\nPolicy: {QUELLCODE}/blob/main/SECURITY.md\nCanonical: https://{DOMAIN}/.well-known/security.txt\n",
        "utf-8",
    )

    heute = time.localtime()
    werte = {
        "ADRESSE": f"https://{DOMAIN}/",
        "VERSION": VERSION,
        "DATUM": f"{heute.tm_mday}. {MONATE[heute.tm_mon - 1]} {heute.tm_year}",
        "MB_WINDOWS": f"{len(setup) / 1e6:.1f}".replace(".", ","),
        "MB_LINUX": f"{len(linux) / 1e6:.1f}".replace(".", ","),
        "SHA_WINDOWS": hashlib.sha256(setup).hexdigest(),
        "SHA_LINUX": hashlib.sha256(linux).hexdigest(),
    } | {feld.upper(): impressum[feld] for feld in FELDER}
    for seite in ziel.glob("*.html"):
        text = seite.read_text("utf-8")
        for feld, wert in werte.items():
            text = text.replace("{{" + feld + "}}", html.escape(wert))
        seite.write_text(text, "utf-8")


# ── Cloudflare ──


def plan(ordner, domain_da):
    """Der Bauplan für Cloudflare: nur Dateien, kein Programm. Solche Abrufe kosten nichts, egal wie viele es sind."""
    return {
        "name": "drazyx-webseite",
        "compatibility_date": "2026-10-01",
        "workers_dev": not domain_da,
        "preview_urls": False,
        "send_metrics": False,
        "observability": {"enabled": False},  # keine Protokolle über Besucher
        "assets": {"directory": ordner, "not_found_handling": "404-page"},
    } | ({"routes": [{"pattern": name, "custom_domain": True} for name in (DOMAIN, "www." + DOMAIN)]} if domain_da else {})


def antwortet(adresse):
    """Ist unter dieser Adresse schon die Seite mit genau dieser Version zu sehen?"""
    try:
        anfrage = urllib.request.Request(adresse, headers={"User-Agent": f"Drazyx/{VERSION}"})
        with urllib.request.urlopen(anfrage, timeout=15, context=mozilla._sicher()) as antwort:
            return f"Version {VERSION} vom" in antwort.read(1 << 20).decode("utf-8", "replace")
    except OSError:
        return False


def was_fehlt(zone):
    """Was noch zu tun ist, bis die Seite unter der eigenen Domain steht. zone ist, was Cloudflare über sie weiß."""
    netcup = (
        "     Bei Netcup: links auf „Nameserver Sets“, „Erstellen“, beide eintragen und speichern. Dann auf „Domains“, bei\n"
        f"     {DOMAIN} auf die Lupe, Reiter „Nameserver“, „Eigene Nameserver verwenden“, das Set auswählen, speichern."
    )
    danach = f"\nCloudflare schickt dir eine Mail, sobald {DOMAIN} angekommen ist. Das dauert Minuten, manchmal einen Tag.\nStarte dann noch mal  drazyx --webseite"
    if zone.get("name_servers"):
        return f"\n{DOMAIN} zeigt noch woanders hin. Trag dort, wo du die Domain gekauft hast, diese beiden Nameserver ein:\n" + "".join(f"\n     {name}" for name in zone["name_servers"]) + f"\n\n{netcup}\n{danach}"
    return (
        f"\nDamit sie unter {DOMAIN} erscheint, fehlt einmalig noch das:\n\n"
        "  1. Auf dash.cloudflare.com links auf „Domains“, dann auf „Onboard a domain“ (oder „Add a domain“) klicken.\n"
        f"     {DOMAIN} eintippen, „Continue“, den kostenlosen Plan „Free“ nehmen. Am Ende stehen da zwei Nameserver.\n"
        f"  2. Diese beiden dort eintragen, wo du die Domain gekauft hast.\n{netcup}\n{danach}"
    )


if __name__ == "__main__":
    ziel, setup, linux = map(Path, sys.argv[1:4])
    baue(ziel, setup.read_bytes(), linux.read_bytes(), {feld: f"[{frage}]" for feld, (frage, *_) in FELDER.items()})
