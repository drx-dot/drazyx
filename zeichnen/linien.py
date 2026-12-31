# Höhenlinien wie auf einer Wanderkarte
from stift import *
r = np.random.default_rng(88)
h = fbm(H, B, 2.0, 3.5, r, 6, 0.42)
berg = lambda x, y, s, k: k * np.exp(-((a - x) ** 2 + (v - y) ** 2) / (2 * s * s))
h = 0.62 * h + berg(-0.60, 0.78, 0.20, 1.5) + berg(0.66, 0.34, 0.24, 1.35) + berg(0.02, 0.44, 0.30, -0.55) + berg(0.30, 1.0, 0.20, 0.7)
h = weich(h, 7)
h = (h - h.min()) / (h.max() - h.min())
n = 34
f = h * n
gy, gx = np.gradient(f)
g = np.hypot(gx, gy) + 1e-6
ab = np.abs(f - np.round(f)) / g  # Abstand zur nächsten Linie in Bildpunkten
nr = np.round(f).astype(int)
dick = np.where(nr % 5 == 0, 1.25, 0.62) * S
linie = np.clip(dick + 0.5 - ab, 0, 1) * np.where(nr % 5 == 0, 1.0, 0.42) * np.clip(1.5 - g * 1.1 / max(S, .5) * S, 0.25, 1)
lx, ly = -gx / g, -gy / g
hang = np.clip(0.5 + 0.5 * (lx * -0.6 + ly * -0.8), 0, 1)
b = verlauf(h, [(0, "#090b0e"), (0.35, "#0d1013"), (0.65, "#15171a"), (1, "#221d17")]) * (0.82 + 0.36 * hang * glatt(g * S, 0.0, 0.10))[..., None]
farbe = verlauf(h, [(0, "#4a4f57"), (0.35, "#6b6456"), (0.62, "#c98a34"), (1, "#ffb340")])
mitte = 1 - 0.62 * np.exp(-((a / 0.62) ** 2 + ((v - 0.46) / 0.20) ** 2))  # hinter der Suchleiste leiser
z = linie * mitte
b = b + farbe * z[..., None] * 0.80 + weich((farbe * (z * (nr % 5 == 0) * glatt(h, 0.55, 0.9))[..., None]).astype(F), 9) * 0.9
fertig("linien", b)
