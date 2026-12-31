# Inseln aus Klötzen schweben in der Abenddämmerung
from stift import *
from PIL import ImageDraw
K = 2
GRAS, ERDE, STEIN, SCHNEE, SAND, WAS, HOLZ, LAUB, LICHT = "#6aa861", "#7a543c", "#7b7783", "#eef1fa", "#d8b57c", "#4a9cc8", "#64442f", "#3f8a58", "#ffc46a"
SONNE, HIMMEL, WARM = hexl("#ffb48a") * 1.15, hexl("#5a6cae") * 0.62, hexl("#ffae52")
WASSER = 1


def insel(N, r, c, ox, oy, gross):
    """Baut eine Insel aus N mal N Feldern und zeichnet sie schräg von oben. Ergebnis: Farbe, Deckung, Lampenschein"""
    gy, gx = np.mgrid[0:N, 0:N].astype(F)
    m = (N - 1) / 2
    d = np.hypot(gx - m, gy - m) / (N / 2)
    form = 1.02 - d + 0.16 * fbm(N, N, max(2, N / 11), max(2, N / 11), r, 3, 0.55)
    da = form > 0.13
    if gross:
        h = 3.0 + 2.6 * fbm(N, N, 2.6, 2.6, r, 4, 0.5) + 9.5 * np.exp(-(((gx - 10.5) / 5.6) ** 2 + ((gy - 25) / 6.4) ** 2)) + 3.4 * np.exp(-(((gx - 31) / 5.5) ** 2 + ((gy - 9) / 5) ** 2)) - 2.6 * np.exp(-(((gx - 31) / 7.0) ** 2 + ((gy - 31) / 7) ** 2))
    else:
        h = 3.2 + 1.5 * fbm(N, N, 2, 2, r, 3, 0.5) + 2.6 * np.exp(-(((gx - N * 0.35) / (N * 0.2)) ** 2 + ((gy - N * 0.4) / (N * 0.2)) ** 2))
    h = np.clip(np.round(h), 0, 13).astype(int)
    tief = np.where(da, np.round(1 + (17 if gross else 12) * np.clip(form - 0.12, 0, 1) + (2.2 if gross else 1.0) * fbm(N, N, max(2, N / 6), max(2, N / 6), r, 2) + r.uniform(-1, 1, (N, N))), 0).clip(0).astype(int)
    hh, z = c * 0.52, c * 1.10
    voll = {}

    def leg(x, y, k, f):
        voll[(x, y, k)] = f

    for y in range(N):
        for x in range(N):
            if not da[y, x]:
                continue
            o = h[y, x]
            for k in range(-tief[y, x], o + 1):
                if k == o:
                    f = SCHNEE if o >= 10 else STEIN if o >= 8 else SAND if o <= WASSER else GRAS
                elif k >= o - 2 and o < 8:
                    f = SAND if o <= WASSER else ERDE
                else:
                    f = STEIN
                leg(x, y, k, f)
            for k in range(o + 1, WASSER + 1):
                leg(x, y, k, WAS)
    orte = []
    for _ in range(900):
        x, y = r.integers(2, N - 2, 2)
        if da[y, x] and 2 <= h[y, x] <= 6 and d[y, x] < 0.78 and all(abs(x - p) + abs(y - q) > 5 for p, q in orte) and len(orte) < (15 if gross else 3):
            orte.append((x, y))
            o, s = h[y, x], r.integers(2, 4)
            for k in range(1, s + 2):
                leg(x, y, o + k, HOLZ)
            for dy in range(-2, 3):
                for dx in range(-2, 3):
                    for k in range(0, 4):
                        if np.hypot(dx, dy) < (2.3 if k < 2 else 1.2) + r.uniform(-0.25, 0.25) and (x + dx, y + dy, o + s + k) not in voll:
                            leg(x + dx, y + dy, o + s + k, LAUB)
    quellen = []
    if gross:
        rand_ = [(x, y) for y in range(N) for x in range(N) if da[y, x] and h[y, x] <= WASSER and not (y + 1 < N and da[y + 1, x])]
        if rand_:  # Aus dem See läuft es über die Kante
            fx = sorted(rand_)[len(rand_) // 2][0]
            for x, y in rand_:
                if abs(x - fx) <= 1:
                    for k in range(-24, WASSER + 1):
                        leg(x, y + 1, k, WAS)
        hx, hy = 24, 21
        bo = int(np.median(h[hy : hy + 4, hx : hx + 5]))
        for y in range(hy - 1, hy + 5):
            for x in range(hx - 1, hx + 6):
                for k in range(bo + 1, bo + 9):
                    voll.pop((x, y, k), None)
                for k in range(h[y, x], bo + 1):
                    leg(x, y, k, GRAS if k == bo else ERDE)
        for k in range(1, 4):
            for y in range(hy, hy + 4):
                for x in range(hx, hx + 5):
                    if y in (hy, hy + 3) or x in (hx, hx + 4):
                        leg(x, y, bo + k, "#8a6242")
        for q in ((hx + 1, hy + 3), (hx + 3, hy + 3), (hx + 4, hy + 1)):
            leg(*q, bo + 2, LICHT)
        for e in range(3):
            for y in range(hy - 1 + e, hy + 5 - e):
                for x in range(hx - 1, hx + 6):
                    leg(x, y, bo + 4 + e, "#5b3440")
        quellen += [(hx + 2, hy + 3.6, bo + 2), (hx + 4.6, hy + 1, bo + 2)]
        for x, y in ((hx + 2, hy + 6), (33, 20), (17, 31), (37, 27)):
            if da[y, x] and not any(voll.get((x + i, y + j, k)) in (LAUB, HOLZ) for i in range(-1, 7) for j in range(-1, 7) for k in range(0, 14)):
                o = max(h[y, x], WASSER)
                leg(x, y, o + 1, "#3a2c26")
                leg(x, y, o + 2, LICHT)
                quellen.append((x, y, o + 2))
    bild, lampe = Image.new("RGBA", (B * K, H * K), (0, 0, 0, 0)), Image.new("L", (B * K, H * K), 0)
    st, sl = ImageDraw.Draw(bild), ImageDraw.Draw(lampe)

    def ton(f, n, x, y, k):
        if f == LICHT:
            return hexl("#ffdf9a") * 1.6
        b_ = hexl(f)
        g = b_ * (SONNE * max(0, n[0] * 0.78 + n[1] * -0.10 + n[2] * 0.45) + HIMMEL * (0.45 + 0.55 * n[2]))
        for qx, qy, qk in quellen:
            dd = np.array([qx - x, qy - y, qk - k])
            e = np.linalg.norm(dd) + 0.4
            g = g + b_ * WARM * max(0, 0.25 + 0.75 * float(np.dot(dd / e, n))) * 6.5 / (1.5 + e * e)
        return g

    ecke = lambda *n: 1 - 0.13 * sum(q in voll for q in n)
    for (x, y, k), f in sorted(voll.items(), key=lambda p: (p[0][0] + p[0][1], p[0][2])):
        oben_, links_, rechts_ = (x, y, k + 1) not in voll, (x, y + 1, k) not in voll, (x + 1, y, k) not in voll
        if not (oben_ or links_ or rechts_):
            continue
        X, Y = ox + (x - y) * c, oy + (x + y - N) * hh - k * z
        zufall = 0.93 + 0.14 * ((x * 73856093 ^ y * 19349663 ^ (k + 50) * 83492791) % 1000 / 1000)
        schatt = 0.42 if any((x + t, y, k + 1 + t // 2 + (t % 2)) in voll for t in range(1, 7)) else 1.0
        ab = 1.0 if f != WAS or k >= 0 else float(np.clip(1 + (k + 4) / 20, 0, 1))  # der Wasserfall löst sich in Dunst auf

        def male(p, g):
            g = gam(film(g * zufall * 0.80))
            st.polygon(p, fill=tuple(int(q * 255) for q in np.clip(g, 0, 1)) + (int(255 * ab),))

        if links_:
            male([(X - c, Y), (X, Y + hh), (X, Y + hh + z), (X - c, Y + z)], ton(f, (0, 1, 0), x, y + 0.5, k) * ecke((x, y + 1, k - 1), (x, y + 1, k + 1)))
        if rechts_:
            male([(X + c, Y), (X, Y + hh), (X, Y + hh + z), (X + c, Y + z)], ton(f, (1, 0, 0), x + 0.5, y, k) * ecke((x + 1, y, k - 1), (x + 1, y, k + 1)) * (0.45 + 0.55 * schatt))
        if oben_:
            male([(X, Y - hh), (X + c, Y), (X, Y + hh), (X - c, Y)], ton(f, (0, 0, 1), x, y, k + 0.5) * ecke((x + 1, y, k + 1), (x - 1, y, k + 1), (x, y + 1, k + 1), (x, y - 1, k + 1)) * (0.35 + 0.65 * schatt))
        if f == LICHT:
            sl.ellipse([X - c * 0.8, Y - hh * 0.4, X + c * 0.8, Y + z], fill=255)
    q = np.asarray(bild.resize((B, H), Image.LANCZOS), F) / 255
    return lin(q[..., :3]), q[..., 3], np.asarray(lampe.resize((B, H), Image.BOX), F)[..., None] / 255


r = np.random.default_rng(11)
b = verlauf(v, [(0, "#0a0d22"), (0.25, "#161a3c"), (0.48, "#33305c"), (0.66, "#6a4a72"), (0.80, "#a9667a"), (0.92, "#d98d84"), (1, "#e7a48e")])
b += sterne(r, 900 * max(S, 0.5), 0.5, 0.2) * (0.6 * (1 - glatt(v, 0.2, 0.5)))[..., None]
w = glatt(fbm(H, B, 9, 4.0, r, 7, 0.55), 0.1, 1.7) * glatt(v, 0.45, 0.85)
b = mix(b, verlauf(v, [(0, "#5a4a78"), (0.6, "#8d5f80"), (0.85, "#e39c90"), (1, "#f2bd9e")]), w * 0.55)
# Zwei kleine Inseln weiter hinten, dann die große
for N, c, x, y, fern, saat in ((13, 8.0, 0.845, 0.525, 0.42, 4), (17, 10.5, 0.135, 0.690, 0.26, 8), (46, 13.4, 0.5, 0.772, 0.0, 11)):
    i, al, lampe = insel(N, np.random.default_rng(saat), c * S * K, B * K * x, H * K * y, N > 40)
    dunst = (glatt(v, 0.62, 1.0) * 0.22 + fern)[..., None]
    b = mix(b, i * (1 - dunst) + verlauf(v, [(0, "#33305c"), (0.5, "#6a4a72"), (0.8, "#a9667a"), (1, "#c88080")]) * dunst, al)
    schein = weich((lampe * al[..., None] * hexl("#ffc878")).astype(F), 17) * 0.9
    b += schein * 0.9 + weich(schein, 60) * 0.5
b *= (1 - 0.30 * glatt(np.hypot(a / 0.95, (v - 0.5) / 0.62), 0.65, 1.3))[..., None]
b *= (1 - 0.22 * glatt(v, 0.80, 1.02))[..., None]
fertig("kloetze", b * 0.88)
