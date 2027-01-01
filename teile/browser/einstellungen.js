// Baut about:drazyx aus der Liste in DrxEinstellungen.sys.mjs und hält die Seite auf dem aktuellen Stand.
// Mit „import“ bekäme die Seite eigene Kopien. Gebraucht werden aber die, mit denen der Browser gerade läuft
const hole = name => ChromeUtils.importESModule(`chrome://drx/content/${name}.sys.mjs`);
const { Drx } = hole("Drx"), { DrxRuhe } = hole("DrxRuhe"), { DrxTresor } = hole("DrxTresor"), { GRUENDE, LICHTER } = hole("DrxFarben"), { BILDER } = hole("DrxBilder");
const { DrxEinstellungen: E, BEREICHE } = hole("DrxEinstellungen");

const $ = id => document.getElementById(id);
const win = window.browsingContext.topChromeWindow, browser = window.browsingContext.embedderElement;
const auf = adresse => win.openTrustedLinkIn(adresse, "tab"), geh = bereich => (location.hash = "#" + bereich);
const inhalt = $("inhalt"), suche = $("suche");
let zeilen = []; // was gerade zu sehen ist

/* ── Kleine Helfer ── */

function el(art, klasse, ...kinder) {
  const e = document.createElement(art);
  if (klasse) e.className = klasse;
  e.append(...kinder.filter(k => k !== undefined && k !== null && k !== ""));
  return e;
}
function taste(text, tu, wichtig = false) {
  const t = el("button", wichtig ? "taste wichtig" : "taste", text);
  t.addEventListener("click", tu);
  return t;
}
function zeichen(pfad) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), linie = document.createElementNS(svg.namespaceURI, "path");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  linie.setAttribute("d", pfad);
  svg.append(linie);
  return svg;
}
const HAKEN = "M3 8.5l3.4 3.4L13 5", ACHTUNG = "M8 3.5v5.5M8 11.8v.4", KREISPFEIL = "M3.2 8a4.8 4.8 0 1 0 1.6-3.6M3 2.6v2.9h2.9";
const menge = bytes => (bytes >= 1e9 ? `${(bytes / 1e9).toLocaleString("de", { maximumFractionDigits: 1 })} GB` : `${Math.round(bytes / 1e6)} MB`);
const kopiere = text => Drx.kopiere(text);

let meldeZeit = 0;
function melde(text, knopf, tu) {
  const m = $("meldung");
  m.hidden = true;
  m.replaceChildren(text, ...(knopf ? [taste(knopf, tu)] : []));
  if (knopf) m.lastChild.className = "";
  void m.offsetWidth; // damit die Bewegung neu anfängt
  m.hidden = false;
  clearTimeout(meldeZeit);
  meldeZeit = setTimeout(() => (m.hidden = true), knopf ? 12_000 : 3500);
}

/** Nach einer Änderung: Die Zeile weiß selbst, wie sie sich auffrischt. Manche hängen voneinander ab, also alle. */
async function frisch() {
  for (const z of zeilen) await z.frisch();
}
async function aendere(e, wert) {
  const fehler = await e.setze(wert);
  await frisch();
  if (!fehler && e.neustart) melde("Gilt ab dem nächsten Start.", "Neu starten", () => Drx.neustart());
  return fehler;
}

/* ── Bedienelemente ── */

function schalter(e) {
  const s = el("button", "schalter");
  s.setAttribute("role", "switch");
  s.setAttribute("aria-label", e.titel);
  s.addEventListener("click", () => aendere(e, s.getAttribute("aria-checked") != "true"));
  return { feld: s, frisch: async () => s.setAttribute("aria-checked", String(!!(await e.lies()))), klick: () => s.click() };
}

