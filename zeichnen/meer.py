# Mond über dem offenen Meer
from stift import *
r = np.random.default_rng(31)
hor, f_ = 0.635, 1.2
mond = (0.40, 0.235)
b = verlauf(v, [(0, "#040913"), (0.25, "#081426"), (0.48, "#11263f"), (0.63, "#23425c"), (1, "#23425c")])
d = np.hypot(a - mond[0], v - mond[1])
b += np.exp(-d / 0.075)[..., None] * hexl("#a9c6e8") * 0.30 + np.exp(-d / 0.30)[..., None] * hexl("#4f7aa8") * 0.22
b += sterne(r, 1300 * max(S, 0.5), 0.6, 0.2) * (0.55 * glatt(d, 0.10, 0.5))[..., None]
# Mond mit seinen dunklen Meeren
R = 0.048
q = d / R
scheibe = np.clip((R - d) * H + 0.5, 0, 1)
fl = nd.gaussian_filter(rausch(H, B, 1 / (R * 1.5), B / H / (R * 1.5), r) + 0.6 * rausch(H, B, 1 / (R * 0.7), B / H / (R * 0.7), r), 1.5 * S)
ober = (0.93 - 0.20 * glatt(fl, -0.15, 0.85)) * (1 - 0.16 * np.clip(q, 0, 1) ** 4)
b = mix(b, ober[..., None] * hexl("#f3f6ff") * 1.02, scheibe)
# Wolken: am Mond hell gesäumt, weiter weg nur Schatten
w = fbm(H, B, 13, 4.2, r, 8, 0.56)
wolke = glatt(w, 0.05, 1.5) * (np.exp(-((v - 0.50) / 0.085) ** 2) + 0.75 * np.exp(-((v - 0.285) / 0.035) ** 2) * glatt(a, 0.05, 0.40))
hell = np.exp(-d / 0.19)
f = hexl("#14263a") * 0.75 + hell[..., None] * hexl("#b8cbe2") * 0.62 + (np.clip(1 - glatt(w, 0.1, 1.2), 0, 1) * hell)[..., None] * hexl("#dce8f8") * 0.45
b = mix(b, f, np.clip(wolke, 0, 0.93))
# Wasser: Wellen aus vielen Sinusbögen, in der Ferne zusammengestaucht
wz = int(np.ceil(hor * H))
vv, aa = v[wz:], a[wz:]
auge = 5.0
z = auge * f_ / np.maximum(vv - hor, 0.25 / H)
x = aa / f_ * z
sx, sz, rau = np.zeros_like(z), np.zeros_like(z), np.zeros_like(z)
punkt = z * z / (auge * f_ * H)  # so viele Meter deckt ein Bildpunkt nach hinten ab
for i in range(74):
    l = np.exp(r.uniform(np.log(0.30), np.log(17)))
    k = 2 * np.pi / l
    richtung = r.normal(np.pi / 2 - 0.35, 0.62)
    kx, kz = k * np.cos(richtung), k * np.sin(richtung)
    steil = 0.026 * (l / 2.2) ** (0.10 if l > 2.2 else 0.0) * np.exp(-((np.log(l) - np.log(2.4)) / 1.7) ** 2)
    da = np.exp(-0.5 * (k * punkt * 0.42) ** 2)
    ph = kx * x + kz * z + r.uniform(0, 6.28)
    c = np.cos(ph) * steil * da
    sx += c * np.cos(richtung)
    sz += c * np.sin(richtung)
    rau += (steil * (1 - da)) ** 2 * 0.5
N = np.stack([-sx, np.ones_like(sx), -sz], -1)
N /= np.linalg.norm(N, axis=-1, keepdims=True)
V = np.stack([aa, -(vv - hor), np.full_like(aa, f_)], -1)
V /= np.linalg.norm(V, axis=-1, keepdims=True)
Rr = V - 2 * (V * N).sum(-1, keepdims=True) * N
M = np.array([mond[0], hor - mond[1], f_], F)
M /= np.linalg.norm(M)
himmel = verlauf(np.clip(hor - np.abs(Rr[..., 1]) / np.maximum(Rr[..., 2], 0.05) * f_, 0, 1), [(0, "#040913"), (0.25, "#081426"), (0.48, "#132a44"), (0.63, "#2a4c68"), (1, "#2a4c68")])
fres = 0.03 + 0.97 * (1 - np.clip(-(V * N).sum(-1), 0, 1)) ** 5
# Glanz: Wie gut spiegelt die Welle genau in den Mond?
dx, dy = Rr[..., 0] / Rr[..., 2] - M[0] / M[2], Rr[..., 1] / Rr[..., 2] - M[1] / M[2]
br = 0.0016 + rau * 5.0
glanz = np.exp(-(dx * dx / (br * 0.85) + dy * dy / (br * 2.4))) * np.sqrt(0.0016 / br) * 1.7
s = himmel * np.clip(fres, 0, 0.85)[..., None] + hexl("#020a12") + glanz[..., None] * hexl("#dbe9fb") * 0.95
s = s + weich(glanz.astype(F), 9)[..., None] * hexl("#9dbcdc") * 0.35
b[wz:] = s
dunst = np.exp(-np.abs(v - hor) / 0.010)
b = mix(b, np.broadcast_to(hexl("#2a4a64"), (H, B, 3)), dunst * 0.55)
b *= (1 - 0.35 * glatt(np.hypot(a / 0.95, (v - 0.5) / 0.6), 0.6, 1.3))[..., None]
fertig("meer", b * 1.08)
