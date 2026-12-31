"""Der Schlüssel, mit dem du Updates unterschreibst. Auf der Platte liegt er verschlüsselt, auf geht er nur mit deinem Passwort.

Wer ihn hat und in dein Konto bei Cloudflare kommt, könnte allen, die dein Drazyx haben, ein gefälschtes Update schicken.
"""
import getpass
import hashlib
import hmac
import json
import os
import re
import secrets
import unicodedata
from pathlib import Path

import namen
import unterschrift

ORT = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / namen.HIER.haus.lower() / "updates.schluessel"
STUFE = 17  # jeder Versuch braucht 128 MB Arbeitsspeicher und fast eine halbe Sekunde. Das macht Durchprobieren teuer
OFFEN = re.compile(r"[0-9a-f]{64}")  # so lag er bis Version 2.2 da


class KeinSchluessel(Exception):
    pass


# ── Verschlüsseln ──


def _leite_ab(passwort, salz, stufe):
    wort = unicodedata.normalize("NFC", passwort).encode()
    k = hashlib.scrypt(wort, salt=salz, n=1 << stufe, r=8, p=1, maxmem=(1 << stufe) * 1024 + (64 << 20), dklen=64)
    return k[:32], k[32:]


def _siegel(k, salz, daten):
    return hmac.new(k, salz + daten, hashlib.sha256).digest()


def verpacke(geheim, passwort):
    salz = secrets.token_bytes(32)  # jedes Mal neu, deshalb kommt jede Maske nur ein einziges Mal vor
    maske, k = _leite_ab(passwort, salz, STUFE)
    daten = bytes(a ^ b for a, b in zip(geheim, maske))
    inhalt = {"was": "Schlüssel für Drazyx-Updates, mit Passwort", "stufe": STUFE, "salz": salz.hex(), "daten": daten.hex(), "siegel": _siegel(k, salz, daten).hex()}
    return json.dumps(inhalt, ensure_ascii=False, indent=1) + "\n"


def packe_aus(text, passwort):
    """None heißt: falsches Passwort."""
    try:
        d = json.loads(text)
        stufe, salz, daten, siegel = int(d["stufe"]), *(bytes.fromhex(d[n]) for n in ("salz", "daten", "siegel"))
        if not 10 <= stufe <= 21 or len(daten) != 32:
            raise ValueError
    except (KeyError, TypeError, ValueError):
        raise KeinSchluessel("Die Datei mit dem Schlüssel ist kaputt. Nimm deine Kopie, zum Beispiel vom Stick.") from None
    maske, k = _leite_ab(passwort, salz, stufe)
    if not hmac.compare_digest(_siegel(k, salz, daten), siegel):
        return None
    return bytes(a ^ b for a, b in zip(daten, maske))


# ── Datei ──


def lies(datei):
    try:
        return datei.read_text("utf-8").strip()
    except (OSError, ValueError):
        return ""


def ist_offen(text):
    return bool(OFFEN.fullmatch(text))


