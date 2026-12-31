"use strict";
// Die Webseite von Drazyx. Was in der Bühne zu sehen ist, hängt nur davon ab, wie weit gescrollt ist (t, siehe unten).
// Deshalb läuft alles genauso rückwärts, und wer mittendrin neu lädt, landet wieder an derselben Stelle.
(() => {
  const wurzel = document.documentElement;
  const $ = was => document.querySelector(was);
  const $$ = was => [...document.querySelectorAll(was)];
  const ruhig = matchMedia("(prefers-reduced-motion: reduce)");

  // ── Farben ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  // Name, Licht und Rahmen zu jedem Bild, genau wie im Browser
  const MOTIVE = {
    gipfel: ["Alpenglühen", "#ff9068", "#090e26"],
    nachtfahrt: ["Nachtfahrt", "#ff5252", "#03040a"],
    polarlicht: ["Polarlicht", "#5fe3a1", "#162430"],
    stadt: ["Großstadt", "#c78bff", "#05060f"],
    berge: ["Abendrot", "#ffb340", "#100e26"],
    planet: ["Umlaufbahn", "#74b9ff", "#020410"],
    coupe: ["Coupé", "#dfeeff", "#020304"],
    kloetze: ["Himmelsinsel", "#ff9068", "#080a1d"],
    nebelwald: ["Nebelwald", "#dfeeff", "#111c20"],
    seide: ["Lichtfäden", "#c78bff", "#05040c"],
    meer: ["Vollmond", "#dfeeff", "#0f1a28"],
    duenen: ["Wüste", "#ffb340", "#090e20"],
    regen: ["Regen", "#74b9ff", "#0a0e19"],
    linien: ["Höhenlinien", "#ffb340", "#0b0d10"],
  };
  const zahl = farbe => [1, 3, 5].map(i => parseInt(farbe.slice(i, i + 2), 16));
  const look = (licht, grund) => ({ licht: zahl(licht), grund: zahl(grund) });
  const LOOKS = Object.fromEntries(Object.entries(MOTIVE).map(([id, [, licht, grund]]) => [id, look(licht, grund)]));
  // Ab wann eine Webseite im Fenster ihre eigene Farbe mitbringt
  const SEITEN = [
    [3.86, look("#ffb340", "#120d08")],
    [5.28, look("#6ab8f7", "#0a1119")],
    [6.6, look("#b9a2ff", "#0e0b18")],
    [7.88, LOOKS.coupe],
  ];
  // Welches Bild beim Scrollen wann kommt
  const FOLGE = [["gipfel", 0], ["nachtfahrt", 2.3], ["polarlicht", 2.76], ["stadt", 3.22]];

  // ── Rechnen ────────────────────────────────────────────────────────────────────────────────────────────────────────
  const ENDE = 10.5; // so viele Schritte ist die Bühne lang
  let t = 0; // wie weit wir in der Bühne sind, in Schritten
  const klemme = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const zwischen = (a, b, p) => a + (b - a) * p;
  const weich = p => p * p * (3 - 2 * p);
  /** Wie viel vom Stück zwischen a und b ist geschafft? Vorher 0, nachher 1. Wer wenig Bewegung will, bekommt nur 0 oder 1. */
  const gerade = (a, b) => (ruhig.matches ? +(t >= (a + b) / 2) : klemme((t - a) / (b - a)));
  const weg = (a, b) => weich(gerade(a, b));
  /** Zwei Looks mischen. Licht nimmt dabei den Weg über Weiß, sonst wäre es zwischen Rot und Grün kurz braun. */
  function mische(a, b, p) {
    const weiss = 0.6 * Math.sin(Math.PI * p) * Math.min(1, Math.hypot(...a.licht.map((x, i) => x - b.licht[i])) / 220);
    return { licht: a.licht.map((x, i) => zwischen(zwischen(x, b.licht[i], p), 255, weiss)), grund: a.grund.map((x, i) => zwischen(x, b.grund[i], p)) };
  }
  const rgb = farbe => `rgb(${farbe.map(Math.round).join(" ")})`;

  // Schreibt nur, was sich geändert hat
  const zuletzt = new WeakMap();
  function stil(teil, was, wert) {
    let alt = zuletzt.get(teil);
    if (!alt) zuletzt.set(teil, (alt = {}));
    if (alt[was] === wert) return;
    alt[was] = wert;
    if (was.startsWith("--")) teil.style.setProperty(was, wert);
    else teil.style[was] = wert;
  }
  /** Durchsichtigkeit. Was ganz weg ist, lässt sich auch nicht mehr anklicken. */
  function zeige(teil, wie) {
    stil(teil, "opacity", wie.toFixed(3));
    stil(teil, "visibility", wie > 0.004 ? "visible" : "hidden");
  }
  const klasse = (teil, name, an) => teil.classList.contains(name) != an && teil.classList.toggle(name, an);

  // Das Symbol im Tab leuchtet mit. Drazyx nimmt sein Licht von dort, da zieht also auch das echte Fenster mit.
  const symbol = $('link[rel="icon"]');
  let symbolfarbe = "", symboluhr = 0;
  function faerbeSymbol(farbe) {
    if (farbe == symbolfarbe) return;
    symbolfarbe = farbe;
    clearTimeout(symboluhr);
    symboluhr = setTimeout(() => {
      symbol.href = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7"/><path d="M3 6l9 10-9 10M29 6l-9 10 9 10M12 16h8" fill="none" stroke-width="2.6" stroke="${farbe}"/></svg>`);
    }, 180);
  }

  // ── Teile ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  const kopf = $("#kopf"), buehne = $("#buehne"), halt = $(".halt"), fenster = $("#fenster"), motive = $("#motive"), innen = $(".innen");
  const leisten = $("#leisten"), tabA = $(".tab.a"), tabB = $("#tabB"), plus = $("#plus"), tablicht = $("#tablicht"), tabname = $("#tabname");
  const adresse = $("#adresse"), ladelicht = $("#ladelicht"), wisch = $("#wisch"), warnung = $("#warnung"), maske = $(".maske");
  const lesetext = $("#lesetext"), danach = $("#danach"), studiotext = $("#studiotext"), dunst = $("#dunst"), rahmen = $("#rahmen");
  const gruppe = $("#gruppe"), strich = $("#strich"), titel = $("#titel"), platz = $(".platz"), los = $("#los"), ziele = $(".ziele");
  const wort = $(".wort"), weiter = $("#weiter"), balken = $$("#speicher i"), dabei = $("#dabei"), schein = $("#schein"), strichschein = $("#strichschein"), glut = $("#glut");
  const [rissOben, rissUnten] = $$(".riss");
  const blatt = Object.fromEntries(["artikel", "anmelden", "laden", "studio"].map(id => [id, $("#" + id)]));
  const szenen = $$(".szene").map(teil => ({ teil, von: +teil.dataset.von, bis: +teil.dataset.bis }));
  const letzte = szenen.at(-1);
  letzte.bis = Infinity;
  const punkte = $$(".dabei li"), punktlicht = $$(".dabei li > i");
  const themenfarbe = $('meta[name="theme-color"]');

  // Die Anzeigen: wann jede fällt, wie sie sich dabei dreht und wohin sie treibt. Danach rückt der Text an ihren Platz
  const KEKSE = 4.28, OBEN = 4.42, SEITE = 4.56, MITTE = 4.7;
  const WERBUNG = [[0, OBEN, -9, -0.06], [2, SEITE, 13, 0.05], [1, MITTE, -7, -0.03]].map(([w, ...rest]) => [$(`[data-w="${w}"]`), ...rest]);
  const kekse = $(".kekse");

  // ── Bilder ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  let wahl = null; // was jemand selbst angeklickt hat: { id, vorher, seit }
  const bilder = { gipfel: $(".motiv") };
  function hole(id) {
    if (bilder[id]) return bilder[id];
    const bild = (bilder[id] = new Image());
    bild.className = "motiv";
    bild.alt = "";
    bild.style.backgroundImage = `url("bilder/${id}-klein.avif")`;
    bild.src = `bilder/${id}.avif`;
    motive.append(bild);
    return bild;
  }
  function bildstand(jetzt) {
    if (wahl) {
      const p = ruhig.matches ? 1 : klemme((jetzt - wahl.seit) / 850);
      return { alt: wahl.vorher, neu: wahl.id, p: weich(p), laeuft: p < 1 };
    }
    let i = FOLGE.length - 1;
    while (i && t < FOLGE[i][1]) i--;
    if (!i) return { alt: "gipfel", neu: "gipfel", p: 1 };
    return { alt: FOLGE[i - 1][0], neu: FOLGE[i][0], p: weg(FOLGE[i][1], FOLGE[i][1] + 0.36) };
  }
  const knoepfe = Object.entries(MOTIVE).map(([id, [name]]) => {
    const knopf = document.createElement("button");
    knopf.type = "button";
    knopf.title = name;
    knopf.setAttribute("aria-label", name);
    knopf.style.backgroundImage = `url("bilder/${id}-klein.avif")`;
    knopf.addEventListener("click", async () => {
      const stand = bildstand(performance.now());
      const vorher = stand.p > 0.5 ? stand.neu : stand.alt;
      if (vorher == id) return;
      await hole(id).decode().catch(() => {});
      wahl = { id, vorher, seit: performance.now() };
      plane();
    });
    $("#auswahl").append(knopf);
    return [id, knopf];
  });

  /** Wie groß ein Bild in 16 zu 9 sein muss, damit es b mal h ganz bedeckt, und wo es dann anfängt. */
  function decke(b, h) {
    const f = Math.max(b / 16, h / 9);
    return { b: 16 * f, h: 9 * f, x: (b - 16 * f) * 0.6, y: (h - 9 * f) * 0.5 };
  }

  // ── Maße ───────────────────────────────────────────────────────────────────────────────────────────────────────────
  let m = {};
  function miss() {
    const B = halt.clientWidth, H = halt.clientHeight;
    const rand = parseFloat(getComputedStyle(kopf).paddingLeft);
    const schmal = B / H < (B < 900 ? 1.5 : 1.15), oben = H < 520 ? 64 : 72, unten = H < 520 ? 22 : 60;
    klasse(wurzel, "schmal", schmal);
    let b, h, x, y, links = rand;
    if (schmal) {
      b = Math.min(B - 32, 780);
      h = Math.min(b * 0.98, H * (H < 700 ? 0.38 : 0.45));
      x = (B - b) / 2;
      y = oben + Math.max(0, H - oben - h - 280) * 0.3;
    } else {
      const text = Math.min(B * 0.29, 460), luft = Math.min(B * 0.045, 90);
      b = Math.min(B - rand * 1.6 - text - luft, (H - oben - unten) * 1.55);
      h = Math.min(b / 1.42, H - oben - unten);
      links = Math.max(rand, (B - text - luft - b) / 2);
      x = links + text + luft;
      y = oben + (H - oben - h) / 2 - unten / 6;
    }
    const schrift = klemme(b * 0.0152, 8.5, 15), leiste = Math.round(schrift * 5.4), seitenschrift = klemme(b * 0.0165, 8.5, 18);
    b = Math.round(b);
    h = Math.round(h);
    stil(leisten, "fontSize", schrift + "px");
    stil(innen, "fontSize", seitenschrift + "px");
    klasse(fenster, "mini", b < 560);
    stil(halt, "--links", links + "px");
    stil(halt, "--fensterende", y + h + "px");
    stil(halt, "--leiste", leiste + "px");
    stil(fenster, "width", b + "px");
    stil(fenster, "height", h + "px");
    // Das Bild ist so groß, dass es das fertige Fenster ganz ausfüllt. Alles davor ist nur vergrößert
    const bild = decke(b, h);
    stil(motive, "width", bild.b + "px");
    stil(motive, "height", bild.h + "px");
    const g = gruppe.offsetWidth, hoch = strich.offsetHeight;
    stil(gruppe, "--platz", g * (B <= 560 ? 0.0345 : schmal ? 0.028 : 0.0245) + "px");
    stil(gruppe, "--ziele", g * (B <= 560 ? 0.034 : schmal ? 0.0195 : 0.0155) + "px");
    // Der Schriftzug steht immer knapp über dem, was auf der Lichtleiste steht, egal wie viele Zeilen das sind
    const luft = klemme(H * 0.024, 8, 26), ueber = [titel, platz].map(teil => Math.min(0, teil.offsetTop) - luft);
    // Die Linie, die vom Fenster übrig bleibt, und der Text darunter stehen zusammen in der Mitte
    const texthoehe = letzte.teil.offsetHeight, linie = Math.max(oben + 22, (H - texthoehe) / 2 - 22);
    stil(halt, "--zeile", linie + "px");
    const einheit = klemme(H * 0.74, 440, 760);
    stil(buehne, "height", ENDE * einheit + H + "px");
    // Der Schein hinter dem Fenster und hinter dem Strich, der davon übrig bleibt
    const strich2 = Math.min(b, schmal ? B - 40 : Math.min(760, B - 2 * rand));
    for (const [teil, breit, tief, mx, my] of [[schein, b * 1.42, h * 1.62, x + b / 2, y + h / 2], [strichschein, strich2 * 1.4, 220, B / 2, linie]]) {
      stil(teil, "width", breit.toFixed(0) + "px");
      stil(teil, "height", tief.toFixed(0) + "px");
      stil(teil, "transform", `translate(${(mx - breit / 2).toFixed(1)}px, ${(my - tief / 2).toFixed(1)}px)`);
    }
    m = { B, H, rand, schmal, b, h, x, y, leiste, fs: seitenschrift, bild, g, hoch, ueber, linie, strich: strich2, einheit, tab: tabA.offsetWidth };
    m.anfang = buehne.getBoundingClientRect().top + scrollY;
    const seite = scrollY;
    m.dabei = dabei.getBoundingClientRect().top + seite;
    m.punkte = punkte.map(punkt => punkt.getBoundingClientRect().top + seite);
  }

  // ── Zeichnen ───────────────────────────────────────────────────────────────────────────────────────────────────────
  const TAB = { artikel: "Höhenwind", anmelden: "Steam Community", laden: "Tonhaus", studio: "Studio Nord" };
  const ADRESSE = {
    artikel: ["hoehenwind.example", "", "/auf-dem-grat"],
    anmelden: ["steamcommun", "l", "ty.com/login"],
    laden: ["tonhaus.example", "", "/konto"],
    studio: ["studio-nord.example", "", ""],
  };
  let offen = null;
  function oeffne(id) {
    if (id == offen) return;
    offen = id;
    adresse.replaceChildren();
    if (!id) return;
    tabname.textContent = TAB[id];
    const [vorn, falsch, hinten] = ADRESSE[id], mark = document.createElement("mark"), rest = document.createElement("small");
    mark.textContent = falsch;
    rest.textContent = hinten;
    adresse.append(vorn, ...(falsch ? [mark, hinten] : [rest]));
  }

  let geplant = 0, vorhin = 0;
  function plane() {
    geplant ||= requestAnimationFrame(zeichne);
  }

  function zeichne(jetzt) {
    geplant = 0;
    // Der Bühne ein bisschen hinterherlaufen, dann ruckelt auch ein Mausrad mit groben Stufen nicht
    const ziel = klemme((scrollY - m.anfang) / m.einheit, 0, ENDE), fern = Math.abs(ziel - t);
    if (ruhig.matches || !vorhin || fern < 0.0015 || fern > 2) t = ziel;
    else t += (ziel - t) * (1 - Math.exp(-Math.min(50, jetzt - vorhin) / 85));
    vorhin = t == ziel ? 0 : jetzt;
    const { B, H, schmal, b, h, x, y, leiste, fs, g, hoch } = m;

    // Fenster: Am Anfang ist es so groß, dass man nur sein Bild sieht. Es schrumpft, wird zum Browser und am Ende zu einem Strich Licht
    const z = weg(0.05, 0.95), flach = weg(8.74, 9.14), lang = weg(8.9, 9.34);
    const zuerst = Math.max(B / b, H / h), gross = zwischen(zuerst, 1, z);
    let fx = zwischen((B - b * zuerst) / 2, x, z), fy = zwischen((H - h * zuerst) / 2, y, z);
    if (z < 1) {
      // Zu sehen ist nur, was in die Seite passt. Genau das bedeckt das Bild, so ist es am Anfang ganz scharf
      const vx = Math.max(0, fx), vy = Math.max(0, fy), voll = decke(Math.min(B, fx + b * gross) - vx, Math.min(H, fy + h * gross) - vy);
      stil(motive, "transform", `translate(${((vx + voll.x - fx) / gross).toFixed(2)}px, ${((vy + voll.y - fy) / gross).toFixed(2)}px) scale(${(voll.b / gross / m.bild.b).toFixed(5)})`);
    } else stil(motive, "transform", `translate(${m.bild.x.toFixed(2)}px, ${m.bild.y.toFixed(2)}px)`);
    fx = zwischen(fx, (B - m.strich) / 2, lang);
    fy = zwischen(fy, m.linie, flach);
    stil(fenster, "transform", `translate(${fx.toFixed(2)}px, ${fy.toFixed(2)}px) scale(${(gross * zwischen(1, m.strich / b, lang)).toFixed(5)}, ${(gross * zwischen(1, 2.5 / h, flach)).toFixed(5)})`);
    // Solange sich etwas bewegt, soll es als fertiges Bild in der Grafikkarte liegen. Danach wieder nicht, dann ist die Schrift gestochen scharf
    const inFahrt = (z > 0 && z < 1) || (flach > 0 && lang < 1) ? "transform" : "auto";
    stil(fenster, "willChange", inFahrt);
    stil(gruppe, "willChange", inFahrt);
    stil(rahmen, "opacity", (z * (1 - flach)).toFixed(3));
    stil(dunst, "opacity", zwischen(1, 0.45, z).toFixed(3));
    zeige(glut, weg(8.96, 9.12));
    zeige(schein, 0.42 * weg(0.55, 1) * (1 - weg(8.7, 8.86)));
    zeige(strichschein, 0.24 * weg(8.98, 9.24));

    // Leisten: kommen von oben, gehen im randlosen Modus wieder
    const da = weg(0.55, 0.98) * (1 - weg(8.14, 8.42));
    stil(leisten, "transform", `translateY(${((da - 1) * 101).toFixed(2)}%)`);
    stil(studiotext, "transform", `translateY(${(leiste * da).toFixed(1)}px)`);

    // Tabs: Der zweite geht auf, sobald eine Webseite kommt
    const zweiter = Math.max(weg(3.8, 3.96) * (1 - weg(7.6, 7.74)), weg(7.8, 7.93));
    zeige(tabB, zweiter);
    stil(tabB, "transform", `translateX(${((zweiter - 1) * m.tab * 0.25).toFixed(1)}px)`);
    stil(plus, "transform", `translateX(${(zweiter * m.tab).toFixed(1)}px)`);
    stil(tablicht, "transform", `translateX(${(m.tab * zweiter).toFixed(1)}px) scaleX(${weg(0.92, 1.3).toFixed(3)})`);
    klasse(leisten, "wegwerf", t > 6.6 && t < 7.64);
    oeffne(t < 3.88 || (t > 7.66 && t < 7.84) ? null : t < 5.28 ? "artikel" : t < 6.6 ? "anmelden" : t < 7.77 ? "laden" : "studio");

    // Seiten: jede wird von oben her gezeichnet, das Licht unter der Adresse läuft voraus
    const ein = { artikel: weg(3.97, 4.15), anmelden: weg(5.32, 5.47), laden: weg(6.64, 6.8), studio: weg(7.92, 8.06) };
    const vorbei = { artikel: 5.5, anmelden: 6.84, laden: 7.64, studio: 9.2 };
    for (const id in ein) {
      const an = ein[id] > 0 && t < vorbei[id];
      klasse(blatt[id], "da", an);
      if (an && id != "laden") stil(blatt[id], "clipPath", ein[id] < 1 ? `inset(0 0 ${(100 - 100 * ein[id]).toFixed(2)}% 0)` : "none");
    }
    const laedt = [[3.88, 4.1], [5.28, 5.44], [6.6, 6.76], [7.84, 8.02]].map(([a, e]) => gerade(a, e)).find(p => p > 0 && p < 1) ?? 0;
    stil(ladelicht, "transform", `scaleX(${laedt.toFixed(3)})`);

    if (t > 3.9 && t < 5.6) {
      const keks = weg(KEKSE, KEKSE + 0.2);
      stil(kekse, "transform", `translateY(${(102 * keks).toFixed(1)}%)`);
      stil(kekse, "visibility", keks < 1 ? "visible" : "hidden");
      for (const [teil, ab, dreh, zur] of WERBUNG) {
        const p = gerade(ab, ab + 0.46);
        stil(teil, "transform", p ? `translate(${(zur * p * b).toFixed(1)}px, ${(p * p * 1.25 * h).toFixed(1)}px) rotate(${(dreh * p).toFixed(2)}deg)` : "none");
        stil(teil, "visibility", p < 1 ? "visible" : "hidden");
      }
      const mini = b < 560, platzRechts = (mini ? 10.6 : 17) / 2; // halbe Breite der Anzeige rechts samt Lücke
      const frei = ab => 1 - weg(ab + 0.08, ab + 0.5);
      stil(lesetext, "transform", `translate(${(-platzRechts * fs * frei(SEITE)).toFixed(1)}px, ${(5.4 * fs * frei(OBEN)).toFixed(1)}px)`);
      stil(danach, "transform", `translateY(${(-7 * fs * (1 - frei(MITTE))).toFixed(1)}px)`);
    }
    if (t > 5.2 && t < 6.9) {
      const warn = weg(5.62, 5.8);
      zeige(warnung, warn);
      stil(warnung, "transform", `translate(-50%, -50%) scale(${zwischen(0.94, 1, warn).toFixed(3)})`);
      stil(maske, "opacity", zwischen(1, 0.18, warn).toFixed(3));
    }

    // Wegwerf-Tab: Ein Lichtstrich nimmt von unten nach oben alles mit
    const wische = weg(7.28, 7.64), hoehe = h - leiste;
    if (ein.laden > 0 && t < vorbei.laden) stil(blatt.laden, "clipPath", `inset(0 0 ${(100 * Math.max(1 - ein.laden, wische)).toFixed(2)}% 0)`);
    zeige(wisch, wische > 0 && wische < 1 ? 1 : 0);
    stil(wisch, "transform", `translateY(${(leiste + hoehe * (1 - wische)).toFixed(1)}px)`);

    // Schriftzug und Lichtleiste: vom Titelbild ins Fenster
    const gx = zwischen(0, x + b / 2 - B / 2, z), gy = zwischen(H * 0.47, y + leiste + (h - leiste) * 0.47, z) - hoch / 2;
    stil(gruppe, "transform", `translate(${gx.toFixed(2)}px, ${gy.toFixed(2)}px) scale(${zwischen(1, (b * (schmal ? 0.84 : 0.74)) / g, z).toFixed(4)})`);
    zeige(gruppe, Math.max(1 - weg(3.78, 3.9), weg(7.6, 7.72) * (1 - weg(7.84, 7.92))));
    stil(wort, "transform", `translateY(${zwischen(...m.ueber, z).toFixed(1)}px)`);
    zeige(titel, 1 - weg(0.12, 0.42));
    zeige(platz, weg(0.6, 0.95));
    zeige(los, 1 - weg(0.03, 0.26));
    zeige(ziele, weg(0.62, 0.98));
    zeige(weiter, 1 - weg(0.01, 0.14));

    // Bilder: Die Lichtleiste teilt sich, dazwischen kommt das neue zum Vorschein
    const stand = bildstand(jetzt), mitte = leiste + (h - leiste) * 0.47;
    const wechselt = stand.p > 0 && stand.p < 1 && z > 0.98;
    for (const id in bilder) {
      const neu = id == stand.neu && stand.p > 0, alt = id == stand.alt && stand.p < 1;
      klasse(bilder[id], "da", neu || alt);
      if (!neu && !alt) continue;
      stil(bilder[id], "zIndex", neu ? "1" : "0");
      stil(bilder[id], "clipPath", neu && wechselt ? `inset(${((mitte - m.bild.y) * (1 - stand.p)).toFixed(1)}px 0 ${((m.bild.h - mitte + m.bild.y) * (1 - stand.p)).toFixed(1)}px 0)` : "none");
    }
    for (const [riss, bis] of [[rissOben, m.bild.y], [rissUnten, m.bild.y + m.bild.h]]) {
      zeige(riss, wechselt ? Math.min(1, 5 * (1 - stand.p)) : 0);
      stil(riss, "transform", `translateY(${zwischen(mitte, bis, stand.p).toFixed(1)}px)`);
    }
    for (const [id, knopf] of knoepfe) {
      const an = String(id == (stand.p > 0.5 ? stand.neu : stand.alt));
      if (knopf.getAttribute("aria-pressed") != an) knopf.setAttribute("aria-pressed", an);
    }

    // Texte ziehen langsam mit, statt aufzuploppen
    for (const { teil, von, bis } of szenen) {
      const da = Math.min(weg(von, von + 0.16), bis == Infinity ? 1 : 1 - weg(bis - 0.14, bis));
      zeige(teil, da);
      if (!da) continue;
      const mit = ruhig.matches || bis == Infinity ? 0 : (0.5 - (t - von) / (bis - von)) * (schmal ? 12 : 46);
      stil(teil, "transform", `translateY(calc(${schmal || bis == Infinity ? 0 : -50}% + ${mit.toFixed(1)}px))`);
    }
    // Beide Balken wachsen gleich schnell. Drazyx ist nur früher fertig.
    const voll = gerade(9.36, 10.1);
    balken.forEach((teil, i) => stil(teil, "transform", `scaleX(${klemme(i ? voll / 0.273 : voll).toFixed(4)})`));

    // Farben der ganzen Seite
    // Sie wechseln in kleinen Stufen. Die sieht man nicht, aber die ganze Seite muss nicht bei jedem Bild neu eingefärbt werden
    const stufe = p => Math.round(p * 30) / 30;
    let farbe = mische(LOOKS[stand.alt], LOOKS[stand.neu], stufe(stand.p));
    for (const [ab, seite] of SEITEN) if (t > ab) farbe = mische(farbe, seite, stufe(weg(ab, ab + 0.26)));
    farbe = mische(farbe, LOOKS.berge, stufe(klemme((scrollY + H * 0.95 - m.dabei) / (H * 0.6))));
    const grund = rgb(farbe.grund), licht = rgb(farbe.licht);
    stil(wurzel, "--licht", licht);
    faerbeSymbol(licht);
    stil(wurzel, "--grund", grund);
    if (themenfarbe.content != grund) themenfarbe.content = grund;

    // „Auch dabei“: Das Licht zieht die Trennlinien nach
    stil(kopf, "--dicht", klemme((scrollY + 90 - m.dabei) / 60).toFixed(2));
    if (scrollY + H > m.dabei) punktlicht.forEach((licht, i) => stil(licht, "transform", `scaleX(${(ruhig.matches ? 1 : klemme((scrollY + H * 0.94 - m.punkte[i]) / (H * 0.42))).toFixed(4)})`));

    if (t != ziel || stand.laeuft) plane();
  }

  // ── Download ───────────────────────────────────────────────────────────────────────────────────────────────────────
  const meldung = $("#meldung");
  let uhr = 0;
  function melde(text) {
    meldung.textContent = text;
    meldung.classList.add("da");
    clearTimeout(uhr);
    uhr = setTimeout(() => meldung.classList.remove("da"), 6000);
  }
  const system = (() => {
    const wer = navigator.userAgent, was = navigator.userAgentData?.platform || navigator.platform || "";
    if (/android|iphone|ipad|ipod/i.test(wer) || (/mac/i.test(was) && navigator.maxTouchPoints > 1)) return "handy";
    if (/^win/i.test(was)) return "windows";
    if (/^mac/i.test(was)) return "mac";
    return /linux|bsd/i.test(was) ? "linux" : "";
  })();

  if (system == "linux") {
    for (const reihe of $$(".knoepfe")) {
      const [windows, linux] = ["windows", "linux"].map(fuer => reihe.querySelector(`[data-fuer="${fuer}"]`));
      linux.classList.remove("zwei");
      windows.classList.add("zwei");
      reihe.prepend(linux);
    }
    $("#fuer-linux").classList.add("zuerst");
  } else if (system == "handy") {
    // Auf dem Handy läuft er nicht. Dann hilft es am meisten, wenn der Link auf den PC kommt.
    const adresseHier = document.querySelector('link[rel="canonical"]')?.href ?? location.href.split("#")[0];
    for (const reihe of $$(".knoepfe")) {
      const knopf = document.createElement("button");
      knopf.type = "button";
      knopf.className = "knopf";
      knopf.textContent = "Link an deinen PC schicken";
      knopf.addEventListener("click", async () => {
        try {
          if (navigator.share) await navigator.share({ title: "Drazyx", url: adresseHier });
          else {
            await navigator.clipboard.writeText(adresseHier);
            melde("Link kopiert. Öffne ihn an deinem PC.");
          }
        } catch (fehler) {
          if (fehler.name != "AbortError") melde("Öffne " + new URL(adresseHier).host + " an deinem PC.");
        }
      });
      reihe.replaceChildren(knopf);
    }
  }
  const hinweis = { handy: "Drazyx läuft auf Windows und Linux, nicht auf dem Handy.", mac: "Drazyx gibt es für Windows und Linux, nicht für den Mac." }[system];
  if (hinweis) for (const zeile of $$("[data-hinweis]")) zeile.textContent = hinweis;

  for (const link of $$("[data-fuer]")) {
    link.addEventListener("click", klick => {
      const datei = link.getAttribute("href").split("/").pop();
      if (wurzel.hasAttribute("data-vorschau")) {
        klick.preventDefault();
        melde(`Das ist nur die Vorschau. Auf drazyx.de startet hier sofort der Download von ${datei}.`);
      } else melde(`${datei} wird geladen. Hier steht, wie es weitergeht.`);
      // Gleich zeigen, was mit der Datei zu tun ist, vor allem wegen der blauen Warnung von Windows
      const teil = $("#fuer-" + link.dataset.fuer), nah = Math.abs(teil.getBoundingClientRect().top) < innerHeight * 1.5;
      setTimeout(() => teil.scrollIntoView({ block: "center", behavior: nah && !ruhig.matches ? "smooth" : "instant" }), 350);
    });
  }
  $("#kopiere").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("#befehl").textContent);
      melde("Befehl kopiert.");
    } catch {
      getSelection().selectAllChildren($("#befehl"));
      melde("Markiert. Kopiere mit Strg+C.");
    }
  });

  // ── Los ────────────────────────────────────────────────────────────────────────────────────────────────────────────
  wurzel.classList.remove("ohne-js");
  miss();
  addEventListener("scroll", plane, { passive: true });
  let groesse = "";
  new ResizeObserver(() => {
    // Auf dem Handy ändert sich beim Scrollen nur die Leiste vom Browser. Die Bühne bleibt gleich groß, dann bleibt alles stehen.
    const jetzt = [halt.clientWidth, halt.clientHeight, dabei.offsetHeight].join();
    if (jetzt == groesse) return;
    const in_ihr = groesse && scrollY > m.anfang && scrollY < m.anfang + ENDE * m.einheit ? (scrollY - m.anfang) / m.einheit : null;
    groesse = jetzt;
    miss();
    if (in_ihr !== null) scrollTo({ top: m.anfang + in_ihr * m.einheit, behavior: "instant" });
    plane();
  }).observe(halt);
  document.fonts?.ready.then(() => {
    miss();
    plane();
  });
  ruhig.addEventListener("change", plane);
  zeichne(performance.now());

  // Der Rest der Bilder kommt, wenn das Titelbild steht
  function nachladen() {
    for (const [id] of FOLGE) hole(id);
    for (const bild of $$("img[data-src]")) {
      const gross = new Image();
      gross.src = bild.dataset.src;
      gross.decode().then(() => (bild.src = gross.src), () => {});
    }
    plane();
  }
  if (document.readyState == "complete") nachladen();
  else addEventListener("load", nachladen, { once: true });
})();
