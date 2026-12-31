# Ein Coupé im dunklen Studio. Eigene Form, kein echtes Modell: Man sieht nur, was das Licht streift.
from stift import *
from PIL import ImageDraw
from scipy.interpolate import splprep, splev
r = np.random.default_rng(2)
M = 0.250 * H  # Bildpunkte pro Meter
X0, Y0 = B / 2 - 2.25 * M, 0.905 * H  # Bugspitze und Boden
px = lambda x: X0 + np.asarray(x) * M
py = lambda y: Y0 - np.asarray(y) * M


def bogen(punkte, n=1400, s=0.0):
    p = np.array(punkte, float)
    t, _ = splprep([p[:, 0], p[:, 1]], s=s, k=min(3, len(p) - 1))
    return np.array(splev(np.linspace(0, 1, n), t))


dach = bogen([(0.02, 0.47), (0.05, 0.56), (0.20, 0.655), (0.62, 0.775), (1.10, 0.868), (1.46, 0.935), (1.78, 1.085), (2.10, 1.205), (2.48, 1.262), (2.86, 1.246), (3.28, 1.155), (3.72, 1.030), (4.08, 0.945), (4.33, 0.925), (4.44, 0.938)], s=0.0006)
heck = bogen([(4.44, 0.938), (4.462, 0.87), (4.430, 0.72), (4.448, 0.56), (4.425, 0.42), (4.33, 0.27), (4.16, 0.205)], 300)
bug = bogen([(0.36, 0.150), (0.20, 0.155), (0.09, 0.185), (0.055, 0.25), (0.030, 0.34), (0.008, 0.415), (0.02, 0.47)], 300)
RAD = [(0.90, 0.335), (3.52, 0.345)]
rand = np.concatenate([dach.T, heck.T, [(3.95, 0.175), (3.10, 0.150), (1.30, 0.150)], bug.T])
K = 3
im = Image.new("L", (B * K, H * K), 0)
st = ImageDraw.Draw(im)
st.polygon([(px(x) * K, py(y) * K) for x, y in rand], fill=255)
for x, R in RAD:
    st.ellipse([(px(x) - R * M) * K, (py(R) - R * M) * K, (px(x) + R * M) * K, (py(R) + R * M) * K], fill=255)
auto = np.asarray(im.resize((B, H), Image.BOX), F) / 255


def strich(xy, staerke, dick):
    """Leuchtende Linie, „staerke“ je Punkt entlang der Kurve"""
    X, Y = px(xy[0]), py(xy[1])
    n = 9000
    t = np.linspace(0, len(X) - 1, n)
    X, Y, s = np.interp(t, np.arange(len(X)), X), np.interp(t, np.arange(len(Y)), Y), np.interp(t, np.arange(len(staerke)), staerke)
    lg = np.hypot(np.gradient(X), np.gradient(Y)) * s
    f = np.zeros((H, B), F)
    ok = (X > 0) & (X < B - 2) & (Y > 0) & (Y < H - 2)
    X, Y, lg = X[ok], Y[ok], lg[ok]
    ix, iy = X.astype(int), Y.astype(int)
    fx, fy = X - ix, Y - iy
    for oy, wy in ((0, 1 - fy), (1, fy)):
        for ox, wx in ((0, 1 - fx), (1, fx)):
            np.add.at(f, (iy + oy, ix + ox), (lg * wx * wy).astype(F))
    d = dick * max(S, 0.6)
    return nd.gaussian_filter(f, d) * d * 2.5


