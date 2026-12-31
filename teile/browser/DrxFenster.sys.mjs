// Bewegung im Fenster: Das Licht unter den Tabs gleitet zum gewählten Tab, und in der
// Adressleiste läuft es von da los, wo man klickt.

import { lichtAusSymbol } from "chrome://drx/content/DrxFarben.sys.mjs";
import { DrxRandlos } from "chrome://drx/content/DrxRandlos.sys.mjs";
import { DrxRuhe } from "chrome://drx/content/DrxRuhe.sys.mjs";
import { DrxWache } from "chrome://drx/content/DrxWache.sys.mjs";
import { DrxWegwerf } from "chrome://drx/content/DrxWegwerf.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, { DrxEinstellungen: "chrome://drx/content/DrxEinstellungen.sys.mjs" });

const SEITENLICHT = "drx.licht.seite";
const LADELICHT = "drx.ladelicht";
const LEUCHTEN = "drx.leuchten";
const lichter = new Map(); // Symbol einer Webseite → ihr Licht
const kurz = symbol => (symbol.length < 2000 ? symbol : symbol.length + symbol.slice(40, 140) + symbol.slice(-100)); // ganze Bilder wären als Schlüssel zu groß

const RAND = 8; // so weit rückt die Linie vom Tab-Rand ein, wie in fenster.css
const VORNE = 34, HINTEN = 19; // Die vordere Kante zieht schneller als die hintere, das Licht streckt sich

/** Ein Schritt einer Feder, die ohne Nachwippen ankommt. Funktioniert auch, wenn sich das Ziel bewegt. */
function feder(kante, ziel, kraft, zeit) {
  const weg = kante.ort - ziel, schwung = kante.tempo + kraft * weg, rest = Math.exp(-kraft * zeit);
  kante.ort = ziel + (weg + schwung * zeit) * rest;
  kante.tempo = (schwung - kraft * (weg + schwung * zeit)) * rest;
}