def schreibe(datei, text):
    """Erst wenn das Neue sicher liegt, kommt das Alte weg. Es wird überschrieben und nicht nur vergessen."""
    datei.parent.mkdir(parents=True, exist_ok=True)
    halb = datei.with_name(datei.name + ".neu")
    halb.unlink(missing_ok=True)
    with open(os.open(halb, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as f:
        f.write(text)
        f.flush()
        os.fsync(f.fileno())
    alt = open(datei, "r+b") if datei.is_file() else None
    os.replace(halb, datei)
    if alt:
        with alt:
            alt.write(b"0" * os.fstat(alt.fileno()).st_size)
            alt.flush()
            os.fsync(alt.fileno())


# ── Fragen ──


def frage_ja(text):
    return not input(f"{text} [J/n] ").strip().lower().startswith("n")


def neues_passwort():
    print("  Mindestens 8 Zeichen, am besten ein kurzer Satz. Beim Tippen siehst du nichts, das ist normal.")
    print("  Heb es gut auf, zum Beispiel im Passwort-Manager. Ohne das Passwort nützt der Schlüssel auch dir nichts mehr.")
    while True:
        eins = getpass.getpass("  Neues Passwort: ")
        if len(eins) < 8:
            print("  Das ist zu kurz.")
        elif getpass.getpass("  Noch einmal: ") != eins:
            print("  Das waren zwei verschiedene.")
        else:
            return eins


def mache_auf(text):
    if ist_offen(text):
        return bytes.fromhex(text)
    for versuch in range(3):
        geheim = packe_aus(text, getpass.getpass("Passwort für deinen Update-Schlüssel: "))
        if geheim:
            return geheim
        print("Das stimmt nicht." + (" Versuch es noch mal." if versuch < 2 else ""))
    raise KeinSchluessel("Ohne das Passwort geht der Schlüssel nicht auf.")


def schuetze(geheim):
    text = verpacke(geheim, neues_passwort())
    schreibe(ORT, text)
    print("  Der Schlüssel ist jetzt geschützt.")
    pflege_kopien(geheim, text)


# ── Kopien auf Sticks ──


def sticks():
    name = getpass.getuser()
    for oben in (Path("/run/media") / name, Path("/media") / name):
        try:
            yield from sorted(o for o in oben.iterdir() if o.is_dir() and os.access(o, os.W_OK))
        except OSError:
            pass


def pflege_kopien(geheim, text):
    """Liegt auf einem Stick noch eine ungeschützte oder ältere Kopie, kommt die neue dorthin."""
    gefunden = False
    for stick in sticks():
        kopie = stick / ORT.name
        da = lies(kopie)
        if not da:
            continue
        gefunden = True
        if da == text.strip():
            print(f"  Die Kopie auf „{stick.name}“ ist schon die neue.")
        elif ist_offen(da) and da != geheim.hex():
            print(f"  Auf „{stick.name}“ liegt ein anderer Schlüssel. Den lasse ich in Ruhe.")
        elif frage_ja(f"  Auf „{stick.name}“ liegt {'eine ungeschützte' if ist_offen(da) else 'eine alte'} Kopie. Durch die neue ersetzen?"):
            try:
                schreibe(kopie, text)
                print("  Erledigt.")
            except OSError as e:
                print(f"  Das ging nicht: {e.strerror}")
    if not gefunden:
        print("  Hast du eine Kopie auf einem Stick? Dann steck ihn ein und starte  drazyx --schluessel")


def hole(gibt_es_schon):
    """Zum Unterschreiben. Fehlt der Schlüssel, obwohl ihn schon andere Drazyx kennen, nehmen die keine Updates mehr an."""
    text = lies(ORT)
    if text:
        geheim = mache_auf(text)
        if ist_offen(text):
            print("\nDein Schlüssel für Updates liegt noch ungeschützt auf diesem PC.")
            print("Wer ihn kopiert, könnte deinen Freunden ein gefälschtes Update schicken.")
            if frage_ja("Jetzt mit einem Passwort schützen? Danach brauchst du es jedes Mal beim Verteilen."):
                schuetze(geheim)
        return geheim
    if gibt_es_schon:
        print(f"\nDein Schlüssel für Updates fehlt ({ORT}).")
        print("Hast du ihn noch, zum Beispiel auf einem Stick, dann kopier ihn erst dorthin.")
        print("Legst du einen neuen an, musst du Drazyx allen einmal neu schicken.")
        if not input("Neuen Schlüssel anlegen? [j/N] ").strip().lower().startswith("j"):
            raise KeinSchluessel("Ohne den Schlüssel geht es nicht weiter.")
    geheim = unterschrift.neuer_schluessel()
    print("\nNeu: ein Schlüssel, mit dem du Updates unterschreibst. Er bekommt ein Passwort.")
    schreibe(ORT, verpacke(geheim, neues_passwort()))
    print(f"  Heb die Datei auf, am besten mit einer Kopie auf einem Stick:\n  {ORT}")
    return geheim


def verwalte():
    """drazyx --schluessel"""
    text = lies(ORT)
    if not text:
        print("Auf diesem PC liegt kein Schlüssel für Updates. Du bekommst einen, wenn du  drazyx --feedback  einrichtest.")
        return 1
    if ist_offen(text):
        print("Dein Schlüssel für Updates ist noch ungeschützt. Gib ihm ein Passwort:")
        schuetze(bytes.fromhex(text))
        return 0
    print("Dein Schlüssel für Updates ist mit einem Passwort geschützt.")
    geheim = mache_auf(text)
    if input("Passwort ändern? [j/N] ").strip().lower().startswith("j"):
        schuetze(geheim)
        return 0
    pflege_kopien(geheim, text)
    for stick in sticks():
        if not (stick / ORT.name).exists() and frage_ja(f"  Eine Kopie auf „{stick.name}“ legen?"):
            schreibe(stick / ORT.name, text + "\n")
            print("  Erledigt.")
    return 0
