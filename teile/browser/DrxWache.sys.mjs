// Warnt vor nachgemachten Seiten, bevor dort ein Passwort landet. Vier Wächter, alle vergleichen nur auf deinem PC:
//   Liste     Rund 43 000 gemeldete Betrugsseiten, vor allem für Discord und Steam. Drazyx holt sie einmal am Tag am Stück.
//             Welche Seiten du besuchst, erfährt dabei niemand.
//   Name      Sieht die Adresse aus wie eine bekannte Marke, ist es aber nicht? Siehe DrxMarken.sys.mjs.
//   Passwort  Tippst du dein Steam-Passwort irgendwo ein, wo nicht Steam ist?
//   Falle     Legt dir eine Seite heimlich einen Befehl in die Zwischenablage? Siehe DrxBefehle.sys.mjs.

import { clearTimeout, setTimeout } from "resource://gre/modules/Timer.sys.mjs";
import { entfalte, gehoertZu, GRATIS, pruefeName } from "chrome://drx/content/DrxMarken.sys.mjs";
import { istHeimnetz } from "chrome://drx/content/DrxKonten.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  DrxRuhe: "chrome://drx/content/DrxRuhe.sys.mjs",
  DrxTresor: "chrome://drx/content/DrxTresor.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  istBefehl: "chrome://drx/content/DrxBefehle.sys.mjs",
  siehtSoAus: "chrome://drx/content/DrxBefehle.sys.mjs",
});

const AN = "drx.wache";
const PASSWORT = "drx.wache.passwort";
const FALLE = "drx.falle";
const QUELLE = "drx.wache.quelle";
const GEHOLT = "drx.wache.geholt"; // wann zuletzt, in Sekunden
const BEKANNT = "drx.wache.bekannt"; // Seiten, bei denen du „Ich kenne die Seite“ gesagt hast
const TAG = 86_400;

const { prefs } = Services;
const an = name => prefs.getBoolPref(name, true);

let liste = null; // Kurzzeichen der gemeldeten Adressen, sortiert
let uhr = 0;
let geheim = null; // Kurzzeichen deiner Passwörter → Marke, nur solange sie entsperrt sind
let salz = "";
let fallenAn = false;
const nurHeute = new Set(); // aus privaten Fenstern, bis Drazyx zugeht
const gewarnt = new WeakMap(); // Tab → Seite, vor der er schon gewarnt wurde
const namen = new Map(); // Adresse → was die Prüfung ihres Namens ergab
const verglichen = new WeakMap(); // Tab → wann er zuletzt getippte Passwörter zum Vergleichen geschickt hat
let lernt = null;
let kopierer = null; // wer zuletzt etwas kopiert hat
let siehtNach = 0;

const datei = () => PathUtils.join(PathUtils.profileDir, "drx-wache.bin");

