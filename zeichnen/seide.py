# Lichtfäden, die wie Stoff fallen
from stift import *
r = np.random.default_rng(3)
b = verlauf(v, [(0, "#05040c"), (0.5, "#0b0718"), (1, "#0a0512")])
x = np.linspace(0, 1, B)


def tuch(mitte, spann, n, wellen, farben, kraft, r):
    f = np.zeros((H, B, 3), F)
    par = [(r.uniform(0.6, 1) / (j + 1) ** 0.85, (j + 1) * r.uniform(0.55, 0.95), r.uniform(0, 6.28), r.uniform(-2.6, 2.6), r.uniform(-1.4, 1.4)) for j in range(wellen)]
    huelle = 0.35 + 0.65 * np.abs(np.sin(np.pi * (x * 1.15 + 0.12)) ) ** 1.2
    t = np.linspace(0, 1, n)
    farbe = verlauf(t, farben)
    for i in range(n):
        s = t[i]
        y = sum(k * np.sin(2 * np.pi * w * x + p + d * s + e * s * s * np.sin(2 * np.pi * x * 0.5 + p)) for k, w, p, d, e in par)
        y = mitte + 0.105 * y * huelle + spann * (s - 0.5) * (0.35 + 0.65 * np.sin(np.pi * x * 0.9 + 0.4 + par[0][2]) ** 2)
        Y = y * H
        ok = (Y > 1) & (Y < H - 2)
        iy = Y[ok].astype(int)
        fy = (Y[ok] - iy).astype(F)
        ix = np.arange(B)[ok]
        steil = np.hypot(1, np.gradient(Y))[ok].astype(F)
        k = kraft * (0.35 + 0.65 * np.sin(np.pi * s) ** 0.8) * steil
        for c in range(3):
            f[iy, ix, c] += k * (1 - fy) * farbe[i, c]
            f[iy + 1, ix, c] += k * fy * farbe[i, c]
    return f


L = tuch(0.74, 0.40, 58, 5, [(0, "#4a2cff"), (0.35, "#8f3dff"), (0.65, "#ff56bc"), (1, "#ff9a6a")], 0.62, r)
L += tuch(0.80, 0.34, 40, 4, [(0, "#1c5cff"), (0.5, "#5a3cff"), (1, "#c44aff")], 0.42, r)

L = nd.gaussian_filter(L, (0.62 * max(S, 0.8), 0.5 * S, 0))
L = L / (1 + 0.30 * L)
b += L * 0.95 + weich(L, 14) * 0.42 + weich(L, 90) * 0.55
b *= (1 - 0.30 * np.exp(-((a / 0.7) ** 2 + ((v - 0.46) / 0.13) ** 2)))[..., None]
fertig("seide", b)
