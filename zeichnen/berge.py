from stift import *
r = np.random.default_rng(41)
horizont = 0.60
# Himmel
b = verlauf(v, [(0, "#0b0d26"), (0.18, "#18133a"), (0.36, "#3c1f50"), (0.50, "#80365c"), (0.58, "#c8585a"), (0.64, "#f39a62"), (0.70, "#ffc987"), (1, "#ffd49a")])
sonne = (0.36, 0.640)
d = np.hypot(a - sonne[0], (v - sonne[1]) * 1.55)
b += np.exp(-(d / 0.34) ** 1.4)[..., None] * hexl("#ff7a3c") * 0.30 + np.exp(-(d / 0.10) ** 1.6)[..., None] * hexl("#ffd9a0") * 0.55
# Schleierwolken: ganz flach gezogen, unten vom Licht getroffen
w = fbm(H, B, 34, 3.2, r, 6, 0.55)
w2 = fbm(H, B, 60, 7, r, 5, 0.55)
band = np.exp(-((v - 0.45) / 0.12) ** 2) + 0.55 * np.exp(-((v - 0.20) / 0.07) ** 2)
m = glatt(w + 0.35 * w2, 0.15, 1.7) * band
farbe = verlauf(v, [(0, "#2a2150"), (0.22, "#4f2c60"), (0.42, "#b04f68"), (0.56, "#ff9d6e"), (0.66, "#ffd9a0"), (1, "#ffd9a0")])
b = mix(b, farbe, m * 0.62)
# Bergketten von hinten nach vorn
ketten = [
    # Höhe der Gipfel, Tal, Zellen, spitz, Farbe oben, Farbe im Dunst, Dunsthöhe
    (0.560, 0.645, 3.1, 0.55, "#b4626c", "#e88f6c", 0.10),
    (0.585, 0.695, 3.6, 0.60, "#8a4a66", "#cf7667", 0.13),
    (0.620, 0.750, 3.0, 0.66, "#623759", "#a85a62", 0.15),
    (0.668, 0.820, 3.4, 0.70, "#422748", "#7c435a", 0.17),
    (0.740, 0.890, 2.8, 0.66, "#291a33", "#51304a", 0.17),
    (0.830, 0.965, 3.3, 0.60, "#170f20", "#2f1d34", 0.18),
]
for i, (oben, tal, zellen, spitz, f1, f2, dunst) in enumerate(ketten):
    g = grat(B, zellen, r, 9, 0.47, spitz)
    if i == 2:
        g = 0.55 * g + 0.45 * np.exp(-((u[0] - 0.17) / 0.12) ** 2)
    if i == 3:
        g = 0.6 * g + 0.4 * np.exp(-((u[0] - 0.86) / 0.13) ** 2)
    linie = (tal - (tal - oben) * g) * H
    tiefe = (yy - linie[None, :]) / H
    ruhig = (yy - nd.gaussian_filter1d(linie, 70 * S)[None, :]) / H  # der Dunst folgt nicht jedem Zacken
    n = fbm(H, B, 9, 11, r, 5, 0.55)
    f = mix(np.broadcast_to(hexl(f1), (H, B, 3)), hexl(f2), glatt(ruhig + 0.016 * n, 0.005, dunst) * 0.92)
    # Zur Sonne hin liegt ein warmer Saum auf dem Kamm
    saum = np.exp(-np.clip(tiefe, 0, None) / 0.0045) * np.exp(-((a[0] - sonne[0]) / 0.42) ** 2)[None, :]
    f = f + saum[..., None] * hexl("#ff9a5e") * (0.22 - 0.03 * i)
    f = f * (1 + 0.10 * n * np.exp(-tiefe / 0.09))[..., None]
    b = mix(b, f, unter(linie, 1.2))
b *= (1 - 0.16 * np.clip(np.hypot(a / 0.95, v - 0.5) - 0.55, 0, 1))[..., None]
fertig("berge", b)
