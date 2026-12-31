// Macht aus einer Grundfarbe das ganze Farbschema: Flächen, Linien und Schrift behalten immer
// denselben Abstand zueinander. So sieht Dunkelblau oder Grau genauso ruhig aus wie Schwarz.

export const GRUENDE = [
  { name: "Schwarz", wert: "#000000" },
  { name: "Graphit", wert: "#15171a" },
  { name: "Grau", wert: "#26292e" },
  { name: "Nachtblau", wert: "#0a1326" },
  { name: "Petrol", wert: "#071b1f" },
  { name: "Weinrot", wert: "#1e0b12" },
];

export const LICHTER = [
  { name: "Xenon", wert: "#dfeeff" },
  { name: "Laser", wert: "#74b9ff" },
  { name: "Polarlicht", wert: "#5fe3a1" },
  { name: "Blinker", wert: "#ffb340" },
  { name: "Glut", wert: "#ff9068" },
  { name: "Rücklicht", wert: "#ff5252" },
  { name: "Neon", wert: "#c78bff" },
];

/* ── Rechnen in OKLab, da sind gleiche Abstände auch fürs Auge gleich ── */

const linear = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

const zerlege = hex => zerlegeRgb(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));

function zerlegeRgb(...rgb) {
  const [r, g, b] = rgb.map(k => linear(k / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { hell: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, bunt: Math.hypot(A, B), ton: Math.atan2(B, A) };
}

function mische({ hell, bunt, ton }) {
  const A = bunt * Math.cos(ton), B = bunt * Math.sin(ton);
  const l = (hell + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (hell - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (hell - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const kanaele = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return "#" + kanaele.map(k => Math.round(255 * gamma(Math.min(1, Math.max(0, k)))).toString(16).padStart(2, "0")).join("");
}

const grenze = (wert, von, bis) => Math.min(bis, Math.max(von, wert));

export const istFarbe = f => /^#[0-9a-f]{6}$/i.test(f);

/** Womit die Regler für eigene Farben anfangen: Farbton in Grad, Kraft und Helligkeit in Prozent. */
export const EIGEN = {
  grund: { ton: 305, kraft: 55, hell: 17 },
  licht: { ton: 330, kraft: 60 },
};

/** Farbe aus Reglern. Das Fenster bleibt immer so dunkel, dass helle Schrift darauf lesbar ist, und Licht immer hell. */
export function ausReglern(art, regler) {
  const wert = (name, von, bis) => grenze(Number(regler?.[name] ?? EIGEN[art][name]) || 0, von, bis);
  const stellung = { ton: wert("ton", 0, 360), kraft: wert("kraft", 0, 100) };
  const ton = (stellung.ton * Math.PI) / 180, kraft = stellung.kraft / 100;
  if (art == "licht") return { ...stellung, farbe: mische({ hell: 0.93 - 0.11 * kraft, bunt: 0.15 * kraft, ton }) };
  stellung.hell = wert("hell", 6, 34);
  const hell = stellung.hell / 100;
  return { ...stellung, farbe: mische({ hell, bunt: kraft * Math.min(0.09, hell * 0.55), ton }) };
}

/** Alle Töne, die Fenster und Startseite brauchen, abgeleitet aus einer einzigen Farbe. */
export function schema(grund) {
  if (grund == "#000000") {
    return { grund, lack: "#0f1215", "lack-hell": "#191d22", fuge: "#272d34", kante: "#3b444e", alu: "#8f9aa6", hell: "#eef4fb" };
  }
  const { hell, bunt, ton } = zerlege(grund);
  // Reines Schwarz und Grau bekommen einen Hauch Blau, das wirkt wie Metall statt wie Pappe
  const farbe = bunt < 0.004 ? { bunt: 0.008, ton: 4.3 } : { bunt: Math.min(bunt, 0.05), ton };
  const stufe = (mindestens, dazu) => mische({ ...farbe, hell: Math.max(mindestens, hell + dazu) });
  return {
    grund,
    lack: stufe(0.18, 0.05),
    "lack-hell": stufe(0.23, 0.092),
    fuge: stufe(0.295, 0.125),
    kante: stufe(0.385, 0.2),
    alu: mische({ bunt: Math.max(0.02, farbe.bunt * 0.6), ton: farbe.ton, hell: 0.68 + hell * 0.32 }),
    hell: "#eef4fb",
  };
}

const alsHex = rgb => "#" + [0, 1, 2].map(i => Math.round(grenze(+rgb?.[i] || 0, 0, 255)).toString(16).padStart(2, "0")).join("");

/** Aus der Farbe am oberen Rand eines Bildes einen dunklen Fensterrahmen machen, der dazu passt. */
export function rahmen(rgb) {
  const f = zerlege(alsHex(rgb));
  return mische({ hell: grenze(f.hell * 0.45, 0.1, 0.24), bunt: Math.min(f.bunt, 0.04), ton: f.ton });
}

/** Welches Licht passt zu dieser Farbe? Zu Grau und Weiß passt Xenon, sonst entscheidet der Farbton. */
export function passendesLicht(rgb) {
  const { bunt, ton } = zerlege(alsHex(rgb));
  if (bunt < 0.045) return LICHTER[0].wert;
  const abstand = wert => Math.abs(Math.atan2(Math.sin(zerlege(wert).ton - ton), Math.cos(zerlege(wert).ton - ton)));
  return LICHTER.slice(1).reduce((a, b) => (abstand(b.wert) < abstand(a.wert) ? b : a)).wert;
}

/**
 * Das Licht zur Farbe einer Webseite. „pixel“ ist ihr Symbol als Reihe aus Rot, Grün, Blau und Deckkraft.
 * Jeder Bildpunkt zählt so viel, wie er bunt ist. Ist das Symbol grau oder so bunt gemischt, dass keine Farbe gewinnt, kommt null.
 */
export function lichtAusSymbol(pixel) {
  const FELDER = 24, felder = Array.from({ length: FELDER }, () => ({ n: 0, A: 0, B: 0, hell: 0 }));
  let deckend = 0, bunte = 0;
  for (let i = 0; i < pixel.length; i += 4) {
    if (pixel[i + 3] < 128) continue;
    deckend++;
    const { hell, bunt, ton } = zerlegeRgb(pixel[i], pixel[i + 1], pixel[i + 2]);
    if (bunt < 0.06) continue;
    bunte += bunt;
    const f = felder[Math.floor(((ton / (2 * Math.PI) + 1) % 1) * FELDER) % FELDER];
    f.n += bunt;
    f.A += bunt * bunt * Math.cos(ton);
    f.B += bunt * bunt * Math.sin(ton);
    f.hell += bunt * hell;
  }
  if (!deckend || bunte / deckend < 0.012) return null;
  // Ein Farbton liegt selten genau in einem Feld, deshalb zählen die Nachbarn mit
  const [n, A, B, hell] = felder
    .map((_, i) => [-1, 0, 1].map(j => felder[(i + j + FELDER) % FELDER]))
    .map(drei => ["n", "A", "B", "hell"].map(was => drei.reduce((summe, f) => summe + f[was], 0)))
    .reduce((a, b) => (b[0] > a[0] ? b : a));
  if (n < 0.55 * bunte) return null;
  return mische({ hell: grenze(hell / n, 0.71, 0.86), bunt: grenze(Math.hypot(A, B) / n, 0.08, 0.18), ton: Math.atan2(B, A) });
}
