"""Macht aus firefox.exe eine drazyx.exe: Name, Symbole und eigener Profilordner.

Nur Bordmittel, damit es auf jedem Rechner läuft. Die Datei wird dabei nicht länger, nichts
verschiebt sich: Texte werden an Ort und Stelle ersetzt, die Symbole kommen in den alten Platz.
"""
import struct

SYMBOL, SYMBOLGRUPPE, VERSION = 3, 14, 16
SPRACHE = 1033


class ExeFehler(Exception):
    pass


class Exe:
    def __init__(self, daten):
        self.b = bytearray(daten)
        pe = struct.unpack_from("<I", self.b, 0x3C)[0]
        if self.b[pe : pe + 4] != b"PE\0\0" or struct.unpack_from("<H", self.b, pe + 24)[0] != 0x20B:
            raise ExeFehler("kein 64-Bit-Programm")
        anzahl, laenge = struct.unpack_from("<H", self.b, pe + 6)[0], struct.unpack_from("<H", self.b, pe + 20)[0]
        self.verzeichnisse, self.summe = pe + 24 + 112, pe + 24 + 64
        for i in range(anzahl):
            k = pe + 24 + laenge + 40 * i
            if self.b[k : k + 8].rstrip(b"\0") == b".rsrc":
                belegt, self.rva, laenge, self.ort = struct.unpack_from("<IIII", self.b, k + 8)
                self.platz = min(belegt, laenge)
                return
        raise ExeFehler("keine Symbole gefunden")

    # ── Unterschrift ──
    def ohne_unterschrift(self):
        """Mozillas Unterschrift gilt nach der Änderung nicht mehr, also ganz weg damit."""
        ort, laenge = struct.unpack_from("<II", self.b, self.verzeichnisse + 8 * 4)
        if ort:
            struct.pack_into("<II", self.b, self.verzeichnisse + 8 * 4, 0, 0)
            if ort + laenge >= len(self.b) - 8:
                del self.b[ort:]

    # ── Texte ──
    def text(self, alt, neu):
        """Genau diesen Text tauschen. Er muss genau einmal vorkommen und der neue darf nicht länger sein."""
        such = b"\0" + alt + b"\0"
        if self.b.count(such) != 1 or len(neu) > len(alt):
            raise ExeFehler(f"„{alt.decode()}“ nicht eindeutig gefunden")
        i = self.b.index(such) + 1
        self.b[i : i + len(alt)] = neu.ljust(len(alt), b"\0")

    def nummer(self, alt, neu):
        if len(alt) != len(neu) or alt not in self.b:
            raise ExeFehler("Baunummer nicht gefunden")
        self.b = self.b.replace(alt, neu)

    # ── Symbole und Angaben ──
    def lies(self):
        """{(Typ, Name): Daten}"""
        r = {}

        def knoten(o, pfad):
            namen, nummern = struct.unpack_from("<HH", self.b, self.ort + o + 12)
            for i in range(namen + nummern):
                n, z = struct.unpack_from("<II", self.b, self.ort + o + 16 + 8 * i)
                if n & 0x80000000:
                    q = self.ort + (n & 0x7FFFFFFF)
                    n = bytes(self.b[q + 2 : q + 2 + 2 * struct.unpack_from("<H", self.b, q)[0]]).decode("utf-16le")
                if z & 0x80000000:
                    knoten(z & 0x7FFFFFFF, pfad + (n,))
                else:
                    rva, laenge = struct.unpack_from("<II", self.b, self.ort + z)
                    d = self.ort + rva - self.rva
                    r[pfad[:2]] = bytes(self.b[d : d + laenge])

        knoten(0, ())
        return r

    def schreibe(self, eintraege):
        baum = {}
        for (typ, name), daten in eintraege.items():
            baum.setdefault(typ, {})[name] = daten
        # Windows verlangt: erst Namen alphabetisch, dann Nummern aufsteigend
        folge = lambda k: (isinstance(k, int), k if isinstance(k, int) else 0, "" if isinstance(k, int) else k)
        typen = sorted(baum, key=folge)
        koepfe = 16 + 8 * len(typen) + sum(16 + 8 * len(baum[t]) + 24 * len(baum[t]) for t in typen)
        n_blaetter = sum(len(baum[t]) for t in typen)
        texte_ab = koepfe + 16 * n_blaetter
        aus, texte, daten = bytearray(texte_ab), bytearray(), []
        texte_ort = {}
        for k in [t for t in typen if isinstance(t, str)] + [n for t in typen for n in baum[t] if isinstance(n, str)]:
            if k not in texte_ort:
                texte_ort[k] = texte_ab + len(texte)
                texte += struct.pack("<H", len(k)) + k.encode("utf-16le")
        name = lambda k: k if isinstance(k, int) else 0x80000000 | texte_ort[k]

        def verzeichnis(o, schluessel, ziele):
            namen = sum(isinstance(k, str) for k in schluessel)
            struct.pack_into("<IIHHHH", aus, o, 0, 0, 0, 0, namen, len(schluessel) - namen)
            for i, (k, z) in enumerate(zip(schluessel, ziele)):
                struct.pack_into("<II", aus, o + 16 + 8 * i, name(k), z)

        frei, blatt = 16 + 8 * len(typen), koepfe
        ziele = []
        for t in typen:
            namen = sorted(baum[t], key=folge)
            ziele.append(0x80000000 | frei)
            hier, frei = frei, frei + 16 + 8 * len(namen)
            unter = []
            for n in namen:
                unter.append(0x80000000 | frei)
                verzeichnis(frei, [SPRACHE], [blatt])
                daten.append((blatt, baum[t][n]))
                frei, blatt = frei + 24, blatt + 16
            verzeichnis(hier, namen, unter)
        verzeichnis(0, typen, ziele)
        aus += texte
        for blatt, d in daten:
            aus += b"\0" * (-len(aus) % 8)
            struct.pack_into("<IIII", aus, blatt, self.rva + len(aus), len(d), 0, 0)
            aus += d
        if len(aus) > self.platz:
            raise ExeFehler("Die neuen Symbole sind zu groß")
        # Der Rest wird mit Nullen gefüllt und die Größe bleibt, wie sie war: Entsteht zum
        # nächsten Abschnitt eine Lücke, startet Windows das Programm nicht (Wine schon)
        self.b[self.ort : self.ort + self.platz] = aus.ljust(self.platz, b"\0")

    def mit_pruefsumme(self):
        struct.pack_into("<I", self.b, self.summe, 0)
        s = sum(memoryview(bytes(self.b) + b"\0" * (len(self.b) % 2)).cast("H"))
        while s >> 16:
            s = (s & 0xFFFF) + (s >> 16)
        struct.pack_into("<I", self.b, self.summe, s + len(self.b))
        return bytes(self.b)