# Raum: hinter dem Wagen glimmt eine Lichtwand
boden = Y0 / H
wand = np.exp(-(np.abs(a - 0.10) / 0.86) ** 2.4) * np.exp(-(np.clip(boden - v, 0, 1) / 0.27) ** 1.6)
b = verlauf(v, [(0, "#020305"), (0.4, "#05070b"), (0.75, "#0a0e15"), (1, "#05070a")]) + (wand * (v < boden))[..., None] * hexl("#4a6688") * 0.62
b += (np.exp(-(np.abs(a - 0.62) / 0.42) ** 2) * np.exp(-(np.clip(boden - v, 0, 1) / 0.20) ** 1.5) * (v < boden))[..., None] * hexl("#a03038") * 0.30
nebel = fbm(H, B, 3, 6, r, 5, 0.5)
b *= (1 + 0.10 * nebel)[..., None]
# Boden: glatt und dunkel
g = glatt(v, boden - 0.004, boden + 0.002)
b = mix(b, verlauf(v, [(boden, "#0d131c"), (min(boden + 0.06, 1), "#070a10"), (1.01, "#020305")]), g)
# Wagen
hoehe_ = (Y0 - yy) / M
lang = (xx - X0) / M
f = hexl("#030406") + (np.exp(-((hoehe_ - 0.80) / 0.10) ** 2) * np.exp(-((lang - 2.9) / 1.2) ** 2))[..., None] * hexl("#22303f") * 0.30
f = f + (np.exp(-((hoehe_ - 0.44) / 0.09) ** 2) * np.exp(-((lang - 2.2) / 0.8) ** 2))[..., None] * hexl("#1a2430") * 0.22
f = np.broadcast_to(f, (H, B, 3))
b = mix(b, f, auto)
# Scheiben
glas = np.concatenate([bogen([(1.60, 0.945), (1.88, 1.075), (2.16, 1.170), (2.50, 1.212), (2.84, 1.196), (3.22, 1.108), (3.56, 1.010)], 400).T, bogen([(3.56, 1.010), (3.30, 0.962), (2.60, 0.936), (2.0, 0.932), (1.60, 0.945)], 300).T])
im = Image.new("L", (B * K, H * K), 0)
ImageDraw.Draw(im).polygon([(px(x) * K, py(y) * K) for x, y in glas], fill=255)
gl = np.asarray(im.resize((B, H), Image.BOX), F) / 255
spiegel = glatt(hoehe_ - 0.93 - 0.05 * (lang - 2.4), 0.0, 0.30) ** 1.4
b = mix(b, hexl("#05080c") + spiegel[..., None] * hexl("#55708c") * 0.42, gl * 0.95)
saeule = np.clip(1.5 - np.abs(xx - px(2.62 - 0.10 * (hoehe_ - 1.0))) / (9 * S), 0, 1) * gl
b = mix(b, np.broadcast_to(hexl("#030406"), (H, B, 3)), saeule)
# Räder
for x, R in RAD:
    d = np.hypot(xx - px(x), yy - py(R)) / (R * M)
    w = np.arctan2(yy - py(R), xx - px(x))
    kasten = glatt(1.10 - d, 0, 0.02) * auto
    b = mix(b, np.broadcast_to(hexl("#010102"), (H, B, 3)), kasten * 0.92)
    felge = np.exp(-((d - 0.755) / 0.012) ** 2)
    sp = np.abs(((w + 0.35) / (2 * np.pi) * 10) % 1 - 0.5) * 2
    arm = glatt(sp, 0.62, 0.80) * glatt(d, 0.13, 0.2) * (1 - glatt(d, 0.71, 0.75)) * (0.30 + 0.70 * d)
    oben_ = 0.25 + 0.75 * np.clip(-np.sin(w) * 0.6 - np.cos(w) * 0.35 * (1 if x < 2 else -1) + 0.4, 0, 1)
    b += ((felge * 0.55 + arm * 0.17 + np.exp(-((d - 0.985) / 0.02) ** 2) * 0.10) * oben_)[..., None] * hexl("#a9c0d8") * 0.8
    b += (np.exp(-((d - 0.52) / 0.012) ** 2) * 0.05 * oben_)[..., None] * hexl("#a9c0d8")
