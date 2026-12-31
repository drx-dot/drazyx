# Regen auf der Scheibe, dahinter die Lichter der Stadt
from stift import *
r = np.random.default_rng(14)
b = verlauf(v, [(0, "#070a14"), (0.35, "#0e1426"), (0.6, "#1a1c33"), (0.8, "#1c1626"), (1, "#0a0810")])
b += np.exp(-((v - 0.74) / 0.15) ** 2)[..., None] * hexl("#7a3f58") * 0.14
FARBEN = [("#ffb04a", 0.30), ("#ff7a3a", 0.16), ("#ff3b44", 0.18), ("#ffe0ae", 0.12), ("#4aa8ff", 0.12), ("#34d3c0", 0.06), ("#d65cff", 0.06)]
schaerfer = b.copy()
n = 135
for i in range(n):
    x = r.uniform(-0.03, 1.03) * B
    y = np.clip(r.normal(0.735, 0.105), 0.16, 1.02) * H
    if abs(y / H - 0.43) < 0.10 and abs(x / B - 0.5) < 0.32 and r.random() < 0.8:
        continue
    R = r.uniform(16, 74) * S * (0.6 + 0.6 * abs(y / H - 0.4) + 0.25)
    f = hexl(FARBEN[r.choice(len(FARBEN), p=[p for _, p in FARBEN])][0])
    k = np.exp(r.normal(-1.95, 0.60)) * (1 - 0.62 * np.exp(-(((x / B - 0.5) / 0.30) ** 2 + ((y / H - 0.55) / 0.12) ** 2)))
    x0, x1, y0, y1 = max(0, int(x - R - 5)), min(B, int(x + R + 6)), max(0, int(y - R - 5)), min(H, int(y + R + 6))
    if x1 <= x0 or y1 <= y0:
        continue
    d = np.hypot(xx[y0:y1, x0:x1] - x, yy[y0:y1, x0:x1] - y) / R
    m = np.clip((1 - d) * R / (3.2 * S) + 0.5, 0, 1) * (0.70 + 0.42 * glatt(d, 0.62, 0.97))
    b[y0:y1, x0:x1] += m[..., None] * f * k
    q = np.exp(-(d / 0.40) ** 2)
    schaerfer[y0:y1, x0:x1] += q[..., None] * f * k * 3.4
b = weich(b, 2.4)
b += weich(b, 60) * 0.35
grund = b.copy()
klein = weich(schaerfer, 3)
glanz = np.zeros((H, B), F)


def tropfen(x, y, R, lang=1.0):
    """Ein Tropfen ist eine kleine Linse: Er zeigt die ganze Straße auf dem Kopf."""
    ry = R * lang
    k = int(max(R, ry) + 3)
    x0, x1, y0, y1 = max(0, int(x - k)), min(B, int(x + k)), max(0, int(y - k)), min(H, int(y + k))
    if x1 - x0 < 2 or y1 - y0 < 2:
        return
    dx, dy = (xx[y0:y1, x0:x1] - x) / R, (yy[y0:y1, x0:x1] - y) / ry
    dy = np.where(dy < 0, dy * (1.0 + 0.18 * (lang - 1)), dy)
    d = np.hypot(dx, dy)
    m = np.clip((1 - d) * R + 0.5, 0, 1)
    if m.max() <= 0:
        return
    biege = 1 + 0.9 * d ** 3
    sx_ = np.clip(x - dx * biege * 250 * S, 0, B - 1)
    sy_ = np.clip(0.60 * H + (y - 0.60 * H) * 0.25 - dy * biege * 300 * S, 0, H - 1)
    t = klein[sy_.astype(int), sx_.astype(int)]
    rand = 1 - 0.62 * glatt(d, 0.55, 1.0) * (0.55 + 0.45 * np.clip(-dy, -1, 1))
    f = t * rand[..., None] * 1.05 + (np.clip(dy, 0, 1) * glatt(d, 0.45, 0.8) * (1 - glatt(d, 0.86, 1.0)))[..., None] * hexl("#b9c4dd") * 0.16
    b[y0:y1, x0:x1] = mix(b[y0:y1, x0:x1], f, m)
    gx_, gy_ = x - R * 0.32, y - ry * 0.40
    glanz[y0:y1, x0:x1] += np.exp(-(((xx[y0:y1, x0:x1] - gx_) / (R * 0.17)) ** 2 + ((yy[y0:y1, x0:x1] - gy_) / (R * 0.13)) ** 2)) * 0.40 * min(1, R / (7 * S))


orte = []
for i in range(2600):
    orte.append((r.uniform(0, B), r.uniform(0, H), np.exp(r.normal(np.log(2.6), 0.42)) * S, 1.0))
for i in range(300):
    orte.append((r.uniform(0, B), r.uniform(0, H), np.exp(r.normal(np.log(8.5), 0.36)) * S, r.uniform(1.0, 1.3)))
laeufer = []
for i in range(13):
    x, y, R = r.uniform(0.02, 0.98) * B, r.uniform(0.18, 1.0) * H, r.uniform(11, 17) * S
    laenge = r.uniform(0.12, 0.42) * H
    weg = np.arange(0, laenge, 1.5 * S)
    zick = 9 * S * rausch1(len(weg), max(2, laenge / (70 * S)), r)
    laeufer.append((x + zick[0], y, R, 1.45))
    # Spur: hier hat er die kleinen Tropfen mitgenommen
    for w_, zx in zip(weg[::1], zick[::1]):
        yy_ = y - w_
        if yy_ < 0:
            break
        orte = [o for o in orte if not (abs(o[0] - (x + zx)) < R * 0.95 and abs(o[1] - yy_) < 2 * S)] if int(w_ / (1.5 * S)) % 3 == 0 else orte
    for j in range(int(laenge / (26 * S))):
        w_ = r.uniform(0.06, 1) * laenge
        orte.append((x + np.interp(w_, weg, zick) + r.normal(0, 1.5) * S, y - w_, r.uniform(1.6, 4.4) * S, r.uniform(1, 1.7)))
mitte = lambda x, y: np.exp(-(((x / B - 0.5) / 0.27) ** 2 + ((y / H - 0.45) / 0.13) ** 2))
for x, y, R, l in sorted(orte, key=lambda o: o[2]) + laeufer:
    if r.random() < 0.72 * mitte(x, y) and R > 5 * S:
        continue
    tropfen(x, y, R, l)
b += glanz[..., None] * hexl("#dfe8ff") * 0.75
b *= (1 - 0.34 * np.exp(-((a / 0.62) ** 2 + ((v - 0.46) / 0.16) ** 2)))[..., None]
fertig("regen", b * 0.95)