/** Wenige kurze Möglichkeiten stehen nebeneinander, viele oder lange in einer Liste. */
async function wahl(e) {
  const stellungen = typeof e.stellungen == "function" ? await e.stellungen() : e.stellungen;
  const lang = stellungen.reduce((n, s) => n + s.text.length, 0);
  if (stellungen.length > 5 || lang > 44) {
    const liste = el("select");
    liste.setAttribute("aria-label", e.titel);
    for (const [i, s] of stellungen.entries()) liste.add(new Option(s.text, i));
    liste.addEventListener("change", () => aendere(e, stellungen[liste.value].wert));
    return {
      feld: liste,
      async frisch() {
        const ist = await e.lies();
        liste.selectedIndex = stellungen.findIndex(s => s.wert === ist);
      },
    };
  }
  const reihe = el("div", "auswahl still");
  reihe.setAttribute("role", "radiogroup");
  reihe.setAttribute("aria-label", e.titel);
  for (const s of stellungen) {
    const k = el("button", "", s.text);
    k.setAttribute("role", "radio");
    k.addEventListener("click", () => aendere(e, s.wert));
    reihe.append(k);
  }
  reihe.addEventListener("keydown", ev => {
    const schritt = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!schritt) return;
    ev.preventDefault();
    const knoepfe = [...reihe.children], ziel = knoepfe[(knoepfe.indexOf(document.activeElement) + schritt + knoepfe.length) % knoepfe.length];
    ziel.focus();
    ziel.click();
  });
  return {
    feld: reihe,
    async frisch() {
      const ist = await e.lies();
      let da = null;
      [...reihe.children].forEach((k, i) => {
        const an = stellungen[i].wert === ist;
        k.setAttribute("aria-checked", String(an));
        k.tabIndex = an ? 0 : -1;
        if (an) da = k;
      });
      if (!da) reihe.firstChild.tabIndex = 0;
      const rand = da ? parseFloat(getComputedStyle(da).paddingLeft) : 0;
      reihe.style.setProperty("--von", `${da ? da.offsetLeft + rand : 0}px`);
      reihe.style.setProperty("--breit", da ? (da.offsetWidth - 2 * rand) / 100 : 0);
      if (da?.offsetWidth) requestAnimationFrame(() => reihe.classList.remove("still"));
    },
  };
}

function text(e) {
  const feld = el("input"), fehler = el("p", "fehler");
  feld.type = "text";
  feld.placeholder = e.platzhalter ?? "";
  feld.spellcheck = false;
  feld.setAttribute("aria-label", e.titel);
  let alt = "";
  const nimm = async () => {
    if (feld.value == alt) return;
    fehler.textContent = (await aendere(e, feld.value)) || "";
  };
  feld.addEventListener("change", nimm);
  return {
    feld,
    fehler,
    async frisch() {
      if (document.activeElement != feld) feld.value = alt = (await e.lies()) ?? "";
    },
  };
}

/* ── Zeilen, die mehr können ── */

