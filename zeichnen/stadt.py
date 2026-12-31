# Stadt am Wasser bei Nacht
from stift import *
r = np.random.default_rng(77)
wasser = 0.80
b = verlauf(v, [(0, "#05060f"), (0.28, "#0d0b22"), (0.48, "#25113c"), (0.62, "#571d55"), (0.72, "#9c3566"), (0.80, "#d9657a"), (1, "#d9657a")])
glut = np.exp(-(np.hypot((a + 0.42) / 1.0, (v - 0.80) * 1.9) / 0.42) ** 1.7) + 0.85 * np.exp(-(np.hypot((a - 0.56) / 1.0, (v - 0.80) * 1.9) / 0.38) ** 1.7)
b += glut[..., None] * hexl("#ff7a86") * 0.22
w = glatt(fbm(H, B, 16, 3.2, r, 6, 0.55), 0.2, 2.2) * glatt(v, 0.1, 0.5)
b = mix(b, verlauf(v, [(0, "#150f2c"), (0.45, "#43204f"), (0.7, "#a84a6c"), (1, "#a84a6c")]), w * 0.45)
b += sterne(r, 420 * max(S, 0.5), 0.4, 0.2) * 0.45
LAMPEN = [hexl(f) for f in ("#ffc77a", "#ffdca8", "#ffb45e", "#fff0d6", "#9fd4ff", "#ff9ec9")]
wohin = np.array([0.30, 0.25, 0.22, 0.12, 0.07, 0.04])
licht = np.zeros((H, B, 3), F)


def haus(x0, x1, oben, f, hell, fenster, anteil, r, spitze):
    global b, licht
    x0, x1, oben = int(x0), int(x1), int(oben)
    boden = int(wasser * H)
    X0, X1 = max(0, x0), min(B, x1)
    if X1 - X0 < 3:
        return
    g = np.linspace(0, 1, boden - oben)[:, None, None]
    b[oben:boden, X0:X1] = f * (1 - g) + hell * g
    if X0 == x0:
        b[oben:boden, X0 : X0 + max(1, int(2 * S))] *= 1.35
    if spitze == 1:  # Aufbau auf dem Dach
        q = (X1 - X0) // 4
        b[oben - int(12 * S) : oben, X0 + q : X1 - q] = f
    if spitze == 2:  # Antenne mit rotem Licht
        m = (X0 + X1) // 2
        hh = int(r.uniform(40, 95) * S)
        b[oben - hh : oben, m : m + max(1, int(2.5 * S))] = f
        k = max(2, int(3 * S))
        licht[oben - hh - k : oben - hh, m - 1 : m + k] += hexl("#ff3b3b") * 1.6
    fw, fh, dw, dh = fenster
    warm = r.choice(len(LAMPEN), p=wohin)
    ganz = r.random() < 0.12
    for y in np.arange(oben + dh, boden - 2, fh + dh):
        reihe = r.random() < 0.05
        for x in np.arange(x0 + dw, x1 - fw - 1, fw + dw):
            if r.random() < (0.85 if ganz or reihe else anteil) and 0 <= x and x + fw < B:
                lampe = LAMPEN[warm if r.random() < 0.72 else r.choice(len(LAMPEN), p=wohin)]
                licht[int(y) : int(y + fh), int(x) : int(x + fw)] += lampe * np.exp(r.normal(-1.15, 0.65)) * (1 if y > oben + 3 * fh else 0.7)


def form(x):  # wo die hohen Häuser stehen: links und rechts, die Mitte bleibt flach
    return 0.40 + 0.75 * np.exp(-((x - 0.20) / 0.13) ** 2) + 0.68 * np.exp(-((x - 0.80) / 0.12) ** 2) + 0.14 * np.exp(-((x - 0.5) / 0.09) ** 2)


lagen = [
    # höchste Höhe, Breite, Farbe oben, Farbe unten, Fenster, wie viele leuchten
    (0.30, (46, 96), "#54264f", "#a8466c", (2.4, 3, 4.6, 5.5), 0.16, 0.30),
    (0.36, (56, 124), "#2f173c", "#6d2d5a", (3.2, 4.4, 5.8, 7), 0.22, 0.65),
    (0.33, (74, 170), "#150d22", "#33183a", (4.6, 6.4, 7.6, 9), 0.27, 1.0),
    (0.15, (110, 260), "#090710", "#160c1c", (6, 8, 10, 12), 0.22, 1.0),
]
for i, (hoch_, (b0, b1), f1, f2, fenster, anteil, kraft) in enumerate(lagen):
    vorher = licht.copy()
    licht[:] = 0
    x = -r.uniform(0, 60) * S
    while x < B:
        br = r.uniform(b0, b1) * S
        h = hoch_ * (form((x + br / 2) / B) if i < 3 else 0.55 + 0.25 * form((x + br / 2) / B)) * r.uniform(0.50, 1.12)
        haus(x, x + br, (wasser - h) * H, hexl(f1), hexl(f2), [max(1, k * S) for k in fenster], anteil * r.uniform(0.3, 1.5), r, r.choice([0, 0, 0, 1, 1, 2]) if br > 40 * S else 0)
        x += br * r.uniform(0.82, 1.12) + (r.uniform(0, 26) * S if i == 3 else 0)
    # Wo ein Haus davor steht, ist das Licht von dahinter weg
    b += licht * kraft
    b = b + weich(licht, 5) * 0.45 * kraft + weich(licht, 30) * 0.5 * kraft
    if i < 3:
        dunst = glatt(v, 0.60, 0.80) * (v < wasser) * (0.34 - 0.08 * i)
        b = mix(b, np.broadcast_to(hexl("#c0547a"), (H, B, 3)), dunst)
# Wasser
wz = int(wasser * H)
zeile = np.arange(H) - wz
tief = np.clip(zeile / (H - wz), 0, 1)[:, None]
n1, n2 = fbm(H, B, 150, 11, r, 4, 0.6), fbm(H, B, 42, 5, r, 4, 0.55)
quelle = wz - 1 - zeile[:, None] * 1.75 + (n1 * 5 + n2 * 26) * S * tief ** 0.8
sp = np.stack([nd.map_coordinates(b[..., i], [np.clip(quelle, 0, wz - 1), np.clip(xx + 10 * S * n1 * tief, 0, B - 1)], order=1) for i in range(3)], -1)
sp = nd.gaussian_filter1d(sp, 7 * S, axis=0) * 0.35 + nd.gaussian_filter1d(sp, 42 * S, axis=0) * 0.40
sp *= (0.80 - 0.45 * tief)[..., None] * (1 + 0.22 * n1)[..., None]
b = np.where((zeile >= 0)[:, None, None], sp + hexl("#07060f") * 0.6, b)
b *= (1 - 0.8 * np.exp(-((v - wasser) / 0.0022) ** 2))[..., None]
fertig("stadt", b * 0.95)
