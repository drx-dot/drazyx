# Dünen im letzten Licht
from gelaende import *
r = np.random.default_rng(64)
n, welt = (4096 if S == 1 else 2048), 24.0
z_, x_ = np.mgrid[0:n, 0:n].astype(F) / (n - 1) * welt


def duene(phase, scharf=0.70):
    """Auf der Windseite sanft hinauf, auf der anderen steil hinunter. Dazwischen ein scharfer Kamm."""
    s = phase - np.floor(phase)
    auf = np.clip(s / scharf, 0, 1)
    ab = np.clip((1 - s) / (1 - scharf), 0, 1)
    return np.where(s < scharf, auf * auf * (3 - 2 * auf) * 0.35 + 0.65 * auf ** 1.5, ab ** 1.15 * (1 - 0.0 * ab)).astype(F)


w1, w2, w3 = rausch(n, n, 3.4, 3.0, r), rausch(n, n, 7, 6, r), rausch(n, n, 2.2, 2.6, r)
p1 = (x_ * 0.62 + z_ * 0.34) / 3.3 + 0.62 * w1 + 0.16 * w2
h = duene(p1) * (0.55 + 0.42 * np.clip(w3, -1, 1.2)) * 0.95
p2 = (x_ * 0.8 + z_ * 0.55) / 1.15 + 0.55 * w2 + 0.7 * w1
h += duene(p2, 0.74) * 0.13 * glatt(w3, -0.9, 0.6)
h += 0.42 * rausch(n, n, 2.0, 2.0, r)
h = nd.gaussian_filter(h, 0.8).astype(F)
nx, ny, nz = normalen(h, welt)
so = schatten(h, welt, 0.17, "links", 0.05)
treffer, z, x = blick(h, welt, 2.15, 1.35, 0.640, 1.5, 23.5, 2400)
hh, NX, NY, NZ, sonne = (nimm(f, x, z, welt) for f in (h, nx, ny, nz, so))
# Windrippel, nur in der Nähe zu erkennen
warp = nimm(rausch(n, n, 60, 60, r), x, z, welt)
rip = np.sin((x * 0.83 + z * 0.56) * 88 + warp * 5.5) * np.exp(-z / 3.3)
NX = NX + 0.085 * rip
b = verlauf(v, [(0, "#0a0f22"), (0.18, "#171b38"), (0.36, "#33284a"), (0.49, "#653f52"), (0.58, "#93564f"), (0.635, "#cf8055"), (0.675, "#f0aa6a"), (1, "#f0aa6a")])
b += np.exp(-(np.hypot((a + 0.62) / 1.3, (v - 0.665) * 2.6) / 0.27) ** 1.5)[..., None] * hexl("#ff9a50") * 0.24
b += sterne(r, 700 * max(S, 0.5), 0.30, 0.2) * (0.5 * (1 - glatt(v, 0.12, 0.32)))[..., None]
L = np.array([-0.96, 0.24, -0.10]); L /= np.linalg.norm(L)
licht = np.clip(NX * L[0] + NY * L[1] + NZ * L[2], 0, 1) * sonne
korn = 1 + 0.05 * nimm(fbm(n // 2, n // 2, 300, 300, r, 3), x, z, welt)
f = korn[..., None] * (hexl("#d08a58") * licht[..., None] ** 1.15 * hexl("#ffab68") * 1.75 + (0.25 + 0.75 * NY)[..., None] * hexl("#4a3557") * 0.30)
fern = 1 - np.exp(-np.clip(z - 4, 0, None) / 17)
f = mix(f, np.broadcast_to(hexl("#b5745c"), (H, B, 3)), np.clip(fern, 0, 0.9) * 0.80)
b = kanten(mix(b, f, treffer.astype(F)), z, treffer)
b *= (1 - 0.40 * glatt(v, 0.74, 1.06))[..., None]
fertig("duenen", b * 0.86)
