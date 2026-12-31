"""Unterschriften für Drazyx-Updates: Ed25519 nach RFC 8032, ohne Zusatzpakete.

Der geheime Schlüssel liegt nur bei dem, der Drazyx verteilt. In jedem verschickten Drazyx steckt der öffentliche dazu.
So nimmt Drazyx nur Updates an, die wirklich von dort kommen, auch wenn jemand die Adresse mit den Updates kapert.
"""
import hashlib
import secrets

P = 2**255 - 19
ORDNUNG = 2**252 + 27742317777372353535851937790883648493
D = -121665 * pow(121666, -1, P) % P
WURZEL = pow(2, (P - 1) // 4, P)  # Wurzel aus -1


def _zahl(*teile):
    return int.from_bytes(hashlib.sha512(b"".join(teile)).digest(), "little")


# ── Punkte auf der Kurve, als (X, Y, Z, T) mit x = X/Z, y = Y/Z und xy = T/Z ──


def _plus(p, q):
    a, b = (p[1] - p[0]) * (q[1] - q[0]) % P, (p[1] + p[0]) * (q[1] + q[0]) % P
    c, d = 2 * p[3] * q[3] * D % P, 2 * p[2] * q[2] % P
    e, f, g, h = b - a, d - c, d + c, b + a
    return e * f % P, g * h % P, f * g % P, e * h % P


def _mal(zahl, p):
    summe = (0, 1, 1, 0)
    while zahl:
        if zahl & 1:
            summe = _plus(summe, p)
        p = _plus(p, p)
        zahl >>= 1
    return summe


def _packe(p):
    z = pow(p[2], -1, P)
    x, y = p[0] * z % P, p[1] * z % P
    return (y | (x & 1) << 255).to_bytes(32, "little")


def _lies(daten):
    """Der Punkt zu 32 Bytes, oder None, wenn es keiner ist."""
    zahl = int.from_bytes(daten, "little")
    ungerade, y = zahl >> 255, zahl & (1 << 255) - 1
    if y >= P:
        return None
    quadrat = (y * y - 1) * pow(D * y * y + 1, -1, P) % P
    x = pow(quadrat, (P + 3) // 8, P)
    if (x * x - quadrat) % P:
        x = x * WURZEL % P
    if (x * x - quadrat) % P or (x == 0 and ungerade):
        return None
    if x & 1 != ungerade:
        x = P - x
    return x, y, 1, x * y % P


BASIS = _lies((4 * pow(5, -1, P) % P).to_bytes(32, "little"))


# ── Schlüssel und Unterschriften ──


def neuer_schluessel():
    return secrets.token_bytes(32)


def _teile(geheim):
    h = hashlib.sha512(geheim).digest()
    return int.from_bytes(h[:32], "little") & (1 << 254) - 8 | 1 << 254, h[32:]


def oeffentlich(geheim):
    return _packe(_mal(_teile(geheim)[0], BASIS))


def unterschreibe(geheim, daten):
    zahl, rest = _teile(geheim)
    r = _zahl(rest, daten) % ORDNUNG
    vorne = _packe(_mal(r, BASIS))
    return vorne + ((r + _zahl(vorne, oeffentlich(geheim), daten) * zahl) % ORDNUNG).to_bytes(32, "little")


def stimmt(schluessel, daten, unterschrift):
    if len(schluessel) != 32 or len(unterschrift) != 64:
        return False
    a, r, s = _lies(schluessel), _lies(unterschrift[:32]), int.from_bytes(unterschrift[32:], "little")
    if not a or not r or s >= ORDNUNG:
        return False
    links, rechts = _mal(s, BASIS), _plus(r, _mal(_zahl(unterschrift[:32], schluessel, daten) % ORDNUNG, a))
    return _packe(links) == _packe(rechts)


# ── Für Drazyx: Version und Prüfsumme vom Paket ──


def _update(info):
    return f"DRX-Update\n{info['version']}\n{info['sha256']}\n".encode()


def unterschreibe_update(geheim, info):
    return info | {"unterschrift": unterschreibe(geheim, _update(info)).hex()}


def update_stimmt(schluessel, info):
    try:
        return stimmt(bytes.fromhex(schluessel), _update(info), bytes.fromhex(info["unterschrift"]))
    except (KeyError, TypeError, ValueError):
        return False
