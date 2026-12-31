"""Holt das unveränderte Firefox direkt von Mozilla: Version nachsehen, laden, prüfen, auspacken.

Drazyx verteilt selbst kein Firefox. Jeder Rechner lädt es bei Mozilla und baut sich daraus Drazyx.
"""
import base64
import hashlib
import json
import lzma
import platform
import re
import ssl
import struct
import time
import urllib.error
import urllib.request
from pathlib import Path

HIER = Path(__file__).resolve().parent
VERSIONEN = "https://product-details.mozilla.org/1.0/firefox_versions.json"
LAGER = "https://download-installer.cdn.mozilla.net/pub/firefox/releases"
KENNUNG = {"User-Agent": "Drazyx"}
HOECHSTENS = 600 << 20  # so groß wird ein Firefox-Paket nie

# Damit unterschreibt Mozilla jedes Firefox-Update: „Release MAR signing key 1“ und „2“. Im Quelltext von Firefox liegen sie unter
# toolkit/mozapps/update/updater/release_primary.der und release_secondary.der, und jedes Firefox bringt sie selbst mit.
# Hier steht von beiden nur die große Zahl, mit der man nachrechnet (RSA, 4096 Bit).
KANAL = "firefox-mozilla-release"
SCHLUESSEL = (
    (
        "xCHbY+fP3dvaP9XVbmK6i4rbqo72INEWgDSYbr/DIYfCSzHC9H8pU8dyjt+Nd8OtoUZtBD1N9fP7SlrvPZSIZSW4k0e9Ky5aV3Uy+ivamSvYszkhqd"
        "eP2y7MBu73XHKYONR9PnKa+ovmREwSEI+h1e0ebm8zvF7Ndwx0mOeZkDu9SDkDGg4aj2xrJyBBOuGVjuctMZ6l1davANI5xiJ0GBEU3tR1gJs1T4vL"
        "Bis5mEFn9y4kgyw/HrxmRYGnZL4fLb2fTI+pNW0Twu3KWwwiLgLkkVrNWiHSk7YWqxjcg5IA3pQETQ17paTHoB5Mnkvuh6MkDXvRG5VgAHZAigr6fJ"
        "MsasOUaBeos/cD1LDQEIObpetlxc0Fiu/lvUts0755otkhI+yv35+wUa6GJrsECsT7c/LaFtQXg06aGXbMLDn0bE/e+nw9KWT/rE1iYXMFkzrqoTeY"
        "J+v7/fD/ywU8m8l4CZmXxzd/RogMrM3xl+j4ucAAltDQyL4yLySaIT05w5U8z2zJDEXFvpFDSRfFK3kjLwGub7wNwaQDuh/msIUdavu4g+GNikCXAJ"
        "8AssLuYatyHoltd2tf+EIIDW3UzzLpymnLo3cAz3IPfXyqVB+mcLcpqbHjl3hWms6l1wGtz6S4WqdrWs/KfzS5EyDKr63xn1Rg/XFmR57EsFEXAZ8="
    ),
    (
        "vki6CZE2td7jAtx/+51mV7w+/xA16HegUXVaesBC/00jG6aAMRo7fczXolCzhMatBeTWrweXsiJ9UhwMhanjV9uZ1Nj6ITBDtG7WB9ottf+GOpu8/V"
        "4PwwFWl4zQ5rjSvnZLGpLPY2KIN0wxArbaAqz8XsP3WePY7RL+7mG1CX/HEXSDzWMN+OIjZTmd5Z7pkRpUIoRSlGu4bR7J9D31xCEBnZqP4p8nCqOJ"
        "ZHUk0O5B93z9WprMggQ/BLW4AidAIgBLeSXmGRh4p+kVlYmbKkMDn+/h/iuP4rhnG1+kk7thnQIGwaqa/MDqijpPtlkQTKPcbrw4MthiWgo2Ag0UuN"
        "S2HqH1TCQMq/lslTgiEaJ1xYTE8xA9lYPS6nFzQpvmDOaaXMg7O6rdnDoCOKMipkb27RRlnZe8VV5OTF/e5yw6chEF7dSGfSv4HIMf6wKIWAznacmN"
        "CVDbwESrfOdGVWWjT9Qvv92v/hnoVHdhYJ9sZKI5xVzM0bNZy25cQACFFFMMSfsutM5D8apqmOpmOZF/aoKQeSAmE+HKAXt785x+buHjlYjqE1SmqG"
        "2GUOmvaFV8NeWvUOoeA8jtGEC+qJ/32l7KXHVoVYje7hncEzxzR1VVURArga5PWIVnSEQoturNKNBPQ3pso6S/YmWOV64NQxJ6oJ7swf3MkDa1enk="
    ),
)
SHA384 = bytes.fromhex("3041300d060960864801650304020205000430")  # sagt in der Unterschrift, womit gerechnet wurde


