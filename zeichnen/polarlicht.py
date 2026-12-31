# Polarlicht über einem See
from baum import *
from gelaende import karte, blick, nimm, normalen, kanten
r = np.random.default_rng(23)
wasser = 0.755
b = verlauf(v, [(0, "#02060f"), (0.35, "#04121f"), (0.6, "#0a2a38"), (0.76, "#1a4a52"), (1, "#1a4a52")])
stern = sterne(r, 1500 * max(S, 0.5), 0.66, 0.25) * 0.75


def vorhang(y, hub, zellen, staerke, laenge, falten, r):
    """Ein Lichtvorhang hängt an einer Kurve. Wo sie sich faltet, liegt das Licht doppelt."""
    n = 26000
    s = np.linspace(-0.15, 1.15, n)
    x = s + falten * rausch1(n, zellen * 2.3, r) + falten * 0.35 * rausch1(n, zellen * 6, r)
    yk = y + hub * rausch1(n, zellen, r) + hub * 0.22 * rausch1(n, zellen * 3.5, r)
    strahl = np.exp(0.42 * rausch1(n, 110, r) + 0.42 * rausch1(n, 380, r)) * (0.18 + 0.82 * glatt(rausch1(n, 6, r), -0.7, 0.8))
    X, Y = x * B, yk * H
    ok = (X > 0) & (X < B - 2) & (Y > 0) & (Y < H - 2)
    X, Y, w = X[ok], Y[ok], strahl[ok] * staerke * B / n
    f = np.zeros((H, B), F)
    ix, iy = X.astype(int), Y.astype(int)
    fx, fy = X - ix, Y - iy
    for oy, wy in ((0, 1 - fy), (1, fy)):
        for ox, wx in ((0, 1 - fx), (1, fx)):
            np.add.at(f, (iy + oy, ix + ox), (w * wx * wy).astype(F))
    f = nd.gaussian_filter(f, (15 * S, 2.0 * S))
    aus = np.zeros((H, B, 3), F)
    # nach oben läuft jede Farbe verschieden weit aus: unten grün, oben violett
    for farbe, l, k in (("#38ff9c", 0.36, 1.25), ("#1fe0b0", 0.70, 0.40), ("#9a4dff", 1.6, 0.50), ("#ff5fb0", 0.08, 0.30)):
        d = np.exp(-1 / (laenge * l * H))
        lauf, spur = np.zeros(B, F), np.empty((H, B), F)
        for z in range(H - 1, -1, -1):
            lauf = lauf * d + f[z]
            spur[z] = lauf
        aus += spur[..., None] * hexl(farbe) * k
    return aus


p = vorhang(0.40, 0.24, 2.7, 0.125, 0.16, 0.055, r) + vorhang(0.30, 0.20, 2.2, 0.050, 0.18, 0.06, r) + vorhang(0.52, 0.09, 3.4, 0.030, 0.08, 0.05, r)
# Die Strahlen laufen oben auseinander
zy, zx = -0.9 * H, 0.42 * B
k = 1 - 0.13 * (0.95 - v)
p = np.stack([nd.map_coordinates(p[..., i], [yy, zx + (xx - zx) * k], order=1, mode="nearest") for i in range(3)], -1)
p = p * 0.95 + weich(p, 18) * 0.45 + weich(p, 70) * 0.40 + weich(p, 230) * 0.40
b += p
b += (np.exp(-((v - 0.70) / 0.10) ** 2))[..., None] * hexl("#1f8a6c") * 0.20
# Berge mit Schnee, vom Polarlicht beschienen
n, welt = (3072 if S == 1 else 1536), 16.0
h = karte(n, 3.4, r, 9, 0.5, 0.85, 0.8)
z_, x_ = np.mgrid[0:n, 0:n].astype(F) / (n - 1) * welt
h = (h * (0.15 + np.exp(-((z_ - 10) / 2.6) ** 2)) * (0.75 + 0.5 * glatt(np.abs(x_ - 7.4), 0.6, 4.5)) * 1.12).astype(F)
nx, ny, nz = normalen(h, welt)
treffer, z, x = blick(h, welt, 0.10, 1.35, wasser - 0.012, 2.5, 15.5, 1500)
hh, NX, NY, NZ = (nimm(f, x, z, welt) for f in (h, nx, ny, nz))
schnee = glatt(NY + 0.16 * nimm(rausch(n, n, 260, 260, r), x, z, welt) + 0.10 * nimm(rausch(n, n, 700, 700, r), x, z, welt), 0.60, 0.80)
licht = np.clip(0.55 * NY + 0.55 * NX - 0.35 * NZ, 0, 1)
f = mix(np.broadcast_to(hexl("#0a1c22"), (H, B, 3)), hexl("#8fe8cf"), schnee) * (0.016 + 0.17 * licht ** 2.6)[..., None]
dunst = np.clip(1 - np.exp(-np.clip(z - 7, 0, None) / 12) + 0.85 * np.exp(-np.clip(hh, 0, None) / 0.10), 0, 0.92)
f = mix(f, np.broadcast_to(hexl("#0c3238"), (H, B, 3)), dunst)
b = kanten(mix(b, f, treffer.astype(F) * (v < wasser)), z, treffer & (v < wasser))
himmel = 1 - treffer
# See: der Himmel noch einmal, gestaucht und vom Wasser verwischt
wz = int(wasser * H)
zeile = np.arange(H) - wz
nn = fbm(H, B, 90, 9, r, 4, 0.6)
tief = np.clip(zeile / (H - wz), 0, 1)[:, None]
quelle = wz - zeile[:, None] * 1.25 + nn * (2 + 26 * tief) * S
sp = np.stack([nd.map_coordinates(b[..., i], [np.clip(quelle, 0, wz - 1), np.clip(xx + 14 * S * nn * tief, 0, B - 1)], order=1) for i in range(3)], -1)
sp = nd.gaussian_filter1d(sp, 9 * S, axis=0) * 0.62 * (1 - 0.35 * tief[..., None]) + hexl("#03141b") * 0.5
b = np.where((zeile >= 0)[:, None, None], sp, b)
b += stern * (himmel * (zeile < 0)[:, None])[..., None]
ufer = np.exp(-(np.abs(v - wasser) / 0.0016) ** 2)
b = b * (1 - 0.6 * ufer[..., None])
nebel = np.exp(-((v - wasser + 0.004) / 0.012) ** 2) * (0.5 + 0.5 * np.clip(fbm(H, B, 4, 7, r, 4), -1, 1))
b += nebel[..., None] * hexl("#5fbfa8") * 0.05
# Tannen links und rechts vorn
rand = np.clip(glatt(np.abs(u[0] - 0.47), 0.24, 0.47), 0, 1)
linie = (1.03 - 0.115 * rand ** 1.3 + 0.006 * rausch1(B, 20, r)) * H
w = wald(linie, r, 175 * S, 30 * S, 0.55, 0.30, rand ** 1.5)
b = mix(b, np.broadcast_to(hexl("#010507"), (H, B, 3)), w)
fertig("polarlicht", b)
