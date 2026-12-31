"""Macht aus den gezeichneten Bildern in aus/ die kleinen Dateien für Drazyx und schreibt die Liste DrxBilder.sys.mjs.
python3 packe.py [name …]    ohne Namen alle"""
import base64
import io
import os
import re
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

HIER = os.path.dirname(os.path.abspath(__file__))
ZIEL = os.path.join(HIER, "../teile/bilder")
MODUL = os.path.join(HIER, "../teile/browser/DrxBilder.sys.mjs")
LICHT = {"Xenon": "#dfeeff", "Laser": "#74b9ff", "Polarlicht": "#5fe3a1", "Blinker": "#ffb340", "Glut": "#ff9068", "Rücklicht": "#ff5252", "Neon": "#c78bff"}
LISTE = [
    ("berge", "Abendrot", "Blinker"),
    ("coupe", "Coupé", "Xenon"),
    ("polarlicht", "Polarlicht", "Polarlicht"),
    ("nachtfahrt", "Nachtfahrt", "Rücklicht"),
    ("gipfel", "Alpenglühen", "Glut"),
    ("stadt", "Großstadt", "Neon"),
    ("planet", "Umlaufbahn", "Laser"),
    ("nebelwald", "Nebelwald", "Xenon"),
    ("kloetze", "Himmelsinsel", "Glut"),
    ("meer", "Vollmond", "Xenon"),
    ("linien", "Höhenlinien", "Blinker"),
    ("seide", "Lichtfäden", "Neon"),
    ("regen", "Regen", "Laser"),
    ("duenen", "Wüste", "Blinker"),
]
# AV1 kann feines Korn beim Dekodieren selbst dazurechnen. Das kostet keinen Platz und verhindert Streifen in dunklen Verläufen.
KORN = "filmgrn1\nE 0 9223372036854775807 1 7391 1\n\tp 0 7 0 8 0 1 128 192 256 128 192 256\n\tsY 2 0 6 255 6\n\tsCb 2 0 3 255 3\n\tsCr 2 0 3 255 3\n\tcY\n\tcCb 0\n\tcCr 0\n"


def avif(quelle, ziel, crf, form, *mehr):
    farbe = ["-color_range", "pc", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "iec61966-2-1"]
    skala = f"scale=out_color_matrix=bt709:out_range=full:flags=lanczos+accurate_rnd,format={form}"
    befehl = ["ffmpeg", "-v", "error", "-y", "-i", quelle, "-vf", skala, *farbe, "-c:v", "libaom-av1", "-still-picture", "1", "-crf", str(crf), "-b:v", "0", "-cpu-used", "4"]
    subprocess.run([*befehl, *mehr, ziel], check=True)


def packe(name, titel, licht, tmp):
    gross, klein = (os.path.join(ZIEL, name + e) for e in (".avif", "-klein.avif"))
    quelle = os.path.join(HIER, "aus", name + ".png")
    bild = Image.open(quelle).convert("RGB")
    avif(quelle, gross, 19, "yuv420p10le", "-aom-params", "film-grain-table=" + os.path.join(tmp, "korn.tbl"))
    bild.resize((288, 162), Image.LANCZOS).save(os.path.join(tmp, "klein.png"))
    avif(os.path.join(tmp, "klein.png"), klein, 24, "yuv444p")
    # Winzige Vorschau, die sofort da ist, bis das große Bild fertig geladen hat
    p = io.BytesIO()
    bild.resize((32, 18), Image.BOX).save(p, "WEBP", quality=60, method=6)
    # Der Fensterrahmen bekommt die Farbe vom oberen Bildrand. So geht das eine ins andere über
    rahmen = "#" + "".join(f"{round(k):02x}" for k in np.asarray(bild)[:14].reshape(-1, 3).mean(0))
    print(f"{titel:13} {os.path.getsize(gross) / 1000:4.0f} KB, Vorschau {os.path.getsize(klein) / 1000:.1f} KB")
    return f'  {{ id: "{name}", name: "{titel}", licht: "{LICHT[licht]}", rahmen: "{rahmen}", vorab: "{base64.b64encode(p.getvalue()).decode()}" }},'


os.makedirs(ZIEL, exist_ok=True)
try:
    bisher = {m[1]: m[0] for m in re.finditer(r'^  \{ id: "(\w+)".*$', open(MODUL, encoding="utf-8").read(), re.M)}
except OSError:
    bisher = {}
with tempfile.TemporaryDirectory() as tmp:
    open(os.path.join(tmp, "korn.tbl"), "w").write(KORN)
    zeilen = [packe(*b, tmp) if len(sys.argv) == 1 or b[0] in sys.argv else bisher[b[0]] for b in LISTE]
with open(MODUL, "w", encoding="utf-8", newline="\n") as f:
    f.write(
        "// Die Bilder für die Startseite. Sie sind für Drazyx gezeichnet und gehören zum Projekt (siehe zeichnen/).\n"
        "// Jedes bringt sein Licht und die Farbe für den Fensterrahmen mit. „vorab“ ist eine winzige Vorschau,\n"
        "// die sofort da ist, bis das richtige Bild aus bilder/ geladen hat.\n\n"
        "export const BILDER = [\n" + "\n".join(zeilen) + "\n];\n"
    )