class LadeFehler(Exception):
    pass


def system():
    if platform.system() == "Windows":
        return "win64"  # läuft auch auf Windows-Rechnern mit ARM-Prozessor
    return "linux-aarch64" if platform.machine() in ("arm64", "aarch64") else "linux-x86_64"


def _sicher():
    """TLS-Prüfung mit den Zertifikaten vom System. Auf frischen Windows-Rechnern fehlen
    manche davon noch, deshalb liegt dort zusätzlich die Liste von Mozilla dabei."""
    ctx = ssl.create_default_context()
    liste = HIER / "zertifikate.pem"
    if liste.is_file():
        ctx.load_verify_locations(cafile=str(liste))
    return ctx


class NurSicher(urllib.request.HTTPRedirectHandler):
    """Auch eine Weiterleitung darf nicht auf eine unverschlüsselte Adresse führen."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not newurl.startswith("https://"):
            raise LadeFehler("Unsichere Weiterleitung: " + newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def oeffne(adresse, ab=0, warte=30):
    if not adresse.startswith("https://"):
        raise LadeFehler("Nur sichere Adressen erlaubt: " + adresse)
    kopf = dict(KENNUNG)
    if ab:
        kopf["Range"] = f"bytes={ab}-"
    oeffner = urllib.request.build_opener(urllib.request.HTTPSHandler(context=_sicher()), NurSicher)
    return oeffner.open(urllib.request.Request(adresse, headers=kopf), timeout=warte)


def hole(adresse, versuche=3, hoechstens=8 << 20, frist=90):
    """Holt etwas Kleines am Stück. Wer am anderen Ende sitzt, soll damit niemanden aufhalten können: Kommen mehr Bytes als
    „hoechstens“ oder dauert es länger als „frist“ Sekunden, ist Schluss. Sonst würde eine Adresse, die ewig tropft, auch alle
    Sicherheitsupdates von Firefox blockieren."""
    for n in range(versuche):
        ende, teile, da = time.monotonic() + frist, [], 0
        try:
            with oeffne(adresse) as a:
                while stueck := a.read1(1 << 16):
                    teile.append(stueck)
                    da += len(stueck)
                    if da > hoechstens:
                        raise LadeFehler(f"{adresse}: viel größer als erwartet")
                    if time.monotonic() > ende:
                        raise LadeFehler(f"{adresse}: antwortet zu langsam")
            return b"".join(teile)
        except (OSError, urllib.error.URLError) as e:
            if n + 1 == versuche or getattr(e, "code", 0) in (403, 404):
                raise LadeFehler(f"{adresse}: {e}") from e
            time.sleep(2 + 3 * n)


def neueste():
    version = json.loads(hole(VERSIONEN)).get("LATEST_FIREFOX_VERSION", "")
    if not re.fullmatch(r"\d+(\.\d+){1,3}", version):
        raise LadeFehler("Mozilla nennt keine brauchbare Version")
    return version


def als_zahl(version):
    return tuple(int(z) for z in re.findall(r"\d+", version))


def lade(version, ordner, melde=lambda prozent: None, art=None, bremse=0, gelernt=()):
    """Lädt das Paket einer Version, prüft Prüfsumme und Unterschrift und gibt den Pfad zurück.
    Mit bremse (Bytes je Sekunde) bleibt Luft im Netz, damit nebenbei kein Spiel ruckelt."""
    art = art or system()
    name = f"firefox-{version}.complete.mar"
    pfad = f"update/{art}/de/{name}"
    summen = hole(f"{LAGER}/{version}/SHA512SUMS").decode()
    treffer = re.search(rf"^([0-9a-f]{{128}})\s+{re.escape(pfad)}$", summen, re.M)
    if not treffer:
        raise LadeFehler(f"Für dieses System gibt es kein Firefox {version}")
    soll = treffer[1]

    ordner.mkdir(parents=True, exist_ok=True)
    fertig, teil = ordner / name, ordner / (name + ".teil")
    if fertig.is_file() and summe(fertig) == soll:
        pruefe_unterschrift(fertig, version, gelernt)
        return fertig
    for versuch in range(6):
        ab = teil.stat().st_size if teil.is_file() else 0
        try:
            with oeffne(f"{LAGER}/{version}/{pfad}", ab) as a, open(teil, "ab" if ab and a.status == 206 else "wb") as f:
                da = f.tell()
                gesamt = da + int(a.headers.get("Content-Length") or 0)
                letzte, minute, stand = 0, time.monotonic(), da
                if gesamt > HOECHSTENS:
                    raise LadeFehler("Das Firefox-Paket ist viel größer als erwartet")
                while stueck := a.read1(1 << 18):
                    f.write(stueck)
                    da += len(stueck)
                    if da > HOECHSTENS:
                        raise LadeFehler("Das Firefox-Paket ist viel größer als erwartet")
                    if time.monotonic() - minute > 60:
                        if da - stand < 1 << 17:  # hängt so gut wie, dann lieber neu verbinden
                            raise OSError("Verbindung zu langsam")
                        minute, stand = time.monotonic(), da
                    if bremse:
                        time.sleep(len(stueck) / bremse)
                    if gesamt and time.monotonic() - letzte > 0.1:
                        letzte = time.monotonic()
                        melde(da * 100 / gesamt)
            if gesamt and da < gesamt:
                raise OSError("Verbindung abgerissen")
            break
        except (OSError, urllib.error.URLError) as e:
            if getattr(e, "code", 0) == 416:
                teil.unlink(missing_ok=True)
            elif versuch == 5:
                raise LadeFehler(f"Download von Firefox {version}: {e}") from e
            time.sleep(2 + 2 * versuch)
    if summe(teil) != soll:
        teil.unlink()
        raise LadeFehler("Der Download ist beschädigt, die Prüfsumme stimmt nicht")
    try:
        pruefe_unterschrift(teil, version, gelernt)
    except LadeFehler:
        teil.unlink()
        raise
    teil.replace(fertig)
    return fertig


def summe(datei, art="sha512"):
    h = hashlib.new(art)
    with open(datei, "rb") as f:
        while stueck := f.read(1 << 20):
            h.update(stueck)
    return h.hexdigest()


def pruefe_unterschrift(paket, version, gelernt=()):
    """Kommt das Paket wirklich von Mozilla, und ist es die Version, die es sein soll? Die Prüfsumme liegt auf demselben Rechner
    wie das Paket. Wer dort hineinkommt, tauscht beides aus. Mozillas Unterschrift kann er nicht nachmachen."""
    falsch = LadeFehler("Das Firefox-Paket hat keine gültige Unterschrift von Mozilla")
    with open(paket, "rb") as f:
        kopf = f.read(20)
        if len(kopf) < 20 or kopf[:4] != b"MAR1":
            raise falsch
        groesse, anzahl = struct.unpack(">QI", kopf[8:])
        if groesse != Path(paket).stat().st_size or not 1 <= anzahl <= 8:
            raise falsch
        rechner, unterschriften = hashlib.sha384(kopf), []
        for _ in range(anzahl):
            stueck = f.read(8)
            art, laenge = struct.unpack(">II", stueck)
            if laenge > 4096:
                raise falsch
            rechner.update(stueck)
            unterschriften.append((art, f.read(laenge)))
        # Gleich dahinter steht, für welchen Kanal und welche Version das Paket ist. Das ist mit unterschrieben
        stueck = angaben = f.read(1 << 20)
        while stueck:
            rechner.update(stueck)
            stueck = f.read(1 << 20)
    ergebnis = SHA384 + rechner.digest()
    soll = int.from_bytes(b"\0\1" + b"\xff" * (509 - len(ergebnis)) + b"\0" + ergebnis, "big")
    zahlen = [int.from_bytes(base64.b64decode(s), "big") for s in (*SCHLUESSEL, *gelernt)]
    if not any(art == 2 and len(u) == 512 and pow(int.from_bytes(u, "big"), 65537, n) == soll for art, u in unterschriften for n in zahlen):
        raise falsch
    p = 4
    for _ in range(min(16, struct.unpack(">I", angaben[:4])[0])):
        laenge, kennung = struct.unpack(">II", angaben[p : p + 8])
        if kennung == 1:
            if angaben[p + 8 : p + laenge].split(b"\0")[:2] == [KANAL.encode(), version.encode()]:
                return
            break
        p += max(8, laenge)
    raise LadeFehler(f"Im Paket steckt nicht Firefox {version}")


def _verzeichnis(f, paket):
    """MAR ist Mozillas Update-Format: hinten ein Verzeichnis, davor die Dateien, jede für sich mit xz gepackt."""
    kopf = f.read(8)
    if kopf[:4] != b"MAR1":
        raise LadeFehler(f"{paket} ist kein Firefox-Paket")
    f.seek(struct.unpack(">I", kopf[4:])[0])
    verzeichnis = f.read(struct.unpack(">I", f.read(4))[0])
    p = 0
    while p < len(verzeichnis):
        ort, laenge, rechte = struct.unpack(">III", verzeichnis[p : p + 12])
        ende = verzeichnis.index(b"\0", p + 12)
        yield verzeichnis[p + 12 : ende].decode(), ort, laenge, rechte
        p = ende + 1


def schluessel_in(paket):
    """Mit welchen Schlüsseln Mozilla die nächsten Updates unterschreibt. Das steht in seinem Updater, und der steckt in jedem
    Paket. So geht es auch weiter, wenn Mozilla sie wechselt. Nur für Pakete, deren Unterschrift schon geprüft ist."""
    updater = b""
    with open(paket, "rb") as f:
        for name, ort, laenge, _ in list(_verzeichnis(f, paket)):
            if name in ("updater", "updater.exe"):
                f.seek(ort)
                updater = f.read(laenge)
    if updater[:6] == b"\xfd7zXZ\0":
        updater = lzma.decompress(updater)
    muster = rb"MAR signing key.{1,400}?\x02\x82\x02\x01\x00(.{512})\x02\x03\x01\x00\x01"
    return sorted({base64.b64encode(z).decode() for z in re.findall(muster, updater, re.S)})


def entpacke(paket, ziel):
    with open(paket, "rb") as f:
        for name, ort, laenge, rechte in list(_verzeichnis(f, paket)):
            if name.startswith("/") or ".." in name.split("/") or ":" in name or "\\" in name:
                raise LadeFehler("Unerlaubter Dateiname im Paket: " + name)
            f.seek(ort)
            datei = ziel / name
            datei.parent.mkdir(parents=True, exist_ok=True)
            with open(datei, "wb") as aus:  # in Stücken, sonst braucht der größte Brocken 400 MB Arbeitsspeicher
                xz = None
                while laenge:
                    stueck = f.read(min(laenge, 1 << 20))
                    if not stueck:
                        raise LadeFehler("Das Firefox-Paket ist nicht vollständig")
                    laenge -= len(stueck)
                    if xz is None:
                        xz = lzma.LZMADecompressor() if stueck[:6] == b"\xfd7zXZ\0" else False
                    aus.write(xz.decompress(stueck) if xz else stueck)
            if xz and not xz.eof:
                raise LadeFehler("Das Firefox-Paket ist beschädigt: " + name)
            datei.chmod(rechte & 0o777)
