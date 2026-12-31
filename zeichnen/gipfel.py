# Alpenglühen: verschneite Gipfel, oben noch Sonne, unten schon blaue Stunde
from gelaende import *
r = np.random.default_rng(5)
n, welt = 1536, 18.0
z_, x_ = np.mgrid[0:n, 0:n].astype(F) / (n - 1) * welt
m = welt / 2
# Grobform: ein hoher Kamm quer durchs Bild, rechts der höchste Gipfel, davor Vorberge
kamm = 9.4 + 1.1 * nd.gaussian_filter1d(rausch1(n, 3.2, r), 10)[None, :]
gipfel_ = 0.62 + 0.62 * np.exp(-((x_ - m - 2.7) / 1.5) ** 2) + 0.36 * np.exp(-((x_ - m + 3.4) / 1.3) ** 2) + 0.12 * np.exp(-((x_ - m + 0.4) / 0.8) ** 2)
grob = gipfel_ * np.exp(-np.abs((z_ - kamm) / 2.3) ** 1.25)
grob += 0.34 * np.exp(-((z_ - 5.0) / 0.9) ** 2) * glatt(np.abs(x_ - m), 0.7, 3.0)
w1, w2 = rausch(n, n, 9, 9, r), rausch(n, n, 9, 9, r)
fein = np.zeros((n, n), F)
k = 1.0
for i in range(8):
    z = 7 * 2**i
    if z > n / 2.5: break
    e = 1 - np.abs(np.tanh(1.2 * rausch(n, n, z, z, r)))
    fein += k * e * e
    k *= 0.48
fein = fein / fein.max()
h = (grob * (0.42 + 1.05 * fein) + 0.16 * fein * glatt(z_, 2, 6)).astype(F)
h = wasche(h, 1.1e6, 3, 3, hoehe=n / welt * 0.55, fasst=6.0, nimmt=0.35, laesst=0.25, weg=90)
h = nd.zoom(h, 2, order=3, grid_mode=True, mode="nearest").astype(F)
n = h.shape[0]
h += 0.0022 * fbm(n, n, 380, 380, r, 3, 0.6) * glatt(h, 0.1, 0.5)
h *= 1.9
nx, ny, nz = normalen(h, welt)
sonne = schatten(h, welt, 0.27, "rechts", 0.05)
treffer, z, x = blick(h, welt, 0.62, 1.30, 0.735, 1.7, 17.5, 2400)
hh, NX, NY, NZ, so = (nimm(f, x, z, welt) for f in (h, nx, ny, nz, sonne))
b = verlauf(v, [(0, "#0a0f28"), (0.2, "#161c44"), (0.38, "#373466"), (0.52, "#75527f"), (0.64, "#c27a8c"), (0.74, "#f0a896"), (1, "#f0a896")])
w = glatt(fbm(H, B, 20, 3.0, r, 6, 0.55), 0.4, 2.0) * np.exp(-((v - 0.27) / 0.12) ** 2)
b = mix(b, verlauf(v, [(0, "#33336a"), (0.3, "#a56a8a"), (0.5, "#f0a595"), (1, "#f0a595")]), w * 0.42)
L = np.array([0.90, 0.33, -0.28]); L /= np.linalg.norm(L)
licht = np.clip(NX * L[0] + NY * L[1] + NZ * L[2], 0, 1) * so
licht *= glatt(hh + 0.10 * nimm(rausch(n // 2, n // 2, 9, 9, r), x, z, welt), 0.55, 1.05)  # nur oben ist noch Sonne
flecken = nimm(fbm(n // 2, n // 2, 160, 160, r, 4, 0.6), x, z, welt)
ruhe = nimm(nd.gaussian_filter(ny, 5.0), x, z, welt)  # Schnee liegt in Mulden und auf Bändern, nicht auf jedem Stein
schnee = glatt(0.72 * ruhe + 0.28 * NY + 0.050 * flecken + 0.05 * (hh - 1.2), 0.46, 0.60)
fels = hexl("#3b3640") * (1 + 0.25 * flecken)[..., None]
grund = mix(fels, np.broadcast_to(hexl("#e9eeff"), (H, B, 3)), schnee)
f = grund * (licht[..., None] ** 1.1 * hexl("#ff8a62") * 2.1 + (0.30 + 0.70 * NY)[..., None] * hexl("#3a4c92") * 0.66 + np.clip(-NZ, 0, 1)[..., None] * hexl("#7a5c86") * 0.10)
fern = 1 - np.exp(-np.clip(z - 4.0, 0, None) / 20)
tal = np.exp(-np.clip(hh - 0.10, 0, None) / 0.20) * glatt(z, 1.5, 6.0)
nb = 0.5 + 0.5 * nimm(fbm(n // 2, n // 2, 6, 6, r, 5), x, z, welt)
f = mix(f, verlauf(v, [(0, "#7d6a98"), (0.60, "#94729a"), (0.78, "#5a5688"), (1, "#2a3260")]), np.clip(fern * 0.55 + tal * (0.60 + 0.30 * nb), 0, 0.96))
b = kanten(mix(b, f, treffer.astype(F)), z, treffer)
b *= (1 - 0.45 * glatt(v, 0.76, 1.05))[..., None]
fertig("gipfel", b * 0.88)