export const DrxFenster = {
  /** Für jedes neue Fenster, sobald es steht. */
  richteEin(win) {
    this.tabs(win);
    this.adressleiste(win);
    this.einstellungen(win);
    this.wache(win);
    this.seitenlicht(win);
    this.ladelicht(win);
    DrxRuhe.hoerZu(win);
    DrxRuhe.knopfIn(win);
    DrxRuhe.menueIn(win);
    DrxRandlos.richteEin(win);
    DrxWegwerf.hoerZu(win);
  },

  /** „Einstellungen“ öffnet die Seite von Drazyx. Will Firefox zu einer bestimmten Stelle, bleibt es bei seiner Seite.
      „Über Drazyx“ im Hilfe-Menü auch: In dem Fenster von Firefox stünden ein Knopf für Updates, der nichts tut, und die falsche Version. */
  einstellungen(win) {
    const { openPreferences } = win;
    win.openPreferences = (stelle, mehr) => (stelle || mehr ? openPreferences(stelle, mehr) : lazy.DrxEinstellungen.oeffne(win));
    win.openAboutDialog = () => lazy.DrxEinstellungen.oeffne(win, "ueber");
  },

  /** Bei jeder neuen Seite nachsehen, ob sie nachgemacht ist. */
  wache(win) {
    const { LOCATION_CHANGE_SAME_DOCUMENT: GLEICHE, LOCATION_CHANGE_ERROR_PAGE: FEHLER } = Ci.nsIWebProgressListener;
    win.gBrowser?.addTabsProgressListener({
      onLocationChange(browser, fortschritt, _anfrage, uri, art) {
        if (fortschritt.isTopLevel && !(art & (GLEICHE | FEHLER))) DrxWache.seitenwechsel(browser, uri);
      },
    });
  },

  /** Das Licht nimmt die Farbe der Webseite an, in der du bist: YouTube rot, Twitch lila. Die Farbe steckt in ihrem Symbol. */
  seitenlicht(win) {
    const { document, gBrowser } = win;
    if (!gBrowser || document.documentElement.hasAttribute("privatebrowsingmode")) return; // private Fenster haben kein Licht
    const { prefs } = Services, stil = document.body.style;

    /** Symbole sind klein. Auf 24 mal 24 Punkten bleibt von der Farbe genug übrig. */
    const farbeVon = async symbol => {
      const name = kurz(symbol);
      if (lichter.has(name)) return lichter.get(name);
      let farbe = null;
      try {
        const bild = new win.Image(), leinwand = new win.OffscreenCanvas(24, 24).getContext("2d", { willReadFrequently: true });
        bild.src = symbol;
        await bild.decode();
        leinwand.drawImage(bild, 0, 0, 24, 24);
        farbe = lichtAusSymbol(leinwand.getImageData(0, 0, 24, 24).data);
      } catch {} // kaputtes Bild: Dann bleibt es beim eigenen Licht
      if (lichter.size > 300) lichter.delete(lichter.keys().next().value);
      lichter.set(name, farbe);
      return farbe;
    };

    const stelle = farbe => {
      if (!farbe) {
        stil.removeProperty("--drx-licht");
        stil.removeProperty("--drx-schein");
        return;
      }
      stil.setProperty("--drx-licht", farbe);
      if (prefs.getBoolPref(LEUCHTEN, true)) stil.setProperty("--drx-schein", farbe);
      else stil.removeProperty("--drx-schein");
    };

    const pruefe = async () => {
      const tab = gBrowser.selectedTab, browser = tab.linkedBrowser;
      if (!prefs.getBoolPref(SEITENLICHT, true) || !/^https?$/.test(browser.currentURI?.scheme) || DrxWegwerf.ist(tab)) return stelle(null);
      const symbol = tab.getAttribute("image");
      // Beim Laden ist das Symbol kurz weg. Dann bleibt das alte Licht, bis klar ist, ob ein neues kommt
      if (!symbol) return tab.hasAttribute("busy") ? undefined : stelle(null);
      const farbe = await farbeVon(symbol);
      if (tab == gBrowser.selectedTab && symbol == tab.getAttribute("image")) stelle(farbe);
      return undefined;
    };

    gBrowser.tabContainer.addEventListener("TabSelect", pruefe);
    gBrowser.tabContainer.addEventListener("TabAttrModified", e => {
      if (e.target.selected && e.detail.changed.some(was => was == "image" || was == "busy")) pruefe();
    });
    prefs.addObserver(SEITENLICHT, pruefe);
    prefs.addObserver(LEUCHTEN, pruefe);
    win.addEventListener("unload", () => [SEITENLICHT, LEUCHTEN].forEach(name => prefs.removeObserver(name, pruefe)), { once: true });
    pruefe();
  },

  /**
   * Lädt eine Seite, läuft das Licht an der Unterkante der Adressleiste entlang: langsam, solange die Webseite noch nicht
   * geantwortet hat, weiter, sobald etwas ankommt, und am Ende ganz durch. Im randlosen Modus oben am Fensterrand.
   */
  ladelicht(win) {
    const { document, gBrowser } = win, zeile = document.querySelector("#urlbar .urlbar-input-container");
    if (!gBrowser || !zeile) return;
    const { prefs } = Services;
    const [oben, rand] = ["div", "div"].map(art => document.createElement(art));
    oben.className = rand.className = "drx-ladelicht";
    zeile.append(oben);
    win.gNavToolbox.after(rand);

    let warte = 0;
    const stelle = stand => {
      for (const licht of [oben, rand]) {
        if (stand == "wartet") {
          licht.removeAttribute("stand"); // von vorn, und zwar ohne Übergang
          win.getComputedStyle(licht).transform;
        }
        if (stand) licht.setAttribute("stand", stand);
        else licht.removeAttribute("stand");
      }
    };
    const pruefe = gewechselt => {
      const tab = gBrowser.selectedTab, laedt = tab.hasAttribute("busy") && prefs.getBoolPref(LADELICHT, true) && !win.gReduceMotion;
      const jetzt = oben.getAttribute("stand"), an = jetzt == "wartet" || jetzt == "kommt";
      if (laedt) {
        const stand = tab.hasAttribute("progress") ? "kommt" : "wartet";
        if (an && !gewechselt) return stand != jetzt ? stelle(stand) : undefined;
        // Was sofort da ist, braucht keine Anzeige
        win.clearTimeout(warte);
        warte = win.setTimeout(() => {
          stelle("wartet");
          if (tab.hasAttribute("progress")) win.requestAnimationFrame(() => stelle("kommt"));
        }, 150);
        return undefined;
      }
      win.clearTimeout(warte);
      if (gewechselt) return stelle(null);
      return an ? stelle("fertig") : undefined;
    };
    gBrowser.tabContainer.addEventListener("TabSelect", () => pruefe(true));
    gBrowser.tabContainer.addEventListener("TabAttrModified", e => {
      if (e.target.selected && e.detail.changed.some(was => was == "busy" || was == "progress")) pruefe(false);
    });
  },

  tabs(win) {
    const { document, gBrowser } = win;
    const tabs = gBrowser?.tabContainer, leiste = document.getElementById("TabsToolbar");
    if (!tabs || !leiste) return;
    const licht = document.createElement("div");
    licht.id = "drx-licht";
    licht.hidden = true;
    leiste.append(licht);

    const masse = el => win.windowUtils.getBoundsWithoutFlushing(el);
    /** Wo die Linie unter einem Tab liegt. Passen nicht alle Tabs hinein, endet sie am sichtbaren Teil. */
    const linie = tab => {
      const { left, width, bottom } = masse(tab.querySelector(".tab-stack") ?? tab);
      if (width <= 2 * RAND) return null;
      const feld = masse(tabs.arrowScrollbox?.scrollbox ?? tabs), angeheftet = gBrowser.pinnedTabCount > 0;
      const klemme = x => Math.min(feld.right, Math.max(angeheftet ? 0 : feld.left, x));
      return { links: klemme(left + RAND), rechts: klemme(left + width - RAND), breite: width - 2 * RAND, unten: bottom };
    };
    let links = null, rechts = null, zuletzt = 0, beginn = 0, lauf = 0;

    const lande = () => {
      win.cancelAnimationFrame(lauf);
      lauf = 0;
      links = rechts = null;
      licht.hidden = true;
      // Einen Moment ohne Übergang, damit die feste Linie sofort da ist, wo das Licht gerade ankam
      tabs.setAttribute("drx-licht", "da");
      win.requestAnimationFrame(() => win.requestAnimationFrame(() => {
        if (!lauf) tabs.removeAttribute("drx-licht");
      }));
    };

    const male = ({ breite, unten }) => {
      const da = masse(leiste);
      licht.style.width = `${breite}px`;
      licht.style.transform = `translate(${links.ort - da.left}px, ${unten - 3 - da.top}px) scaleX(${(rechts.ort - links.ort) / breite})`;
    };

    const schritt = jetzt => {
      const ziel = linie(gBrowser.selectedTab);
      // Bei einem frisch geöffneten Tab dauert es ein paar Bilder, bis er breit genug ist. So lange wartet das Licht.
      if ((!ziel && jetzt - beginn > 200) || jetzt - beginn > 1200) return lande();
      const zeit = Math.min((jetzt - zuletzt) / 1000, 1 / 30);
      zuletzt = jetzt;
      if (ziel) {
        const nachRechts = ziel.links + ziel.rechts > links.ort + rechts.ort;
        feder(links, ziel.links, nachRechts ? HINTEN : VORNE, zeit);
        feder(rechts, ziel.rechts, nachRechts ? VORNE : HINTEN, zeit);
        if (Math.abs(links.ort - ziel.links) + Math.abs(rechts.ort - ziel.rechts) < 0.5) return lande();
        male(ziel);
      }
      lauf = win.requestAnimationFrame(schritt);
    };

    tabs.addEventListener("TabSelect", e => {
      const vorher = e.detail?.previousTab;
      if (
        !vorher ||
        win.gReduceMotion ||
        document.documentElement.hasAttribute("lwtheme") ||
        tabs.getAttribute("orient") != "horizontal" ||
        !masse(leiste).height
      ) {
        if (lauf) lande();
        return;
      }
      if (!lauf) {
        const start = linie(vorher);
        if (!start) return;
        links = { ort: start.links, tempo: 0 };
        rechts = { ort: start.rechts, tempo: 0 };
        zuletzt = win.performance.now();
        male(start);
        licht.hidden = false;
        lauf = win.requestAnimationFrame(schritt);
      }
      beginn = win.performance.now();
      tabs.setAttribute("drx-licht", "gleitet");
    });
    win.addEventListener("unload", () => win.cancelAnimationFrame(lauf), { once: true });
  },

  adressleiste(win) {
    const leiste = win.document.getElementById("urlbar");
    const zeile = leiste?.querySelector(".urlbar-input-container");
    if (!zeile) return;
    let geklickt = false;
    leiste.addEventListener(
      "mousedown",
      e => {
        if (leiste.hasAttribute("focused")) return;
        const { left, width } = zeile.getBoundingClientRect();
        zeile.style.setProperty("--drx-von", `${Math.min(width, Math.max(0, e.clientX - left))}px`);
        geklickt = true;
      },
      true
    );
    leiste.addEventListener(
      "focus",
      () => {
        if (!geklickt) zeile.style.removeProperty("--drx-von");
        geklickt = false;
      },
      true
    );
  },
};
