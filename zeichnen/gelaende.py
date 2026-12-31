"""Zeichnet eine Höhenkarte so, wie man sie aus einem festen Blickpunkt sieht."""
from stift import *


def karte(n, zellen, r, oktaven=9, rest=0.5, grat=1.0, daempf=0.9, weite=None):
    """Gebirge mit scharfen Graten. In Tälern bleibt es ruhiger, oben wird es zackig."""
    h, k, g = np.zeros((n, n), F), 1.0, np.ones((n, n), F)
    for i in range(oktaven):
        z = zellen * 2**i
        if z > n / 2.5:
            break
        x = rausch(n, n, z, z, r)
        e = 1 - np.abs(np.tanh(1.15 * x))
        e = grat * e * e + (1 - grat) * (0.5 + 0.4 * x)
        h += k * e * g
        g = np.clip(e * g * 1.6, 0, 1) ** daempf
        k *= rest
    return (h - h.min()) / (h.max() - h.min())


def blick(hoehe, welt, auge, brennweite, horizont, nah, fern, schritte=1500, seite=0.0):
    """Für jeden Bildpunkt: wo trifft der Blick aufs Gelände? welt = Kantenlänge der Karte, Kamera steht bei x = welt/2, z = 0."""
    n = hoehe.shape[0]
    z = np.geomspace(nah, fern, schritte).astype(F)
    dx = (a[0] / brennweite + seite).astype(F)
    X = welt / 2 + dx[None, :] * z[:, None]
    hh = nd.map_coordinates(hoehe, [np.broadcast_to((z / welt * (n - 1))[:, None], X.shape), X / welt * (n - 1)], order=1, mode="nearest")
    p = horizont - brennweite * (hh - auge) / z[:, None]  # Höhe im Bild, nach unten wachsend
    m = np.minimum.accumulate(p, axis=0)
    vz = (np.arange(H) + 0.5) / H
    treffer, tiefe = np.zeros((H, B), bool), np.full((H, B), fern, F)
    for i in range(B):
        s = -m[:, i]  # wächst
        k = np.searchsorted(s, -vz)  # erster Schritt, der so hoch reicht
        ok = k < schritte
        kk = np.clip(k, 1, schritte - 1)
        s0, s1 = s[kk - 1], p[kk, i] * -1
        t = np.where((s1 > s0) & (k > 0), (-vz - s0) / np.maximum(s1 - s0, 1e-9), 0).clip(0, 1)
        tiefe[:, i] = z[kk - 1] + (z[kk] - z[kk - 1]) * t
        treffer[:, i] = ok
    return treffer, tiefe, welt / 2 + dx[None, :] * tiefe


def nimm(feld, x, z, welt):
    n = feld.shape[0]
    return nd.map_coordinates(feld, [z / welt * (n - 1), x / welt * (n - 1)], order=1, mode="nearest").astype(F)


def normalen(hoehe, welt):
    d = welt / (hoehe.shape[0] - 1)
    gz, gx = np.gradient(hoehe, d)
    l = np.sqrt(gx * gx + gz * gz + 1)
    return -gx / l, 1 / l, -gz / l


def schatten(hoehe, welt, steigung, von="links", rand=0.0):
    """Licht kommt genau von der Seite. Ergebnis 1 = Sonne, 0 = Schatten, weicher Rand"""
    n = hoehe.shape[0]
    d = welt / (n - 1)
    h = hoehe if von == "links" else hoehe[:, ::-1]
    strahl = h + np.arange(n, dtype=F)[None, :] * d * steigung
    m = np.maximum.accumulate(strahl, axis=1)
    s = np.clip(1 - (m - strahl) / max(rand, 1e-6), 0, 1).astype(F)
    return s if von == "links" else s[:, ::-1]


def wasche(h, tropfen, saat=1, radius=3, hoehe=1.0, nimmt=0.30, laesst=0.30, fasst=8.0, dunst=0.015, traeg=0.06, weg=70):
    """Lässt es auf die Karte regnen, bis Rinnen und Grate entstehen. „hoehe“ bestimmt, wie steil die Karte dabei gilt."""
    import ctypes

    lib = ctypes.CDLL(os.path.join(AUS, "liberosion.so"))
    f = ctypes.c_float
    k = (h * hoehe).astype(F).copy(order="C")
    lib.regen(k.ctypes.data_as(ctypes.POINTER(f)), h.shape[0], ctypes.c_long(int(tropfen)), ctypes.c_ulonglong(saat * 7919 + 12345), radius, f(nimmt), f(laesst), f(fasst), f(dunst), f(traeg), weg)
    return k / hoehe


def kanten(b, z, treffer, staerke=0.9):
    """Treppchen an Graten glätten: nur dort, wo die Entfernung springt"""
    t = np.where(treffer, z, z.max() * 1.6)
    l = np.log(t)
    sprung = np.maximum(nd.maximum_filter(l, 3) - nd.minimum_filter(l, 3) - 0.035, 0)
    m = np.clip(nd.gaussian_filter(np.minimum(sprung * 12, 1).astype(F), 0.6) * 1.6, 0, 1)
    return mix(b, nd.gaussian_filter(b, (0.75, 0.75, 0)), m * staerke)
