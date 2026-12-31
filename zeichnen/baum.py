"""Tannen als Scherenschnitt, dreifach größer gezeichnet und dann verkleinert, damit die Kanten weich sind."""
from stift import *
from PIL import ImageDraw

K = 3


def tanne(st, x, y, h, r, breit=0.30, krumm=0.0):
    """Eine Tanne: Spitze bei (x, y - h), Fuß bei y. Maße in Bildpunkten vom fertigen Bild."""
    n = int(np.clip(h / (7 * S) , 9, 34))
    links, rechts = [], []
    for i in range(1, n + 1):
        t = i / n
        yy_ = y - h + h * 0.94 * t ** 1.08
        w = h * breit * (t ** 0.86) * 0.5 * (1 - 0.18 * max(0, t - 0.85) / 0.15)
        fall = h / n * r.uniform(0.35, 0.95)
        for seite, liste in ((-1, links), (1, rechts)):
            aussen = w * r.uniform(0.72, 1.18)
            innen = w * r.uniform(0.30, 0.52)
            cx = x + krumm * h * (1 - t) ** 2
            liste.append((cx + seite * aussen, yy_ + fall * 0.55))
            liste.append((cx + seite * innen, yy_ + fall * 0.10))
    spitze = (x + krumm * h, y - h)
    p = [spitze] + rechts + [(x + h * 0.012, y - h * 0.05), (x + h * 0.012, y + 3), (x - h * 0.012, y + 3), (x - h * 0.012, y - h * 0.05)] + links[::-1]
    st.polygon([(px * K, py * K) for px, py in p], fill=255)


def wald(linie, r, hoehe, dichte, streu=0.45, breit=0.30, wo=None):
    """Maske: Bäume stehen auf der Linie, darunter ist alles voll."""
    bild = Image.new("L", (B * K, H * K), 0)
    st = ImageDraw.Draw(bild)
    x = -hoehe
    while x < B + hoehe:
        i = int(np.clip(x, 0, B - 1))
        d = 1 if wo is None else float(wo[i])
        h = hoehe * np.exp(r.normal(0, streu * 0.6)) * (0.35 + 0.65 * d)
        if r.random() < 0.15 + 0.85 * d:
            tanne(st, x, linie[i] + r.uniform(0, 0.12) * h, h, r, breit * r.uniform(0.8, 1.15), r.normal(0, 0.012))
        x += dichte * r.uniform(0.4, 1.6) * (1 if d > 0.5 else 1.4)
    p = [(0, H * K)] + [(i * K, linie[i] * K) for i in range(0, B, 4)] + [(B * K, linie[-1] * K), (B * K, H * K)]
    st.polygon(p, fill=255)
    return np.asarray(bild.resize((B, H), Image.BOX), F) / 255
