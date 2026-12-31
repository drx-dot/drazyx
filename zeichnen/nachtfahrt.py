# Landstraße bei Nacht, lange belichtet
from stift import *
r = np.random.default_rng(19)
hor, f_ = 0.575, 1.25
b = verlauf(v, [(0, "#03050c"), (0.25, "#071022"), (0.42, "#10223c"), (0.52, "#27415a"), (0.58, "#4a5f6c"), (1, "#4a5f6c")])
b += np.exp(-(np.hypot((a - 0.10) / 1.6, (v - 0.585) * 2.2) / 0.27) ** 1.6)[..., None] * hexl("#ff8a5c") * 0.20
b += sterne(r, 1100 * max(S, 0.5), 0.5, 0.2) * 0.5
w = glatt(fbm(H, B, 22, 3.0, r, 6, 0.55), 0.3, 2.1) * np.exp(-((v - 0.43) / 0.10) ** 2)
b = mix(b, np.broadcast_to(hexl("#4a5568"), (H, B, 3)), w * 0.35)
# Hügel
for i, (oben, tal, z, f1, f2) in enumerate(((0.515, 0.585, 2.6, "#14253a", "#263e52"), (0.545, 0.605, 2.1, "#0a1524", "#13263a"), (0.580, 0.625, 2.9, "#050a13", "#0a1522"))):
    g = grat(B, z, r, 8, 0.45, 0.35)
    linie = (tal - (tal - oben) * g) * H
    t = np.clip((yy - linie[None, :]) / H, 0, None)
    b = mix(b, mix(np.broadcast_to(hexl(f1), (H, B, 3)), hexl(f2), glatt(t, 0, 0.07)), unter(linie, 1.2))
    letzte = linie
# Boden
boden = v > hor + 0.022
gr = fbm(H, B, 70, 34, r, 5, 0.6)
f = verlauf(v, [(0.56, "#0a1420"), (0.70, "#060b13"), (1, "#020409")]) * (1 + 0.25 * gr)[..., None]
b = mix(b, f, glatt(v, hor + 0.012, hor + 0.045))


# Verlauf der Straße: Meter nach vorn -> Meter zur Seite und Höhe
def mitte(z):
    return -0.3 + 15.0 * np.sin(z / 58 - 0.55) * glatt(z, 4, 120) ** 1.3 + 7.8 * glatt(z, 4, 120) ** 1.3 * 0.55


def hang(z):
    return 7.4 * glatt(z, 62, 235) ** 1.25 - 0.5 * np.exp(-((z - 62) / 26) ** 2)


auge = 2.05


def bild(z, x, h):
    return B / 2 + f_ * H * (mitte(z) + x) / z, (hor + f_ * (auge - hang(z) - h) / z) * H


# Fahrbahn
zz = np.geomspace(1.9, 235, 2600)
fahr = np.zeros((H, B), F)
from PIL import ImageDraw
K = 2
im = Image.new("L", (B * K, H * K), 0)
st = ImageDraw.Draw(im)
l, l2 = bild(zz, -4.2, 0), bild(zz, 4.4, 0)
st.polygon([(x * K, y * K) for x, y in zip(*l)] + [(x * K, y * K) for x, y in list(zip(*l2))[::-1]], fill=255)
fahr = np.asarray(im.resize((B, H), Image.BOX), F) / 255
b = mix(b, verlauf(v, [(0.56, "#1a2633"), (0.72, "#0f1620"), (1, "#070a10")]) * (1 + 0.10 * gr)[..., None], fahr * 0.95)