def symbolgruppe(eintraege, gruppe, ico, ab):
    """Eine .ico-Datei mit allen Größen einsetzen. Gibt die nächste freie Nummer zurück."""
    anzahl = struct.unpack_from("<H", ico, 4)[0]
    kopf = ico[:6]
    for i in range(anzahl):
        eintrag = ico[6 + 16 * i : 22 + 16 * i]
        laenge, ort = struct.unpack_from("<II", eintrag, 8)
        eintraege[(SYMBOL, ab + i)] = ico[ort : ort + laenge]
        kopf += eintrag[:12] + struct.pack("<H", ab + i)
    eintraege[(SYMBOLGRUPPE, gruppe)] = kopf
    return ab + anzahl


def angaben(version, werte):
    """Was in den Datei-Eigenschaften und im Task-Manager steht."""

    def block(schluessel, wert=b"", kinder=b"", text=False):
        k = schluessel.encode("utf-16le") + b"\0\0"
        k += b"\0" * (-(6 + len(k)) % 4)
        inhalt = k + wert
        if kinder:
            inhalt += b"\0" * (-(6 + len(inhalt)) % 4) + kinder
        return struct.pack("<HHH", 6 + len(inhalt), len(wert) // 2 if text else len(wert), int(text or not wert)) + inhalt

    def reihe(teile):
        aus = b""
        for t in teile:
            aus += b"\0" * (-len(aus) % 4) + t
        return aus

    z = (tuple(int(x) for x in version.split(".")) + (0, 0, 0, 0))[:4]
    hoch, tief = z[0] << 16 | z[1], z[2] << 16 | z[3]
    fest = struct.pack("<13I", 0xFEEF04BD, 0x10000, hoch, tief, hoch, tief, 0x3F, 0, 0x40004, 1, 0, 0, 0)
    texte = reihe(block(k, w.encode("utf-16le") + b"\0\0", text=True) for k, w in werte.items())
    return block(
        "VS_VERSION_INFO",
        fest,
        reihe([
            block("StringFileInfo", kinder=block("000004b0", kinder=texte)),
            block("VarFileInfo", kinder=block("Translation", struct.pack("<HH", 0, 1200))),
        ]),
    )


def baue_exe(daten, heisst, *, kennung_alt, baunummer_alt, baunummer, firefox, symbol, symbol_privat):
    e = Exe(daten)
    e.ohne_unterschrift()
    # Hersteller und Kennung bestimmen, in welchem Ordner das Profil liegt und welches Fenster zu wem gehört
    e.text(b"Mozilla", heisst.haus.encode())
    e.text(kennung_alt.encode(), heisst.fenster.encode())
    e.nummer(baunummer_alt.encode(), baunummer.encode())
    alt = e.lies()
    behalten = {k: d for k, d in alt.items() if k[0] not in (SYMBOL, SYMBOLGRUPPE, VERSION)}
    naechste = 1
    for gruppe in (1, 2, 6, 32512):  # Programm, Dokument, PDF, Fenster
        naechste = symbolgruppe(behalten, gruppe, symbol, naechste)
    naechste = symbolgruppe(behalten, 5, symbol_privat, naechste)
    for gruppe in (3, 4):  # Neues Fenster, neuer Tab: neutrale Symbole bleiben
        if (SYMBOLGRUPPE, gruppe) in alt:
            kopf = bytearray(alt[(SYMBOLGRUPPE, gruppe)])
            for i in range(struct.unpack_from("<H", kopf, 4)[0]):
                nr = struct.unpack_from("<H", kopf, 6 + 14 * i + 12)[0]
                behalten[(SYMBOL, naechste)] = alt[(SYMBOL, nr)]
                struct.pack_into("<H", kopf, 6 + 14 * i + 12, naechste)
                naechste += 1
            behalten[(SYMBOLGRUPPE, gruppe)] = bytes(kopf)
    behalten[(VERSION, 1)] = angaben(firefox, {
        "Comments": "Die Technik darunter ist Firefox von Mozilla.",
        "CompanyName": "Drazyx",
        "FileDescription": "Drazyx",
        "FileVersion": firefox,
        "InternalName": heisst.programm,
        "LegalCopyright": "Firefox © Mozilla und Mitwirkende, MPL 2.0. Drazyx ist kein Produkt von Mozilla.",
        "OriginalFilename": f"{heisst.programm}.exe",
        "ProductName": "Drazyx",
        "ProductVersion": firefox,
    })
    e.schreibe(behalten)
    return e.mit_pruefsumme()
