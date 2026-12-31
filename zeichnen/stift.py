"""Gemeinsame Werkzeuge zum Zeichnen: Farben, Rauschen, Bergketten, Leuchten, Sterne. Gerechnet wird in linearem Licht."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator

AUS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "aus")
os.makedirs(AUS, exist_ok=True)
B, H = 2560, 1440
if os.environ.get("KLEIN"):  # zum Ausprobieren
    B, H = 1280, 720
S = B / 2560  # Maßstab: alle Pixelangaben gelten für 2560

F = np.float32
yy, xx = np.mgrid[0:H, 0:B].astype(F)
u, v = (xx + 0.5) / B, (yy + 0.5) / H  # 0..1
a = (xx - B / 2) / H  # gleiche Einheit wie v, Mitte = 0


def lin(c):
    c = np.asarray(c, F)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def gam(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, 12.92 * c, 1.055 * c ** (1 / 2.4) - 0.055)


def hexl(f):
    """#rrggbb -> lineares Licht"""
    f = f.lstrip("#")
    return lin(np.array([int(f[i : i + 2], 16) for i in (0, 2, 4)]) / 255).astype(F)


M1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]])
M2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]])


def lab(rgb):
    return np.cbrt(np.asarray(rgb) @ M1.T) @ M2.T


def unlab(l):
    return np.clip((np.asarray(l) @ np.linalg.inv(M2).T) ** 3 @ np.linalg.inv(M1).T, 0, None).astype(F)


def verlauf(t, stufen):
    """Farbverlauf ohne Knicke: stufen = [(Ort, '#farbe'), …]"""
    orte = [s[0] for s in stufen]
    farben = np.array([lab(hexl(s[1])) for s in stufen])
    tafel = unlab(PchipInterpolator(orte, farben, axis=0)(np.linspace(orte[0], orte[-1], 4096)))
    wo = np.clip((np.asarray(t) - orte[0]) / (orte[-1] - orte[0]), 0, 1) * 4095
    i = np.minimum(wo.astype(int), 4094)
    r = (wo - i)[..., None].astype(F)
    return tafel[i] * (1 - r) + tafel[i + 1] * r


def mix(x, y, m):
    m = np.asarray(m, F)
    if m.ndim == 2:
        m = m[..., None]
    return x * (1 - m) + y * m


def glatt(x, von, bis):
    t = np.clip((x - von) / (bis - von), 0, 1)
    return t * t * (3 - 2 * t)


def rausch(hoehe, breite, zellen_y, zellen_x, r):
    """Weiches Rauschen, ungefähr -1..1"""
    ny, nx = int(np.ceil(zellen_y)) + 4, int(np.ceil(zellen_x)) + 4
    g = r.standard_normal((ny, nx)).astype(F)
    y = np.linspace(1, 1 + zellen_y, hoehe)
    x = np.linspace(1, 1 + zellen_x, breite)
    # erst in x, dann in y mit kubischen Splines: schnell und ohne Kästchen
    t = nd.map_coordinates(g, np.meshgrid(np.arange(ny), x, indexing="ij"), order=3, mode="nearest")
    return nd.map_coordinates(t, np.meshgrid(y, np.arange(breite), indexing="ij"), order=3, mode="nearest").astype(F) * 0.62


def fbm(hoehe, breite, zellen_y, zellen_x, r, oktaven=6, rest=0.5):
    s, k, n = 0, 1.0, 0
    for i in range(oktaven):
        if zellen_x * 2**i > breite / 2:
            break
        s = s + k * rausch(hoehe, breite, zellen_y * 2**i, zellen_x * 2**i, r)
        n += k * k
        k *= rest
    return s / np.sqrt(n)


def rausch1(n, zellen, r):
    g = r.standard_normal(int(np.ceil(zellen)) + 4)
    return nd.map_coordinates(g, [np.linspace(1, 1 + zellen, n)], order=3, mode="nearest") * 0.7


def grat(n, zellen, r, oktaven=8, rest=0.5, spitz=0.6):
    """Bergkamm: „spitz“ macht aus runden Hügeln scharfe Gipfel. Ergebnis ungefähr 0..1"""
    s, k, w = np.zeros(n), 1.0, 0
    for i in range(oktaven):
        z = zellen * 2**i
        if z > n / 3:
            break
        x = rausch1(n, z, r)
        eck = 1 - 2 * np.abs(np.tanh(x * 1.1))
        s += k * ((1 - spitz) * x * 0.7 + spitz * eck)
        w += k
        k *= rest
    s /= w
    return (s - s.min()) / (s.max() - s.min())