/** Aus einer Adresse eine Zahl mit 53 Bit machen (cyrb53). So passt die ganze Liste in 350 KB. */
function kurz(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

function steht(host) {
  if (!liste) return false;
  const zahl = kurz(host);
  let links = 0, rechts = liste.length - 1;
  while (links <= rechts) {
    const mitte = (links + rechts) >> 1;
    if (liste[mitte] == zahl) return true;
    if (liste[mitte] < zahl) links = mitte + 1;
    else rechts = mitte - 1;
  }
  return false;
}

/** Zerlegt eine Adresse. null bei Geräten im Heimnetz, bei Nummern und bei allem, was keine Webseite ist. */
function zerlege(host) {
  if (!host || istHeimnetz(host)) return null;
  try {
    return { host, basis: Services.eTLD.getBaseDomainFromHost(host), endung: Services.eTLD.getPublicSuffixFromHost(host) };
  } catch {
    return null;
  }
}
/** Etwas wie „co.uk“: Stünde das auf der Liste, wäre halb England gesperrt. */
const istEndung = name => {
  try {
    return Services.eTLD.getPublicSuffixFromHost(name) == name;
  } catch {
    return false;
  }
};
const hostVon = uri => {
  try {
    return uri && /^https?$/.test(uri.scheme) ? uri.asciiHost.toLowerCase().replace(/\.$/, "") : "";
  } catch {
    return "";
  }
};

/** Wo jeder umsonst eine Adresse bekommt, gilt „Ich kenne die Seite“ nur für die eine. */
const wer = ({ host, basis }) => (GRATIS.has(basis) ? host : basis);

const bekannte = () => prefs.getStringPref(BEKANNT, "").toLowerCase().split(/[\s,]+/).filter(Boolean);

/** Kurzzeichen eines Passworts. Das Salz ist bei jedem Start neu, gespeichert wird davon nichts. */
function zeichenVon(passwort) {
  salz ||= crypto.getRandomValues(new Uint8Array(16)).toHex();
  const summe = Cc["@mozilla.org/security/hash;1"].createInstance(Ci.nsICryptoHash), daten = new TextEncoder().encode(salz + passwort);
  summe.init(summe.SHA256);
  summe.update(daten, daten.length);
  return summe.finish(true);
}

/** Der Text in der Zwischenablage, sonst "". */
function inAblage() {
  const { clipboard } = Services, inhalt = Cc["@mozilla.org/widget/transferable;1"].createInstance(Ci.nsITransferable), wert = {};
  inhalt.init(null);
  inhalt.addDataFlavor("text/plain");
  try {
    clipboard.getData(inhalt, clipboard.kGlobalClipboard);
    inhalt.getTransferData("text/plain", wert);
    return wert.value.QueryInterface(Ci.nsISupportsString).data;
  } catch {
    return "";
  }
}

export const DrxWache = {
  /** Einmal, sobald das erste Fenster steht. */
  async starte() {
    for (const was of ["passwordmgr-storage-changed", "passwordmgr-crypto-login"]) Services.obs.addObserver(() => (geheim = null), was);
    prefs.addObserver(AN, () => this.pflege());
    if (!an(AN)) return;
    await IOUtils.read(datei()).then(b => (liste ??= new Float64Array(b.slice().buffer)), () => {});
    this.pruefeOffene();
    this.pflege(liste ? 90_000 : 5_000);
  },

  /** Klickst du in Discord auf einen Link und Drazyx geht dabei erst auf, ist die Seite schneller da als die Liste. */
  pruefeOffene() {
    for (const { gBrowser } of Services.wm.getEnumerator("navigator:browser")) {
      for (const tab of gBrowser?.tabs ?? []) if (tab.linkedPanel) this.seitenwechsel(tab.linkedBrowser, tab.linkedBrowser.currentURI);
    }
  },

  /** Holt die Liste, wenn sie älter als ein Tag ist. Beim Zocken wartet das. */
  pflege(warte = 0) {
    clearTimeout(uhr);
    if (!an(AN)) {
      liste = null;
      prefs.clearUserPref(GEHOLT);
      return void IOUtils.remove(datei(), { ignoreAbsent: true }).catch(console.error);
    }
    const rest = liste ? prefs.getIntPref(GEHOLT, 0) + TAG - Date.now() / 1000 : 0;
    uhr = setTimeout(async () => {
      if (lazy.DrxRuhe.spielt) return this.pflege(1800_000);
      try {
        await this.hole();
        this.pruefeOffene();
        this.pflege();
      } catch (e) {
        console.warn("Drazyx: Liste mit Betrugsseiten", e);
        this.pflege(liste ? 3600_000 : 600_000);
      }
    }, Math.max(warte, Math.min(rest, TAG) * 1000));
  },

  /** Wer die Liste liefert, soll Drazyx nicht schaden können: Sie darf nicht riesig sein, nicht ewig dauern und keine Seiten sperren,
      die bestimmt in Ordnung sind. Sieht sie falsch aus, bleibt die alte. */
  async hole() {
    const stopp = new AbortController(), frist = setTimeout(() => stopp.abort(), 180_000);
    let namen;
    try {
      const antwort = await fetch(prefs.getStringPref(QUELLE), { credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", signal: stopp.signal });
      if (!antwort.ok) throw new Error("Antwort " + antwort.status);
      const stuecke = [], leser = antwort.body.getReader();
      for (let da = 0, teil; !(teil = await leser.read()).done; stuecke.push(teil.value)) {
        da += teil.value.length;
        if (da > 30_000_000) throw new Error("Die Liste ist viel zu groß");
      }
      namen = JSON.parse(await new Blob(stuecke).text());
    } finally {
      clearTimeout(frist);
      stopp.abort();
    }
    if (!Array.isArray(namen) || namen.length < 1000 || namen.length > 1_000_000) throw new Error("Die Liste sieht falsch aus");
    const zahlen = new Set();
    let unsinn = 0;
    for (const [i, name] of namen.entries()) {
      if (i % 4000 == 3999) await new Promise(weiter => setTimeout(weiter, 0)); // zwischendurch darf der Browser anderes tun
      if (typeof name != "string" || !/^[a-z\d-]+(\.[a-z\d-]+)+$/.test(name) || GRATIS.has(name)) continue;
      if (gehoertZu(name) || istEndung(name)) unsinn++;
      else zahlen.add(kurz(name));
    }
    if (unsinn > 20) throw new Error(`Die Liste würde ${unsinn} echte Seiten sperren`);
    const neu = Float64Array.from(zahlen).sort();
    await IOUtils.write(datei(), new Uint8Array(neu.buffer), { tmpPath: datei() + ".neu" });
    if (!an(AN)) return this.pflege();
    liste = neu;
    prefs.setIntPref(GEHOLT, Math.round(Date.now() / 1000));
    return undefined;
  },

  /** Für die Einstellungen: So viele Betrugsseiten kennt Drazyx gerade. */
  get anzahl() {
    return liste?.length ?? 0;
  },

  /* ── Prüfen ── */

  /** null heißt: nichts Verdächtiges. „sicher“ heißt: gleich warnen, sonst erst, wenn ein Passwort gefragt ist. */
  pruefe(host) {
    const da = an(AN) && zerlege(host);
    if (!da || nurHeute.has(wer(da)) || bekannte().includes(wer(da)) || gehoertZu(da.basis)) return null;
    const teile = host.split("."), ende = entfalte(da.basis);
    const gemeldet = teile.some((_, i) => i < teile.length - 1 && steht(teile.slice(i).join(".")));
    if (!namen.has(host)) {
      if (namen.size > 500) namen.clear();
      namen.set(host, pruefeName(entfalte(host), ende, entfalte(da.endung)));
    }
    const fund = namen.get(host);
    if (!gemeldet && !fund) return null;
    return { ...fund, art: gemeldet ? "liste" : "name", sicher: gemeldet || fund.sicher, adresse: host, host: entfalte(host), ende };
  },

  /** Bei jedem Seitenwechsel im Tab. */
  seitenwechsel(browser, uri) {
    gewarnt.delete(browser);
    const gesperrt = this.vonUblock(uri), fund = this.pruefe(hostVon(gesperrt ?? uri));
    if (!fund || !(fund.sicher || gesperrt)) return;
    browser.stop();
    this.warne(browser, fund);
  },

  /** uBlock kennt manche Betrugsseiten selbst. Seine Sperrseite zeigt aber nur den Filter, und „Fortfahren“ leuchtet am hellsten. */
  vonUblock(uri) {
    if (!uri?.schemeIs("moz-extension") || uri.filePath != "/document-blocked.html") return null;
    try {
      return Services.io.newURI(JSON.parse(new URLSearchParams(uri.query).get("details")).url);
    } catch {
      return null;
    }
  },

  /** Jemand klickt in ein Passwortfeld. Zurück kommt, ob Drazyx auf das getippte Passwort achten soll. */
  passwortfeld(browser, uris) {
    const hosts = [...new Set(uris.map(hostVon))].filter(Boolean);
    const fund = hosts.map(h => this.pruefe(h)).find(Boolean);
    if (fund) {
      this.warne(browser, fund);
      return false;
    }
    return an(PASSWORT) && hosts.some(h => zerlege(h)) && this.lerne().then(bekannt => bekannt.size > 0);
  },

  /**
   * Passwörter, die nur zu einer Marke gehören. Wer eins überall benutzt, bekommt dafür keine Warnung: Die käme sonst auf jeder
   * Seite. Den Hinweis dazu gibt der Passwort-Check. Ist gerade gesperrt, fragt Drazyx dafür nicht nach dem Hauptpasswort.
   */
  lerne() {
    if (geheim) return Promise.resolve(geheim);
    return (lernt ??= this.lerneNeu().finally(() => (lernt = null)));
  },
  async lerneNeu() {
    if (!lazy.DrxTresor.offen) return new Map();
    const gelernt = new Map();
    for (const { origin, password } of await Services.logins.getAllLogins()) {
      if (password.length < 6 || !/^https?:/.test(origin)) continue;
      const da = zerlege(URL.parse(origin)?.hostname), z = zeichenVon(password);
      const marke = (da && gehoertZu(da.basis)) || "";
      gelernt.set(z, gelernt.has(z) && gelernt.get(z) != marke ? "" : marke);
    }
    for (const [z, marke] of gelernt) if (!marke) gelernt.delete(z);
    if (lazy.DrxTresor.offen) geheim = gelernt;
    return gelernt;
  },
  vergissPasswoerter() {
    geheim = null;
  },

  /** Was hier ankommt, ist wirklich getippt (siehe DrxWacheChild). Hätte jemand den Teil in der Webseite übernommen, käme er mit
      Durchprobieren trotzdem nicht weit: Mehr als zwei Vergleiche pro Sekunde macht auf Dauer niemand, der ein Passwort eingibt. */
  async getippt(browser, uris, passwort) {
    const jetzt = Date.now(), vorhin = (verglichen.get(browser) ?? []).filter(zeit => jetzt - zeit < 60_000);
    if (passwort.length > 256 || vorhin.length >= 120) return;
    verglichen.set(browser, [...vorhin, jetzt]);
    const marke = (await this.lerne()).get(zeichenVon(passwort));
    if (!marke) return;
    const fremd = uris.map(hostVon).map(zerlege).find(da => da && gehoertZu(da.basis) != marke && !this.gleicheMarke(da, marke));
    if (!fremd || nurHeute.has(wer(fremd)) || bekannte().includes(wer(fremd))) return;
    this.warne(browser, { art: "passwort", marke, adresse: fremd.host, host: entfalte(fremd.host) });
  },
  /** amazon.fr gehört auch zu Amazon, ohne dass es extra in der Liste steht. */
  gleicheMarke: ({ basis, endung }, marke) =>
    basis.slice(0, -endung.length - 1) == marke.toLowerCase().replace(/[^a-z\d]/g, "") && /^((com?|net|org)\.)?[a-z]{2}$/.test(endung),

  /* ── Untergeschobene Befehle ── */

  /** Ob abgefangen wird, entscheidet schon der Teil in der Webseite. Hier verschwindet der Befehl, und du erfährst davon. */
  meldeFalle() {
    const stelleEin = () => {
      const soll = an(FALLE);
      if (soll == fallenAn) return;
      fallenAn = soll;
      if (!soll) return void ChromeUtils.unregisterWindowActor("DrxFalle");
      ChromeUtils.registerWindowActor("DrxFalle", {
        parent: { esModuleURI: "chrome://drx/content/DrxFalleParent.sys.mjs" },
        child: {
          esModuleURI: "chrome://drx/content/DrxFalleChild.sys.mjs",
          events: { DOMWindowCreated: {}, copy: { mozSystemGroup: true }, cut: { mozSystemGroup: true } },
        },
        allFrames: true, // auch in Rahmen, die keine eigene Adresse haben: Betrüger verstecken den Knopf gern in so einem
        safeForUntrustedWebProcess: true, // eine Seite kann damit höchstens selbst eine Warnung auslösen
      });
    };
    prefs.addObserver(FALLE, stelleEin);
    stelleEin();
  },

  /** Eine Seite kann das tausendmal pro Sekunde auslösen. Gewarnt wird trotzdem nur alle halbe Sekunde. */
  falle(browser, befehl) {
    if (Date.now() - (gewarnt.get(browser)?.zeit ?? 0) < 500) return;
    const adresse = hostVon(browser.currentURI);
    this.warne(browser, { art: "befehl", befehl, adresse, host: entfalte(adresse) });
  },

  /**
   * Eine Seite hat gerade etwas in die Zwischenablage gelegt. Einen Moment später ist es dort angekommen, und Drazyx sieht nach, ob
   * es ein Befehl ist. Nur dann fragt es noch die Seite, ob er dort auch zu lesen ist. Kommt viel auf einmal, reicht einmal nachsehen.
   * Antwortet die Seite nicht, zum Beispiel weil sie sich mit Absicht aufhängt, zählt nur der Befehl.
   */
  siehNach(browser, frage) {
    kopierer = { browser, frage };
    siehtNach ||= setTimeout(async () => {
      siehtNach = 0;
      const { browser: wo, frage: istFalle } = kopierer, befehl = inAblage();
      if (!lazy.siehtSoAus(befehl)) return;
      const keineAntwort = new Promise(weiter => setTimeout(weiter, 1000)).then(() => lazy.istBefehl(befehl));
      if (!(await Promise.race([istFalle(befehl), keineAntwort]).catch(() => lazy.istBefehl(befehl)))) return;
      // Was du seitdem selbst kopiert hast, bleibt
      if (inAblage() == befehl) Services.clipboard.emptyClipboard(Services.clipboard.kGlobalClipboard);
      this.falle(wo, befehl.slice(0, 8000));
    }, 150);
  },

  /* ── Warnen ── */

  /** Eine Seite lädt eine Datei nach der anderen herunter (siehe DrxLader.sys.mjs). */
  flut(browser, host, anzahl, tu) {
    if (Date.now() - (gewarnt.get(browser)?.zeit ?? 0) < 500) return;
    browser.ownerDocument.defaultView.DownloadsPanel?.hidePanel(); // sie läge sonst über der Warnung
    this.warne(browser, { art: "flut", adresse: host, host: entfalte(host), anzahl }, tu);
  },

  warne(browser, fund, tu) {
    const fenster = browser.ownerDocument?.defaultView, seite = browser.currentURI;
    // Vor derselben Seite reicht einmal. Ein Befehl kommt aber mit jedem Klick wieder, und jedes Mal ist er gleich gefährlich
    if (!fenster?.gBrowser || (gewarnt.get(browser)?.wovor == fund.art + fund.host && !/befehl|flut/.test(fund.art))) return;
    gewarnt.set(browser, { wovor: fund.art + fund.host, zeit: Date.now() });
    // Erst wenn Firefox mit dem Seitenwechsel fertig ist, sonst schließt er das Fenster gleich wieder
    setTimeout(() => {
      if (!browser.isConnected || !browser.currentURI.equals(seite)) return;
      fenster.gBrowser.getTabDialogBox(browser).open(
        "chrome://drx/content/wache.html",
        { features: "resizable=no", modalType: Ci.nsIPrompt.MODAL_TYPE_CONTENT, allowDuplicateDialogs: false, hideContent: true },
        { fund, weg: () => this.weg(browser, fund.adresse), kenne: tu?.erlaube ?? (() => this.kenne(browser, fund)), loesche: tu?.loesche }
      )?.closedPromise?.then(tu?.danach);
    }, 0);
  },

  /** Zurück auf die Startseite, und aus dem Verlauf fliegt die Seite auch: Sonst schlägt die Adressleiste sie später vor. */
  weg(browser, host) {
    browser.fixupAndLoadURIString(browser.ownerDocument.defaultView.BROWSER_NEW_TAB_URL, {
      triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
      loadFlags: Ci.nsIWebNavigation.LOAD_FLAGS_REPLACE_HISTORY,
    });
    if (host) lazy.PlacesUtils.history.removeByFilter({ host }).catch(console.error);
  },

  kenne(browser, fund) {
    // „Trotzdem kopieren“ gilt nur für dieses eine Mal
    if (fund.art == "befehl") return void Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(fund.befehl);
    const da = zerlege(fund.adresse);
    if (browser.browsingContext.usePrivateBrowsing) nurHeute.add(wer(da));
    else prefs.setStringPref(BEKANNT, [...bekannte(), wer(da)].slice(-300).join(", "));
    if (fund.sicher && hostVon(browser.currentURI) == fund.adresse) browser.reload();
    return undefined;
  },
};
