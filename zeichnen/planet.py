# Sonnenaufgang über einem Planeten
from stift import *
r = np.random.default_rng(7)
b = sterne(r, 2100 * max(S, 0.5), 1.0, 0.3) * 0.75
nebel = np.clip(fbm(H, B, 2.2, 3.4, r, 6, 0.55) * 0.5 + 0.3, 0, 1) ** 2
b += nebel[..., None] * hexl("#16244d") * 0.35
# Kugel: Mittelpunkt weit unter dem Bild
R, my = 2.35, 0.70 + 2.35
mx = 0.0
dreh = 0.10
ax = a - mx
d = np.hypot(ax, v - my)
hoch_ = d - R  # Abstand vom Rand, positiv = draußen
w = np.arctan2(ax, my - v)  # Winkel am Rand entlang
w0 = 0.155  # hier geht die Sonne auf
licht = np.exp(-np.abs(w - w0) / 0.24) * 0.75 + 0.25 * np.exp(-((w - w0) / 0.55) ** 2)
# Lufthülle außen: unten weiß-blau, nach oben tiefblau
aussen = np.clip(hoch_, 0, None)
luft = np.exp(-aussen / 0.0042)[..., None] * hexl("#cfe6ff") * 1.05 + np.exp(-aussen / 0.013)[..., None] * hexl("#4aa0ff") * 0.75 + np.exp(-aussen / 0.045)[..., None] * hexl("#1c57d8") * 0.30 + np.exp(-aussen / 0.15)[..., None] * hexl("#12337f") * 0.13
b += luft * (licht * 1.15 + 0.035)[..., None] * (hoch_ > 0)[..., None]
# Kugel innen
innen = np.clip(-hoch_, 0, None)
kante = np.clip(-hoch_ * H + 0.5, 0, 1)
wz = np.sqrt(np.clip(R * R - ax**2 - (v - my) ** 2, 0, None))
# Wolken auf der Kugel, perspektivisch zum Rand hin gestaucht
lon, lat = np.arctan2(ax, wz + 1e-3), np.arcsin(np.clip((my - v) / R, -1, 1))
q = 900
tafel = fbm(q, q * 2, 26, 40, r, 7, 0.58)
warp = fbm(q, q * 2, 5, 9, r, 4, 0.5)
gy = (lat - 1.0) / 0.58 * q
gx = (lon + 1.3) / 2.6 * q * 2
wa = nd.map_coordinates(warp, [gy, gx], order=1, mode="nearest")
wolke = nd.map_coordinates(tafel, [gy + 26 * wa, gx + 60 * wa], order=1, mode="nearest")
wolke = glatt(wolke, 0.1, 2.1)
tag = np.exp(-innen / 0.055) * licht
f = tag[..., None] * (hexl("#12407f") * 0.55 + wolke[..., None] * hexl("#bcd8ff") * 1.05)
f += np.exp(-innen / 0.010)[..., None] * hexl("#7fc0ff") * (licht * 0.85)[..., None]
f += (np.exp(-innen / 0.20) * licht)[..., None] * (hexl("#0b2a5c") * 0.35 + wolke[..., None] * hexl("#2d5c9c") * 0.35)
f += hexl("#02040a")
b = mix(b * 1.0, f, kante)
# Sonne genau auf der Kante
sx, sy = mx + np.sin(w0) * (R + 0.001), my - np.cos(w0) * (R + 0.001)
q = np.hypot(a - sx, v - sy)
b += np.exp(-(q / 0.0085) ** 2)[..., None] * 3.2 + np.exp(-q / 0.020)[..., None] * hexl("#fff0dc") * 0.9 + np.exp(-q / 0.075)[..., None] * hexl("#8cc4ff") * 0.24 + np.exp(-q / 0.30)[..., None] * hexl("#3a78e0") * 0.05
b = mix(b, nd.gaussian_filter(b, (0.9 * S, 0.9 * S, 0)), np.exp(-(hoch_ * H / 2.2) ** 2))
fertig("planet", b)
