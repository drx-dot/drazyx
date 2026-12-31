# Tannen im Nebel, früh am Morgen
from baum import *
r = np.random.default_rng(5)
b = verlauf(v, [(0, "#0b1a20"), (0.22, "#1a343c"), (0.42, "#3a5f68"), (0.60, "#7ea0a4"), (1, "#8fb0b2")])
licht = np.exp(-(np.hypot(a + 0.34, (v - 0.47) * 1.5) / 0.46) ** 1.7)
b += licht[..., None] * hexl("#a9d3d6") * 0.26
lagen = [
    (0.545, 0.045, 2.0, 66, 17, "#5f868d", 0.10),
    (0.60, 0.055, 2.4, 92, 21, "#456a72", 0.13),
    (0.66, 0.060, 2.0, 125, 27, "#33505a", 0.16),
    (0.74, 0.070, 2.6, 175, 36, "#1d353d", 0.18),
    (0.85, 0.075, 2.1, 250, 50, "#0d1d23", 0.22),
    (1.02, 0.085, 2.3, 390, 76, "#040b0e", 0.5),
]
for i, (y, hub, zellen, hoehe, dichte, farbe, dunst) in enumerate(lagen):
    linie = (y + hub * rausch1(B, zellen, r) * 0.7) * H
    if i >= 4:  # vorn bleibt die Mitte frei
        linie += (1 - glatt(np.abs(u[0] - 0.5), 0.10, 0.42)) * H * (0.07 if i == 4 else 0.13)
    m = wald(linie, r, hoehe * S, dichte * S, 0.42, 0.29)
    ruhig = nd.gaussian_filter1d(linie, 60 * S)
    t = (yy - ruhig[None, :]) / H
    n = fbm(H, B, 5, 7, r, 6, 0.55)
    himmel = verlauf(v, [(0, "#3a5f68"), (0.55, "#7598a0"), (0.72, "#5f858d"), (0.88, "#38565e"), (1, "#1c3238")]) * (1 - 0.07 * i)
    # Der Nebel steigt bis in die Stämme, den Boden sieht man nicht
    f = mix(np.broadcast_to(hexl(farbe), (H, B, 3)), himmel, np.clip(glatt(t + 0.035 * n, -0.62 * hoehe / 1440, 0.05 * hoehe / 1440 + 0.004), 0, 1) if i < 5 else 0 * t)
    b = mix(b, f, m)
    # Schwaden ziehen vor den Bäumen her
    sch = np.clip(n * 0.5 + 0.05, 0, 1) * np.exp(-((t - 0.01) / (0.05 + 0.01 * i)) ** 2)
    b = mix(b, himmel * 1.06, sch * (0.50 - 0.07 * i))
b = b * (0.80 - 0.16 * np.exp(-((a / 0.75) ** 2 + ((v - 0.42) / 0.20) ** 2)))[..., None] * (1 - 0.45 * glatt(np.hypot(a / 0.95, (v - 0.52) / 0.62), 0.55, 1.25))[..., None]
fertig("nebelwald", b)