const EIGEN = {
  farben(e) {
    const bilder = el("div", "bilder"), gruende = el("div", "farben"), lichter = el("div", "farben lichter");
    bilder.setAttribute("role", "radiogroup");
    bilder.setAttribute("aria-label", "Bild");
    for (const { id, name, licht } of [{ id: "", name: "Eigenes Bild" }, ...BILDER]) {
      const k = el("button");
      k.setAttribute("role", "radio");
      k.setAttribute("aria-label", name);
      k.title = name;
      k.dataset.motiv = id; // die Vorschau dazu legt Drx.faerbe() darunter
      if (licht) k.style.setProperty("--f", licht);
      k.addEventListener("click", async () => {
        if (!id && !Drx.bild.datei) return Drx.zeigeTafel(win);
        await Drx.setze("bild", id || true);
        return frisch();
      });
      bilder.append(k);
    }
    const reihe = (wo, liste, name) => {
      wo.setAttribute("role", "radiogroup");
      wo.setAttribute("aria-label", name == "grund" ? "Hintergrund" : "Licht");
      for (const { name: heisst, wert } of liste) {
        const k = el("button", "", heisst);
        k.setAttribute("role", "radio");
        k.style.setProperty("--f", wert);
        k.dataset.wert = wert;
        k.addEventListener("click", async () => {
          await Drx.setze(name, wert);
          frisch();
        });
        wo.append(k);
      }
    };
    reihe(gruende, GRUENDE, "grund");
    reihe(lichter, LICHTER, "licht");
    return {
      ohneTitel: true,
      breit: el("div", "", bilder, gruende, lichter, el("div", "reihe", taste("Eigenes Bild und eigene Farben …", () => Drx.zeigeTafel(win)))),
      frisch() {
        const { an, motiv, datei } = Drx.bild;
        for (const k of bilder.children) k.setAttribute("aria-checked", String(an && k.dataset.motiv == motiv));
        bilder.firstChild.classList.toggle("leer", !datei);
        for (const k of gruende.children) k.setAttribute("aria-checked", String(!an && k.dataset.wert == Drx.grund));
        for (const k of lichter.children) k.setAttribute("aria-checked", String(k.dataset.wert == Drx.licht));
      },
    };
  },

  standard() {
    const hilfe = el("p", "hilfe");
    const knopf = taste("Festlegen", async () => {
      await E.werdeStandard();
      setTimeout(frisch, 1000);
    });
    return {
      hilfe,
      feld: knopf,
      frisch() {
        knopf.hidden = E.istStandard;
        hilfe.textContent = knopf.hidden ? "Links aus Discord und anderen Programmen gehen in Drazyx auf." : "Dann gehen Links aus Discord und anderen Programmen in Drazyx auf.";
      },
    };
  },

  maschine() {
    const name = el("input"), adresse = el("input"), fehler = el("p", "fehler");
    name.type = adresse.type = "text";
    name.placeholder = "Name";
    adresse.placeholder = "https://search.brave.com/search?q=%s";
    adresse.spellcheck = false;
    const dazu = async () => {
      fehler.textContent = await E.neueMaschine(name.value, adresse.value);
      if (fehler.textContent) return;
      melde(`${name.value} ist jetzt deine Suchmaschine.`);
      baue();
    };
    adresse.addEventListener("keydown", ev => ev.key == "Enter" && dazu());
    return { breit: el("div", "", el("div", "reihe", name, adresse, taste("Hinzufügen", dazu)), fehler) };
  },

  check() {
    const liste = el("ul", "punkte");
    return {
      breit: liste,
      ohneTitel: true,
      async frisch() {
        const punkte = await E.check();
        liste.replaceChildren(
          ...punkte.map(p =>
            el("li", p.gut ? "" : "offen", zeichen(p.gut ? HAKEN : ACHTUNG), el("span", "", p.text), p.knopf && taste(p.knopf, async () => {
              if (p.tresor) return DrxTresor.oeffne(browser, p.tresor);
              await p.tu();
              return frisch();
            }))
          )
        );
      },
    };
  },

  hauptpasswort() {
    const knoepfe = el("div", "reihe"), hilfe = el("p", "hilfe");
    return {
      feld: knoepfe,
      hilfe,
      frisch() {
        const da = DrxTresor.geschuetzt;
        hilfe.textContent = da
          ? "Deine Passwörter sind verschlüsselt. Ohne das Hauptpasswort kommt niemand heran."
          : "Verschlüsselt deine gespeicherten Passwörter. Ohne kann sie jeder lesen, der an deinen Rechner kommt.";
        knoepfe.replaceChildren(
          taste(da ? "Ändern" : "Festlegen", () => DrxTresor.oeffne(browser, "schutz"), !da),
          ...(da ? [taste("Jetzt sperren", () => DrxTresor.sperre().then(() => melde("Passwörter sind gesperrt.")))] : [])
        );
      },
    };
  },

  passwortcheck() {
    const ergebnis = el("div", "ergebnis");
    const absatz = (titel, orte) => el("p", "", el("b", "", titel + ": "), orte.slice(0, 40).join(", ") + (orte.length > 40 ? " …" : ""));
    const knopf = taste("Prüfen", async () => {
      knopf.disabled = true;
      const r = await E.pruefePasswoerter();
      knopf.disabled = false;
      if (!r) return;
      const funde = [
        r.geklaut.length && absatz("Diese Seiten hatten ein Datenleck, ändere das Passwort", r.geklaut),
        r.zweifach.length && absatz("Zwei Passwörter für dasselbe Konto, lösch das alte", r.zweifach),
        ...r.doppelt.map(orte => absatz("Dasselbe Passwort bei", orte)),
        r.schwach.length && absatz("Leicht zu erraten bei", r.schwach),
      ].filter(Boolean);
      ergebnis.replaceChildren(...(funde.length ? funde : [el("p", "", r.anzahl ? `Alles gut, deine ${r.anzahl} Passwörter sind stark und keins ist doppelt.` : "Du hast noch keine Passwörter gespeichert.")]));
      if (funde.length) ergebnis.append(el("div", "reihe", taste("Passwörter öffnen", () => auf("about:logins"))));
    });
    return { feld: knopf, breit: ergebnis };
  },

  speicher() {
    const zahl = el("div", "zahl", "…"), hilfe = el("p", "hilfe");
    const zeige = s => {
      zahl.textContent = menge(s.speicher);
      const tabs = s.wach + s.schlaeft;
      hilfe.textContent = `${tabs} ${tabs == 1 ? "Tab" : "Tabs"}, davon ${s.schlaeft} am Schlafen`;
    };
    const knopf = taste("Aufräumen", async () => {
      knopf.disabled = true;
      const { vorher, nachher } = await DrxRuhe.raeumeAuf();
      knopf.disabled = false;
      zeige(nachher);
      melde(nachher.speicher < vorher.speicher ? `${menge(vorher.speicher - nachher.speicher)} sind wieder frei.` : "Da war nichts mehr aufzuräumen.");
    });
    return { ohneTitel: true, links: el("div", "", zahl, hilfe), feld: knopf, frisch: async () => zeige(await DrxRuhe.stand()) };
  },

  ordner() {
    const hilfe = el("p", "hilfe");
    return {
      hilfe,
      feld: taste("Ändern", () => E.waehleOrdner(win).then(frisch)),
      frisch: async () => (hilfe.textContent = await E.downloadOrdner()),
    };
  },

  design() {
    const code = el("div", "code"), feld = el("input"), fehler = el("p", "fehler");
    feld.type = "text";
    feld.placeholder = "Code von jemand anderem einfügen";
    feld.spellcheck = false;
    const nimm = async () => {
      const ok = await E.nimmDesign(feld.value);
      fehler.textContent = ok ? "" : "Das ist kein Design-Code. Er fängt mit Drazyx- an.";
      if (!ok) return;
      feld.value = "";
      frisch();
      melde("Schick! Das Design ist drin.");
    };
    feld.addEventListener("keydown", ev => ev.key == "Enter" && nimm());
    return {
      breit: el("div", "", el("div", "reihe", code, taste("Kopieren", () => {
        kopiere(code.textContent);
        melde("Kopiert.");
      }), feld, taste("Übernehmen", nimm)), fehler),
      frisch: async () => (code.textContent = await E.designCode()),
    };
  },

  sichern() {
    const waehle = async (titel, modus, name) => {
      const w = Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
      w.init(win.browsingContext, titel, modus);
      w.appendFilter("Drazyx-Einstellungen", "*.json");
      if (name) w.defaultString = name;
      const r = await new Promise(fertig => w.open(fertig));
      return r == Ci.nsIFilePicker.returnCancel ? null : w.file.path;
    };
    const fehler = el("p", "fehler"), frage = el("div", "nachfrage");
    const lade = async (datei, alles) => {
      frage.replaceChildren();
      await E.lade(datei, alles);
      await frisch();
      melde("Geladen. Manches gilt erst nach einem Neustart.", "Neu starten", () => Drx.neustart());
    };
    return {
      fehler,
      unten: frage,
      feld: el(
        "div",
        "reihe",
        taste("Sichern", async () => {
          const pfad = await waehle("Einstellungen sichern", Ci.nsIFilePicker.modeSave, "Drazyx-Einstellungen.json");
          if (!pfad) return;
          await IOUtils.writeUTF8(pfad, await E.sichere());
          melde("Gesichert.");
        }),
        taste("Laden", async () => {
          const pfad = await waehle("Einstellungen laden", Ci.nsIFilePicker.modeOpen);
          if (!pfad) return;
          const datei = E.liesDatei(await IOUtils.readUTF8(pfad).catch(() => ""));
          frage.replaceChildren();
          fehler.textContent = datei ? "" : "Das ist keine Datei mit Drazyx-Einstellungen.";
          if (!datei) return;
          if (!datei.schwaecher.length) return lade(datei);
          // Das steckt auch in ehrlichen Dateien. Ist sie aber von jemand anderem, kann es eine Falle sein
          frage.append(
            el("p", "", "Diese Datei macht Drazyx unsicherer. Lade das nur mit, wenn du die Datei selbst gesichert hast:"),
            el("ul", "", ...E.inWorten(datei).map(z => el("li", "", z))),
            el("div", "reihe", taste("Ohne das laden", () => lade(datei), true), taste("Alles laden", () => lade(datei, true)))
          );
          frage.querySelector(".wichtig").focus();
        })
      ),
    };
  },

  alleszurueck() {
    let sicher = 0;
    const knopf = taste("Zurücksetzen", async () => {
      if (Date.now() - sicher > 5000) {
        sicher = Date.now();
        knopf.textContent = "Wirklich? Noch mal klicken";
        setTimeout(() => (knopf.textContent = "Zurücksetzen"), 5000);
        return;
      }
      sicher = 0;
      knopf.textContent = "Zurücksetzen";
      await E.allesZurueck();
      await frisch();
      melde("Alles wieder wie am Anfang.");
    });
    return { feld: knopf };
  },

  ueber() {
    const hilfe = el("p", "hilfe");
    let bereit = false;
    const knopf = taste("", async () => {
      if (bereit) return Drx.neustart();
      knopf.disabled = true;
      hilfe.textContent = "Sieht nach …";
      const { fertig } = await Drx.pflege("--sofort");
      await fertig;
      knopf.disabled = false;
      return frisch();
    });
    const links = el("div", "", el("div", "titel", Drx.angaben), hilfe);
    return {
      ohneTitel: true,
      links,
      feld: knopf,
      async frisch() {
        const s = await Drx.updateStand();
        hilfe.textContent = (s.fehler ?? s.text) + (s.fehler ? "" : ".");
        bereit = !!s.bereit;
        knopf.textContent = bereit ? "Jetzt neu starten" : "Jetzt nachsehen";
        knopf.hidden = !!s.system;
      },
    };
  },
};