# Lichtkanten
maul = bogen([(0.10, 0.215), (0.24, 0.265), (0.42, 0.285), (0.50, 0.27)], 200)
lippe = bogen([(0.10, 0.190), (0.26, 0.172), (0.42, 0.166)], 200)
diff = bogen([(4.02, 0.225), (4.18, 0.245), (4.36, 0.330)], 200)
n = dach.shape[1]
xs = dach[0]
s1 = (0.18 + 0.95 * np.exp(-((xs - 2.55) / 0.85) ** 2) + 0.50 * np.exp(-((xs - 0.75) / 0.38) ** 2) + 0.42 * np.exp(-((xs - 4.25) / 0.25) ** 2)) * glatt(xs, 0.03, 0.35)
L = strich(dach, s1, 1.5)[..., None] * hexl("#dfeeff") * 1.05
kante = bogen([(0.46, 0.640), (1.0, 0.690), (1.8, 0.690), (2.7, 0.705), (3.4, 0.765), (4.0, 0.800), (4.40, 0.795)], 900)
s2 = 0.10 + 0.55 * np.exp(-((kante[0] - 3.45) / 0.55) ** 2) + 0.28 * np.exp(-((kante[0] - 1.05) / 0.35) ** 2)
L += strich(kante, s2 * glatt(kante[0], 0.46, 0.8) * (1 - glatt(kante[0], 4.1, 4.4)), 1.3)[..., None] * hexl("#c3dcf7") * 0.62
schweller = bogen([(1.32, 0.265), (2.0, 0.235), (2.7, 0.245), (3.10, 0.300)], 500)
L += strich(schweller, 0.32 * np.sin(np.linspace(0, np.pi, 500)) ** 1.2, 1.4)[..., None] * hexl("#9fc0e4") * 0.6
for x, R in RAD:
    t = np.linspace(np.pi * 0.10, np.pi * 0.93, 500)
    k = np.array([x + 1.115 * R * np.cos(t), R + 1.115 * R * np.sin(t)])
    L += strich(k, (0.42 if x < 2 else 0.60) * np.sin(np.linspace(0, np.pi, 500)) ** 1.6, 1.3)[..., None] * hexl("#c3dcf7") * 0.62
fuge = bogen([(1.53, 0.925), (1.50, 0.70), (1.515, 0.42), (1.56, 0.28)], 300)
L += strich(fuge, np.full(300, 0.07), 1.0)[..., None] * hexl("#9fc0e4")
fuge2 = bogen([(2.86, 0.940), (2.885, 0.72), (2.85, 0.48), (2.76, 0.32), (2.62, 0.275)], 300)
L += strich(fuge2, np.full(300, 0.07), 1.0)[..., None] * hexl("#9fc0e4")
for k, st_ in ((maul, 0.30), (lippe, 0.42), (diff, 0.22)):
    L += strich(k, st_ * np.sin(np.linspace(0.05, np.pi, 200)) ** 1.2, 1.2)[..., None] * hexl("#9fc0e4") * 0.6
# Scheinwerfer und Rücklicht
schein = bogen([(0.085, 0.565), (0.22, 0.598), (0.40, 0.628)], 300)
A = strich(schein, 0.12 + 1.05 * np.linspace(1, 0.0, 300) ** 1.3, 1.9)[..., None] * hexl("#eef6ff") * 1.5
haken = bogen([(0.085, 0.565), (0.10, 0.525), (0.15, 0.500)], 100)
A += strich(haken, np.linspace(0.9, 0.05, 100), 1.6)[..., None] * hexl("#eef6ff") * 1.2
rueck = bogen([(4.455, 0.845), (4.36, 0.852), (4.16, 0.846), (3.98, 0.832)], 300)
C = strich(rueck, np.linspace(1.25, 0.0, 300) ** 1.4, 2.6)[..., None] * hexl("#ff2b34") * 1.9
L += A + C
glueh = weich(L, 5) * 0.55 + weich(L, 26) * 0.42 + weich(A * 1.3 + C * 1.6, 90) * 1.0
kegel = np.exp(-np.abs(hoehe_ - 0.56 + 0.10 * (lang - 0.05)) / (0.05 + 0.10 * np.clip(0.05 - lang, 0, 3))) * np.exp(-np.clip(0.05 - lang, 0, 9) / 0.75) * glatt(0.05 - lang, -0.02, 0.30) * (1 - auto)
b = b + L + glueh + kegel[..., None] * hexl("#cfe2f8") * 0.10
# Spiegelung im Boden
wz = int(Y0) + 1
m = np.arange(H - wz)
sp = b[np.clip(wz - 1 - m, 0, H - 1)]
sp = nd.gaussian_filter(sp, (3.5 * S, 1.6 * S, 0)) * (np.exp(-m / (0.085 * H)) * 0.42)[:, None, None]
b[wz:] = b[wz:] * 0.75 + sp
schatt = np.exp(-(np.clip(np.abs(yy - Y0) - 1.5 * S, 0, None) / (5 * S)) ** 2) * glatt(lang, 0.1, 0.5) * (1 - glatt(lang, 4.1, 4.45))
b *= (1 - 0.75 * schatt)[..., None]
b *= (1 - 0.5 * glatt(np.hypot(a / 0.95, (v - 0.6) / 0.75), 0.7, 1.3))[..., None]
fertig("coupe", b)