def spur(x, h, farbe, kraft, dick, von=1.9, bis=235, zittern=0.0):
    """Eine Leuchtspur. Nah dran ist sie dick, weit weg ein Faden."""
    n = 16000
    z = np.geomspace(von, bis, n)
    X, Y = bild(z, x + zittern * rausch1(n, 9, r), h)
    lg = np.hypot(np.gradient(X), np.gradient(Y))
    aus = np.zeros((H, B), F)
    stufen = np.geomspace(1.9, 235, 9)
    for z0, z1 in zip(stufen[:-1], stufen[1:]):
        ok = (z >= z0) & (z < z1) & (X > 1) & (X < B - 3) & (Y > 1) & (Y < H - 3)
        if not ok.any():
            continue
        t = np.zeros((H, B), F)
        xi, yi = X[ok], Y[ok]
        ix, iy = xi.astype(int), yi.astype(int)
        fx, fy = xi - ix, yi - iy
        for oy, wy in ((0, 1 - fy), (1, fy)):
            for ox, wx in ((0, 1 - fx), (1, fx)):
                np.add.at(t, (iy + oy, ix + ox), (lg[ok] * wx * wy).astype(F))
        s = np.clip(dick * f_ * H / np.sqrt(z0 * z1) * 0.5, 0.75 * max(S, 0.7), 12 * S)
        t = nd.gaussian_filter(t, s) * s * 2.5
        aus += np.minimum(t, 1.6) * np.clip((z0 * z1) ** 0.25 / 4.5, 0.35, 1.25)
    return aus[..., None] * hexl(farbe) * kraft


ROT, WEISS = np.zeros((H, B, 3), F), np.zeros((H, B, 3), F)
for auto in range(6):
    v0 = 2.05 + r.normal(0, 0.28)
    hh = r.uniform(0.62, 0.98)
    for s in (-0.66, 0.66):
        ROT += spur(v0 + s, hh, r.choice(["#ff1c24", "#ff2a1c", "#ff3a2c"]), r.uniform(0.5, 1.0), 0.055, zittern=0.10)
    if auto % 3 == 0:
        ROT += spur(v0, hh + 0.42, "#ff2020", 0.35, 0.03, zittern=0.10)
for auto in range(5):
    v0 = -2.0 + r.normal(0, 0.28)
    hh = r.uniform(0.55, 0.85)
    for s in (-0.68, 0.68):
        WEISS += spur(v0 + s, hh, r.choice(["#fff1d8", "#e6f1ff", "#ffe2b0"]), r.uniform(0.35, 0.8), 0.05, zittern=0.10)
WEISS += spur(-3.95, 0.02, "#dfe8f0", 0.10, 0.10) + spur(4.15, 0.02, "#dfe8f0", 0.10, 0.10)
L = ROT + WEISS
# Der Asphalt glänzt mit
unten = np.zeros_like(L)
for d, k in ((26, 0.30), (70, 0.22), (150, 0.12)):
    unten[int(d * S) :] += weich(L, d * 0.55)[: H - int(d * S)] * k
b += unten * (fahr * 0.75 + 0.10)[..., None]
b += L + weich(L, 7) * 0.55 + weich(L, 28) * 0.40 + weich(L, 110) * 0.35
# Leitpfosten mit Katzenaugen
for z in np.arange(9, 170, 12.5):
    for x, ff in ((-5.4, "#ffffff"), (5.6, "#ffb05a")):
        X, Y = bild(np.array([z]), x, 0.0)
        X2, Y2 = bild(np.array([z]), x, 1.0)
        X, Y, Y2 = float(X[0]), float(Y[0]), float(Y2[0])
        br = max(1.0 * S, 0.12 * f_ * H / z)
        m = np.clip((br / 2 - np.abs(xx - X)) + 0.5, 0, 1) * np.clip(yy - Y2 + 0.5, 0, 1) * np.clip(Y - yy + 0.5, 0, 1)
        b = mix(b, np.broadcast_to(hexl("#5a6570") * 0.35, (H, B, 3)), m * 0.8)
        q = np.hypot(xx - X, yy - (Y2 + (Y - Y2) * 0.18)) / max(1.1 * S, br * 0.45)
        b += (np.exp(-q * q) * 0.9 + np.exp(-q / 2.2) * 0.12)[..., None] * hexl(ff) * 0.8
b *= (1 - 0.35 * glatt(np.hypot(a / 0.95, (v - 0.55) / 0.6), 0.6, 1.3))[..., None]
fertig("nachtfahrt", b)