/* ── Eine Zeile ── */

async function zeile(e) {
  const teile = e.art == "schalter" ? schalter(e) : e.art == "wahl" ? await wahl(e) : e.art == "text" ? text(e) : e.art == "knopf" ? { feld: e.text && taste(e.text, () => e.tu({ win, browser, auf, geh })) } : EIGEN[e.id](e);
  const hilfe = teile.hilfe ?? (e.hilfe ? el("p", "hilfe", e.hilfe) : null);
  const links = teile.links ?? (teile.ohneTitel ? null : el("div", "text", el("div", "titel", e.titel), hilfe, teile.fehler));
  const zurueck = el("button", "zurueck", zeichen(KREISPFEIL));
  zurueck.title = "Auf den Startwert zurück";
  zurueck.setAttribute("aria-label", `${e.titel}: auf den Startwert zurück`);
  zurueck.addEventListener("click", async () => {
    await E.zurueck(e);
    await frisch();
    if (e.neustart) melde("Gilt ab dem nächsten Start.", "Neu starten", () => Drx.neustart());
  });
  const z = el("div", "zeile" + (e.klein ? " klein" : "") + (teile.breit ? " breit" : ""), links, e.namen.length && !teile.breit ? zurueck : "", teile.feld && el("div", "regler", teile.feld), teile.breit && el("div", "inhalt", teile.breit), teile.unten);
  if (teile.klick) links.addEventListener("click", teile.klick);
  if (e.id == "stufe") {
    // Die Stufe ist die wichtigste Entscheidung auf der Seite, sie bekommt Platz und eine Erklärung
    const erklaerung = el("p", "hilfe");
    teile.feld.classList.add("gross");
    z.replaceChildren(el("div", "inhalt", teile.feld, erklaerung), zurueck);
    const alt = teile.frisch;
    teile.frisch = async () => {
      await alt();
      erklaerung.textContent = e.erklaert[await e.lies()];
    };
  }
  return {
    z,
    async frisch() {
      z.hidden = e.zeigen ? !e.zeigen() : false;
      await teile.frisch?.();
      z.classList.toggle("anders", e.namen.length > 0 && E.geaendert(e));
      zurueck.tabIndex = z.classList.contains("anders") ? 0 : -1;
    },
  };
}