def weich(b, s):
    """Gauß, auch sehr breit noch schnell"""
    s = s * S
    if s < 0.3:
        return b
    if s > 6:
        k = max(1, int(s / 3))
        hh, bb = b.shape[0] // k + 1, b.shape[1] // k + 1
        klein = nd.zoom(b, (hh / b.shape[0], bb / b.shape[1]) + (1,) * (b.ndim - 2), order=1, grid_mode=True, mode="nearest") if k < 3 else flaeche(b, hh, bb)
        klein = nd.gaussian_filter(klein, (s * hh / b.shape[0], s * bb / b.shape[1]) + (0,) * (b.ndim - 2), mode="nearest")
        return hoch(klein, b.shape[0], b.shape[1])
    return nd.gaussian_filter(b, (s, s) + (0,) * (b.ndim - 2), mode="nearest").astype(F)


def flaeche(b, hh, bb):
    arr = b if b.ndim == 3 else b[..., None]
    aus = np.stack([np.asarray(Image.fromarray(arr[..., i].astype(F), "F").resize((bb, hh), Image.BOX)) for i in range(arr.shape[2])], -1)
    return aus if b.ndim == 3 else aus[..., 0]


def hoch(b, hh, bb):
    arr = b if b.ndim == 3 else b[..., None]
    aus = np.stack([np.asarray(Image.fromarray(arr[..., i].astype(F), "F").resize((bb, hh), Image.BICUBIC)) for i in range(arr.shape[2])], -1)
    return aus if b.ndim == 3 else aus[..., 0]


def unter(linie, weichheit=1.0):
    """Maske: 1 unterhalb der Linie (Pixel-Höhe je Spalte), Kante geglättet"""
    return np.clip((yy - linie[None, :]) / weichheit + 0.5, 0, 1).astype(F)


def sterne(r, anzahl=1500, bis=0.6, farbig=0.25):
    b = np.zeros((H, B, 3), F)
    n = int(anzahl)
    x, y = r.uniform(3, B - 4, n), r.uniform(0, 1, n) ** 1.1 * bis * H + 2
    hell = np.exp(r.normal(-2.6, 1.05, n)).clip(0.01, 2.2)
    ton = r.normal(0, farbig, n)
    for X, Y, h, t in zip(x, y, hell, ton):
        g = (0.62 + 0.5 * min(h, 1.2)) * max(S, 0.6)
        k = int(np.ceil(g * 3.2))
        x0, y0 = int(X), int(Y)
        gy, gx = np.mgrid[y0 - k : y0 + k + 1, x0 - k : x0 + k + 1]
        ok = (gy >= 0) & (gy < H) & (gx >= 0) & (gx < B)
        f = h * np.exp(-((gx - X) ** 2 + (gy - Y) ** 2) / (2 * g * g)) / (1.6 * g)
        farbe = np.array([1 + 0.5 * t, 1, 1 - 0.6 * t])
        b[gy[ok], gx[ok]] += (f[ok][:, None] * farbe).astype(F)
    return b


def film(b, schulter=0.8):
    """Helle Stellen laufen weich aus statt hart abzuschneiden"""
    return np.where(b > schulter, schulter + (1 - schulter) * np.tanh((b - schulter) / (1 - schulter)), b)


def fertig(name, b, saat=1):
    """Speichern: mit feinem Korn, damit in dunklen Verläufen keine Streifen zu sehen sind"""
    b = gam(film(np.clip(b, 0, None))) * 255
    r = np.random.default_rng(saat)
    korn = (r.random((H, B, 1)) + r.random((H, B, 1)) - 1).astype(F)
    bild = Image.fromarray(np.clip(b + korn * 0.9 + 0.5, 0, 255).astype(np.uint8))
    ziel = os.path.join(AUS, name + ("-k" if S < 1 else "") + ".png")
    bild.save(ziel, compress_level=1)
    print(name, bild.size, "mittlere Farbe", np.asarray(bild).reshape(-1, 3).mean(0).round().astype(int))
    return bild