/* ── Ganze Bereiche ── */

let bau = 0;
async function gruppen(liste) {
  const nr = ++bau, neu = [], abschnitte = [];
  for (const { titel, hilfe, inhalt: eintraege, wo } of liste) {
    const abschnitt = el("section", "", wo && el("p", "wo", wo), el("h3", "", titel), hilfe && el("p", "hilfe", hilfe));
    for (const e of eintraege) {
      const z = await zeile(e);
      neu.push(z);
      abschnitt.append(z.z);
    }
    abschnitte.push(abschnitt);
  }
  return nr == bau ? { neu, abschnitte } : null; // inzwischen wurde woanders hingeklickt
}

const hier = () => BEREICHE.find(b => "#" + b.id == location.hash) ?? BEREICHE[0];

async function baue() {
  const worte = suche.value.toLowerCase().split(/\s+/).filter(Boolean), bereich = hier();
  let ueberschrift = bereich.titel, liste = bereich.gruppen;
  if (worte.length) {
    liste = BEREICHE.flatMap(b =>
      b.gruppen.filter(g => !g.ohneSuche).map(g => {
        const treffer = g.inhalt.filter(e => worte.every(w => `${e.titel} ${e.hilfe ?? ""} ${e.auch ?? ""} ${g.titel} ${b.titel}`.toLowerCase().includes(w)));
        return { ...g, hilfe: "", inhalt: treffer, wo: b.titel };
      })
    ).filter(g => g.inhalt.length);
    ueberschrift = liste.length ? `Suche nach „${suche.value.trim()}“` : `Nichts gefunden zu „${suche.value.trim()}“`;
  }
  const da = await gruppen(liste);
  if (!da) return;
  zeilen = da.neu;
  inhalt.replaceChildren(el("h2", "", ueberschrift), ...da.abschnitte);
  document.title = worte.length ? "Einstellungen" : `${bereich.titel} – Einstellungen`;
  for (const a of $("bereiche").children) a.toggleAttribute("aria-current", !worte.length && a.hash == "#" + bereich.id);
  const an = $("bereiche").querySelector("[aria-current]");
  $("bereiche").style.setProperty("--da", an ? 1 : 0);
  if (an) $("bereiche").style.setProperty("--ort", `${an.offsetTop + (an.offsetHeight - 20) / 2}px`);
  await frisch();
}

for (const b of BEREICHE) {
  const a = el("a", "", b.titel);
  a.href = "#" + b.id;
  $("bereiche").append(a);
}
$("bereiche").addEventListener("click", ev => {
  if (!ev.target.closest("a")) return;
  const vorher = location.hash;
  suche.value = "";
  if (ev.target.hash == vorher) baue();
});
window.addEventListener("hashchange", () => {
  suche.value = "";
  window.scrollTo(0, 0);
  baue();
});
suche.addEventListener("input", baue);
suche.addEventListener("keydown", ev => {
  if (ev.key == "Escape" && suche.value) {
    suche.value = "";
    baue();
  }
});
document.addEventListener("keydown", ev => {
  if ((ev.ctrlKey && ev.key == "f") || (ev.key == "/" && !/input|textarea|select/i.test(document.activeElement.tagName))) {
    ev.preventDefault();
    suche.focus();
    suche.select();
  }
});
document.addEventListener("visibilitychange", () => document.hidden || frisch());
window.addEventListener("focus", frisch);

document.documentElement.classList.add("still");
baue().then(() => requestAnimationFrame(() => document.documentElement.classList.remove("still")));
