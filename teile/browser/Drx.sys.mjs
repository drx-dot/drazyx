// Alles, was Drazyx zusätzlich zur Firefox-Engine macht. (Bis Version 2.4 hieß der Browser DRX, daher noch die Namen im Code.)

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import { setInterval, setTimeout } from "resource://gre/modules/Timer.sys.mjs";
import { BILDER } from "chrome://drx/content/DrxBilder.sys.mjs";
import { GRUENDE, LICHTER, ausReglern, istFarbe, passendesLicht, rahmen, schema } from "chrome://drx/content/DrxFarben.sys.mjs";
import { DrxFeedback } from "chrome://drx/content/DrxFeedback.sys.mjs";
import { istHeimnetz } from "chrome://drx/content/DrxKonten.sys.mjs";
import { DrxRandlos } from "chrome://drx/content/DrxRandlos.sys.mjs";
import { DrxRuhe } from "chrome://drx/content/DrxRuhe.sys.mjs";
import { DrxTresor } from "chrome://drx/content/DrxTresor.sys.mjs";
import { DrxWache } from "chrome://drx/content/DrxWache.sys.mjs";
import { DrxWegwerf } from "chrome://drx/content/DrxWegwerf.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",
  AsyncShutdown: "resource://gre/modules/AsyncShutdown.sys.mjs",
  DrxEinstellungen: "chrome://drx/content/DrxEinstellungen.sys.mjs",
  DrxLader: "chrome://drx/content/DrxLader.sys.mjs",
  EnterprisePoliciesManager: "resource://gre/modules/EnterprisePoliciesParent.sys.mjs",
  ExtensionPermissions: "resource://gre/modules/ExtensionPermissions.sys.mjs",
  ExtensionStorageIDB: "resource://gre/modules/ExtensionStorageIDB.sys.mjs",
  MigrationUtils: "moz-src:///browser/components/migration/MigrationUtils.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  SearchService: "moz-src:///toolkit/components/search/SearchService.sys.mjs",
  ShellService: "moz-src:///browser/components/shell/ShellService.sys.mjs",
  Subprocess: "resource://gre/modules/Subprocess.sys.mjs",
});

const WINDOWS = AppConstants.platform == "win";

const LICHT = "drx.licht";
const LICHT_SELBST = "drx.licht.selbst"; // von Hand gewählt? Dann ändert es sich nur mit, wenn man selbst ein Bild anklickt
const GRUND = "drx.grund";
const OHNE_LICHT = "#8f9aa6"; // private Fenster
const BILD = "drx.bild"; // Bild an oder aus
const BILD_MOTIV = "drx.bild.motiv"; // welches von Drazyx, leer heißt: das eigene
const BILD_ABDUNKELN = "drx.bild.abdunkeln"; // für die Bilder von Drazyx
const BILD_TAEGLICH = "drx.bild.taeglich";
const BILD_TAG = "drx.bild.tag"; // an welchem Tag zuletzt gewechselt wurde
const BILD_DATEI = "drx.bild.datei"; // ab hier das eigene Bild
const BILD_VORAB = "drx.bild.vorab";
const BILD_RAHMEN = "drx.bild.rahmen";
const BILD_LICHT = "drx.bild.licht"; // das Licht, das am besten dazu passt
const BILD_DUNKEL = "drx.bild.dunkel";
const LEUCHTEN = "drx.leuchten";
const SCHRIFT = "drx.schrift";
const LEISTE_BREIT = "drx.leiste.breit";
const LEISTE_LINKS = "drx.leiste.links";
const TABS_BREIT = "drx.tabs.breit";
const AUSSEHEN = [LICHT, GRUND, BILD, BILD_MOTIV, BILD_ABDUNKELN, BILD_DATEI, BILD_VORAB, BILD_RAHMEN, BILD_DUNKEL, LEUCHTEN, SCHRIFT, LEISTE_BREIT, LEISTE_LINKS, TABS_BREIT];
const SCHRIFTEN = { system: "system-ui", mono: "monospace" };
const ZEIGT = { wort: true, uhr: false, ziele: true, zaehler: true };
const ZIELE = "drx.ziele";
const EINGERICHTET = "drx.eingerichtet";
const GESEHEN = "drx.gesehen"; // für welche Version „Was ist neu?“ schon da war
const FEGEN = "privacy.sanitize.sanitizeOnShutdown";

const ZIELE_START = [
  { name: "YouTube", url: "https://www.youtube.com/" },
  { name: "Discord", url: "https://discord.com/app" },
  { name: "Twitch", url: "https://www.twitch.tv/" },
  { name: "GitHub", url: "https://github.com/" },
  { name: "Wikipedia", url: "https://de.wikipedia.org/" },
];

// Startpage zeigt Google-Ergebnisse, ohne dass Google erfährt, wer sucht
const MASCHINEN_DAZU = [
  { name: "Startpage", url: "https://www.startpage.com/sp/search?query={searchTerms}", alias: "@startpage" },
  { name: "YouTube", url: "https://www.youtube.com/results?search_query={searchTerms}", alias: "@youtube" },
];
const MASCHINEN_AN = ["DuckDuckGo", "Startpage", "Google", "Wikipedia (de)", "YouTube", "Ecosia"];

const UBLOCK = "uBlock0@raymondhill.net";
const UBLOCK_URL = "https://addons.mozilla.org/firefox/downloads/latest/ublock-origin/latest.xpi";
// Die üblichen Listen plus Deutsch, Cookie-Banner, Phishing und Tracking in Links
const UBLOCK_LISTEN = [
  "user-filters",
  "ublock-filters",
  "ublock-badware",
  "ublock-privacy",
  "ublock-quick-fixes",
  "ublock-unbreak",
  "easylist",
  "easyprivacy",
  "adguard-spyware-url",
  "urlhaus-1",
  "curben-phishing",
  "plowe-0",
  "fanboy-cookiemonster",
  "ublock-cookies-easylist",
  "DEU-0",
];

const seiten = new Set();
let farbblatt = null;
let gegruesst = false;
let zaehler = { zeit: 0, wert: 0 };
let ublockLaeuft = null;
let ublockFehlt = false;
let updateBereit = false;
let updateFehler = "";
let tafelAuf = false; // soll die nächste Startseite mit offenem „Anpassen“ kommen?
let tauschDazu = [];
let symbole = {}; // Adresse vom Schnellzugriff → Bild als data-Adresse
let symboleGelesen = null;

/** Liest eine Einstellung, in der ein Objekt oder eine Liste steckt. */
function gemerkt(name, sonst) {
  try {
    return JSON.parse(Services.prefs.getStringPref(name)) ?? sonst;
  } catch {
    return sonst;
  }
}

export const Drx = {
  /** Ganz am Anfang, noch bevor ein Fenster da ist. */
  vorDemFenster() {
    if (Services.env.get("DRX_HERGABE")) {
      DrxTresor.gibHer();
      return;
    }
    if (!Services.prefs.getIntPref(EINGERICHTET, 0)) {
      Services.prefs.setStringPref("browser.contentblocking.category", "strict");
    }
    this.starterMerken();
    this.richteNachRechner();
    DrxRuhe.richteVideoEin();
    this.tagesbild();
    this.faerbe();
    this.meldeSeite();
    if (Services.prefs.prefHasUserValue("drx.neuertab")) lazy.DrxEinstellungen.neuerTab();
    symboleGelesen = IOUtils.readJSON(this.symbolDatei).then(gelesen => (symbole = gelesen), () => {});
    ChromeUtils.registerWindowActor("DrxPrivat", {
      parent: { esModuleURI: "chrome://drx/content/DrxStartParent.sys.mjs" },
      child: {
        esModuleURI: "chrome://drx/content/DrxStartChild.sys.mjs",
        events: { DrxFrage: { wantUntrusted: true, capture: true } },
      },
      matches: ["about:privatebrowsing*"],
      remoteTypes: ["privilegedabout"],
    });
    ChromeUtils.registerWindowActor("DrxHeimnetz", {
      parent: { esModuleURI: "chrome://drx/content/DrxHeimnetzParent.sys.mjs" },
      child: { esModuleURI: "chrome://drx/content/DrxHeimnetzChild.sys.mjs", events: { DOMDocElementInserted: {} } },
      matches: ["about:httpsonlyerror?*"],
      safeForUntrustedWebProcess: true, // prüft die Adresse selbst und glaubt der Seite nichts
    });
    ChromeUtils.registerWindowActor("DrxWache", {
      parent: { esModuleURI: "chrome://drx/content/DrxWacheParent.sys.mjs" },
      child: {
        esModuleURI: "chrome://drx/content/DrxWacheChild.sys.mjs",
        events: {
          focusin: { capture: true, mozSystemGroup: true },
          ...Object.fromEntries(["keydown", "compositionend", "paste", "drop"].map(was => [was, { capture: true, mozSystemGroup: true, createActor: false }])),
        },
      },
      allFrames: true, // auch in Rahmen, die keine eigene Adresse haben
      safeForUntrustedWebProcess: true, // eine Seite kann damit höchstens selbst eine Warnung auslösen
    });
    DrxWache.meldeFalle();
    DrxRandlos.starte();
    for (const name of AUSSEHEN) Services.prefs.addObserver(name, () => this.faerbe());
  },

  /**
   * Jeder Prozess kostet Speicher, bevor er überhaupt etwas zeigt. Von sich aus nimmt Firefox für dieselbe Webseite bis zu
   * vier. Bei wenig Arbeitsspeicher teilen sich ihre Tabs in Drazyx einen. Verschiedene Webseiten bleiben immer getrennt.
   */
  richteNachRechner() {
    const gb = Services.sysinfo.getProperty("memsize", 0) / 2 ** 30;
    Services.prefs.getDefaultBranch("").setIntPref("dom.ipc.processCount.webIsolated", gb < 12 ? 1 : gb < 24 ? 2 : 4);
  },

  /** Kennt der Rechner nur englische Wörter, wäre jedes deutsche rot unterstrichen. Dann lieber gar nicht prüfen. */
  pruefeWoerterbuch() {
    const da = Cc["@mozilla.org/spellchecker/engine;1"].getService(Ci.mozISpellCheckingEngine).getDictionaryList();
    const sprache = Services.locale.requestedLocale.slice(0, 2);
    if (!da.some(name => name.startsWith(sprache))) Services.prefs.getDefaultBranch("").setIntPref("layout.spellcheckDefault", 0);
  },

  /** about:drazyx sind die Einstellungen von Drazyx, about:drx war früher ihre Adresse. Die Seite gehört zum Browser selbst,
      Webseiten kommen nicht heran. */
  meldeSeite() {
    const seite = Services.io.newURI("chrome://drx/content/einstellungen.html");
    const modul = {
      QueryInterface: ChromeUtils.generateQI(["nsIAboutModule"]),
      newChannel(uri, info) {
        const kanal = Services.io.newChannelFromURIWithLoadInfo(seite, info);
        kanal.originalURI = uri;
        kanal.owner = Services.scriptSecurityManager.getSystemPrincipal();
        return kanal;
      },
      getURIFlags: () => Ci.nsIAboutModule.ALLOW_SCRIPT | Ci.nsIAboutModule.IS_SECURE_CHROME_UI,
      getChromeURI: () => seite,
    };
    for (const [was, id] of [["drazyx", "{5b0c3b1e-6d58-4f0a-9d0e-3f6d1c9a7d21}"], ["drx", "{0b6f1d3a-52c4-4e1b-8f7d-9c2ae6b14f58}"]]) {
      Components.manager
        .QueryInterface(Ci.nsIComponentRegistrar)
        .registerFactory(Components.ID(id), "Drazyx", "@mozilla.org/network/protocol/about;1?what=" + was, {
          createInstance: iid => modul.QueryInterface(iid),
        });
    }
  },

  /** „Als Standardbrowser festlegen“ soll den Befehl drazyx eintragen, nicht das nackte Programm darunter. */
  starterMerken() {
    if (WINDOWS) return;
    const befehl = Services.dirsvc.get("Home", Ci.nsIFile);
    for (const teil of [".local", "bin", "drazyx"]) befehl.append(teil);
    if (!befehl.exists()) return;
    Services.env.set("MOZ_APP_LAUNCHER", befehl.path);
    try {
      Cc["@mozilla.org/browser/shell-service;1"].getService(Ci.nsIShellService);
    } catch (e) {
      console.error("Drazyx: Standardbrowser", e);
    }
    // Wieder leeren, sonst erben es andere Programme, die aus Drazyx heraus starten
    Services.env.set("MOZ_APP_LAUNCHER", "");
  },

  /** Sobald das erste Fenster steht. */
  async erstesFenster() {
    if (Services.env.get("DRX_PRUEFUNG") || Services.env.get("DRX_HERGABE")) return;
    try {
      await this.richteEin();
    } catch (e) {
      console.error("Drazyx: Einrichten", e);
    }
    const werbeblocker = () =>
      this.holeUblock().catch(e => {
        console.error("Drazyx: uBlock Origin", e);
        ublockFehlt = true;
        this.melde();
        setTimeout(werbeblocker, 5 * 60_000);
      });
    werbeblocker();
    if (WINDOWS) {
      // Windows lässt Programme sich nicht selbst als Standard eintragen, nur die Einstellung dafür öffnen
      lazy.ShellService.setDefaultBrowser = () => this.pflege("--standard");
    }
    lazy.AsyncShutdown.profileBeforeChange.addBlocker("Drazyx: Update einsetzen", async () => {
      await this.siehNachUpdate();
      if (updateBereit) await this.pflege("--tauschen", ...tauschDazu);
    });
    DrxTresor.starte(() => this.melde());
    DrxRuhe.starte();
    DrxWache.starte();
    DrxWegwerf.starte();
    this.siehNachUpdate();
    setTimeout(() => lazy.DrxLader.starte(), 2000);
    setTimeout(() => this.pruefeWoerterbuch(), 3000);
    setTimeout(() => (this.umbenannt ? this.pflege() : this.pflegeBald()), 60_000); // steht im Startmenü noch DRX, ändert sich das dabei
    setInterval(() => this.pflegeBald(), 10 * 60_000);
    setInterval(() => this.siehNachUpdate(), 5 * 60_000);
  },

  /* ── Updates ── Die Arbeit macht aktualisieren.py, Drazyx stößt es nur an. */

  get zuhause() {
    return Services.dirsvc.get("GreD", Ci.nsIFile).parent.path;
  },
  /** Wer den Browser schon hatte, als er noch DRX hieß, hat noch den alten Ordner (siehe namen.py). */
  get hiessDrx() {
    return /^drx[ -]browser$/i.test(PathUtils.filename(this.zuhause));
  },

  /** Startet aktualisieren.py und kehrt gleich zurück. „fertig“ erfüllt sich, wenn das Skript durch ist. */
  async pflege(...schalter) {
    const skript = PathUtils.join(this.zuhause, "technik", "aktualisieren.py");
    if (!(await IOUtils.exists(skript))) return {};
    const python = WINDOWS
      ? PathUtils.join(this.zuhause, "python", "pythonw.exe")
      : await lazy.Subprocess.pathSearch("python3");
    const datei = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
    datei.initWithPath(python);
    const lauf = Cc["@mozilla.org/process/util;1"].createInstance(Ci.nsIProcess);
    lauf.init(datei);
    lauf.startHidden = true;
    lauf.noShell = true;
    const befehl = [skript, ...schalter];
    return { fertig: new Promise(fertig => lauf.runwAsync(befehl, befehl.length, { observe: fertig })) };
  },

  /** Das Skript startet nur, wenn es etwas zu tun hat. Läuft gerade ein Spiel, wartet es, aber höchstens einen Tag. */
  async pflegeBald() {
    const faellig = ((await this.lies("stand.json")).naechste ?? 0) * 1000, jetzt = Date.now();
    if (jetzt > faellig + (DrxRuhe.spielt ? 86_400_000 : 0) && !updateBereit) await this.pflege();
  },

  /** Eine Datei aus dem Drazyx-Ordner. Fehlt sie, ist sie leer. */
  lies(name) {
    return IOUtils.readJSON(PathUtils.join(this.zuhause, name)).catch(() => ({}));
  },

  /** Für die Einstellungen: Wie steht es um die Updates? */
  async updateStand() {
    await this.siehNachUpdate();
    if (updateFehler) return { fehler: updateFehler };
    if (updateBereit) return { text: "Ein Update ist fertig und kommt, sobald du Drazyx schließt", bereit: true };
    const quelle = await IOUtils.readUTF8(PathUtils.join(this.zuhause, "quelle")).catch(() => "");
    if (quelle.trim() == "system") return { text: "Updates kommen mit pacman", system: true };
    const stand = await this.lies("stand.json");
    if (stand.fehler) return { text: "Beim letzten Mal kam Drazyx nicht an die Updates heran. Es versucht es bald noch mal" };
    if (!stand.geprueft) return { text: "Updates kommen von allein" };
    const wann = new Date(stand.geprueft * 1000);
    const tag = wann.toDateString() == new Date().toDateString() ? "heute" : wann.toLocaleDateString("de", { day: "numeric", month: "long" });
    return { text: `Updates kommen von allein, zuletzt nachgesehen ${tag} um ${wann.toLocaleTimeString("de", { hour: "2-digit", minute: "2-digit" })}` };
  },

  async siehNachUpdate() {
    const bereit = await IOUtils.exists(PathUtils.join(this.zuhause, "bereit", "drx.json"));
    const { fehler: f } = await this.lies("stand.json");
    // Ein paar Tage ohne Netz sind egal. Aber dauerhaft ohne Updates zu surfen ist gefährlich.
    const fehler = f && Date.now() / 1000 - f.seit > 10 * 86_400 ? "Drazyx bekommt seit Tagen keine Updates mehr. Installier es am besten einmal neu." : "";
    if (bereit != updateBereit || fehler != updateFehler) {
      updateBereit = bereit;
      updateFehler = fehler;
      this.melde();
    }
  },

  /** Drazyx geht zu und mit denselben Tabs wieder auf. Liegt ein Update bereit, kommt es dabei an seinen Platz. */
  neustart() {
    Services.prefs.setBoolPref("browser.sessionstore.resume_session_once", true);
    if (updateBereit) tauschDazu = ["--starten"];
    Services.startup.quit(Ci.nsIAppStartup.eAttemptQuit | (updateBereit ? 0 : Ci.nsIAppStartup.eRestart));
    // Fragt eine Seite „Wirklich verlassen?“ und die Antwort ist nein, bleibt Drazyx offen. Ob es so kam, verrät quit() nicht.
    // Läuft Drazyx nach zwei Minuten noch, soll es beim nächsten normalen Schließen auch zu bleiben.
    setTimeout(() => {
      tauschDazu = [];
      Services.prefs.clearUserPref("browser.sessionstore.resume_session_once");
    }, 120_000);
  },

  /* ── Feedback ── */

  /** Kommt „nein, geht nicht“ zurück, bietet das Fenster an, den Text zu kopieren. */
  schickeFeedback(daten) {
    return DrxFeedback.schicke(this.zuhause, this.angaben, daten);
  },

  /** Steht statt Discord eine Webseite in den Adressen, geht sie mit dem fertigen Text auf. */
  async oeffneFeedback(browser, text) {
    const adresse = (await DrxFeedback.adresse(this.zuhause)).replace("{text}", encodeURIComponent(text));
    return this.oeffne(browser, { text: adresse, direkt: true, neu: true });
  },

  /** Nur das hängt Drazyx an einen Vorschlag an, damit man Fehler nachstellen kann. */
  get angaben() {
    const info = Services.sysinfo;
    let system = "Linux";
    if (WINDOWS) {
      system = info.getProperty("build") >= 22000 ? "Windows 11" : "Windows 10";
    } else {
      try {
        system = info.getProperty("distro") || system;
      } catch {}
    }
    return `Drazyx ${this.version}, Firefox ${Services.appinfo.version}, ${system}`;
  },

  kopiere(text) {
    Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(String(text));
    return true;
  },

  /** DuckDuckGo statt Google, und nur die Suchmaschinen, die man braucht. Das steht in einer eigenen Datei. Geht sie verloren,
      zum Beispiel bei einem Absturz gleich nach dem ersten Start, sieht alles aus wie frisch installiert und kommt noch mal dran. */
  async richteSucheEin() {
    const dienst = lazy.SearchService;
    await dienst.init();
    if ((await dienst.getEngines()).some(m => m.hidden || MASCHINEN_DAZU.some(({ name }) => name == m.name))) return;
    const ddg = dienst.getEngineByName("DuckDuckGo");
    if (!ddg) return;
    for (const m of MASCHINEN_DAZU) await dienst.addUserEngine(m);
    await dienst.setDefault(ddg, dienst.CHANGE_REASON.USER);
    for (const m of await dienst.getVisibleEngines()) {
      if (!MASCHINEN_AN.includes(m.name)) m.hidden = true;
    }
  },

  /** Einmal beim allerersten Start. Danach nur noch, was neue Versionen nachträglich gerade rücken. */
  async richteEin() {
    await this.richteSucheEin();
    const stand = Services.prefs.getIntPref(EINGERICHTET, 0);
    if (stand >= 2) return;
    // Bis Version 1.4 waren die Ausnahmen für kaputte Seiten aus Versehen aus
    Services.prefs.clearUserPref("privacy.trackingprotection.allow_list.baseline.enabled");
    if (stand == 1) {
      Services.prefs.setIntPref(EINGERICHTET, 2);
      return;
    }
    // Die Fritz!Box-Oberfläche läuft ohne HTTPS, da soll nicht jedes Mal eine Warnung kommen
    Services.perms.addFromPrincipal(
      Services.scriptSecurityManager.createContentPrincipalFromOrigin("http://fritz.box"),
      "https-only-load-insecure",
      Ci.nsIHttpsOnlyModePermission.LOAD_INSECURE_ALLOW
    );
    Services.prefs.setIntPref(EINGERICHTET, 2);
    this.gesehen();
  },

  get version() {
    return Services.prefs.getStringPref("drx.version", "?");
  },

  /** Nach einem Update fragt die Startseite einmal, ob man sehen will, was neu ist. Kleine wie von 2.6 auf 2.6.1 bleiben still. */
  get neueVersion() {
    const frisch = !Services.prefs.getIntPref(EINGERICHTET, 0), gross = v => v.split(".", 2).join(".");
    return frisch || gross(Services.prefs.getStringPref(GESEHEN, "")) == gross(this.version) ? "" : this.version;
  },
  /** Kommt das Update von einer Version, die noch DRX hieß? Dann soll niemand denken, da wäre plötzlich ein fremder Browser. */
  get umbenannt() {
    return !!this.neueVersion && Services.vc.compare(Services.prefs.getStringPref(GESEHEN, "0"), "2.5") < 0;
  },
  gesehen(zeigeIn) {
    Services.prefs.setStringPref(GESEHEN, this.version);
    if (zeigeIn) lazy.DrxEinstellungen.oeffne(zeigeIn, "ueber");
    return this.melde();
  },

  /** Werbeblocker holen. Klappt es ohne Netz nicht, kommt alle fünf Minuten der nächste Versuch. */
  holeUblock(nochmal = false) {
    ublockLaeuft ??= (async () => {
      if (!nochmal && Services.prefs.getBoolPref("drx.ublock", false)) return;
      if (!(await lazy.AddonManager.getAddonByID(UBLOCK))) {
        lazy.EnterprisePoliciesManager.prototype.setExtensionPolicies({
          [UBLOCK]: { toOverwrite: { filterLists: UBLOCK_LISTEN } },
        });
        await lazy.ExtensionPermissions.add(UBLOCK, { permissions: ["internal:privateBrowsingAllowed"], origins: [] });
        const paket = await lazy.AddonManager.getInstallForURL(UBLOCK_URL, { telemetryInfo: { source: "drx" } });
        const addon = await paket.install();
        if (addon?.id != UBLOCK) throw new Error("falsches Add-on: " + addon?.id);
      }
      Services.prefs.setBoolPref("drx.ublock", true);
      ublockFehlt = false;
      this.melde();
    })().finally(() => {
      ublockLaeuft = null;
    });
    return ublockLaeuft;
  },

  /* ── Aussehen ── */

  /** Farben und Bild in alle Fenster und Einstellungsseiten bringen, nie in Webseiten. */
  faerbe() {
    const sss = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
    const { prefs } = Services;
    const leuchten = prefs.getBoolPref(LEUCHTEN, true);
    const werte = (grund, licht) =>
      Object.entries({ ...schema(grund), licht, schein: leuchten ? licht : "transparent" })
        .map(([name, wert]) => `--drx-${name}: ${wert} !important;`)
        .join(" ");
    const { an, adresse, eigenes, vorab, farbe, dunkel } = this.bild;
    // Bis das Bild geladen ist, liegt eine winzige Vorschau davon da. So wird es in neuen Tabs nie kurz schwarz
    const foto = an ? `url("${adresse}")${vorab && `, url("data:image/webp;base64,${vorab}")`}` : "none";
    // Private Fenster fahren ohne Licht und immer schwarz, damit man sie sofort erkennt
    const privat = `${werte("#000000", OHNE_LICHT)} --drx-bild: none;`;
    const breit = prefs.getIntPref(LEISTE_BREIT, 780);
    const form = `--drx-schrift: ${SCHRIFTEN[prefs.getStringPref(SCHRIFT, "")] ?? '"Drazyx Saira"'}; --drx-tab: ${prefs.getIntPref(TABS_BREIT, 225)}px;
      --drx-leiste: ${breit ? breit + "px" : "none"}; --drx-luft: ${breit ? "none" : "4px"};
      --drx-leiste-text: ${prefs.getBoolPref(LEISTE_LINKS, false) ? "start" : "center"};`;
    // Ohne about:blank und about:srcdoc: Leere Rahmen gehören der Webseite, die sie öffnet. Sie könnte sonst
    // die Farben auslesen und dich daran wiedererkennen.
    const css = `@-moz-document regexp("(chrome://|about:(?!blank|srcdoc)).*") {
      :root { ${werte(an ? farbe : this.grund, this.licht)} --drx-foto: ${eigenes ? `url("${eigenes}")` : "none"}; --drx-bild: ${foto}; --drx-dunkel: ${dunkel}%; ${form} }
      :root[privatebrowsingmode="temporary"] { ${privat} }
      ${BILDER.map(b => `[data-motiv="${b.id}"] { background-image: url("chrome://drx/content/bilder/${b.id}-klein.avif") !important; }`).join("\n")}
    }
    @-moz-document url-prefix("about:privatebrowsing") {
      :root { ${privat} }
      :root.wegwerf { ${werte(an ? farbe : this.grund, OHNE_LICHT)} }
    }`;
    const neu = Services.io.newURI("data:text/css," + encodeURIComponent(css));
    if (farbblatt?.equals(neu)) return;
    sss.loadAndRegisterSheet(neu, sss.USER_SHEET);
    if (farbblatt) sss.unregisterSheet(farbblatt, sss.USER_SHEET);
    farbblatt = neu;
  },

  farbe(name, sonst) {
    const f = Services.prefs.getStringPref(name, "");
    return istFarbe(f) ? f : sonst;
  },
  get licht() {
    return this.farbe(LICHT, LICHTER[0].wert);
  },
  get grund() {
    return this.farbe(GRUND, GRUENDE[0].wert);
  },
  /** Was gerade hinter der Startseite liegt: eins von Drazyx, das eigene oder keins. */
  get bild() {
    const { prefs } = Services;
    const motiv = BILDER.find(b => b.id == prefs.getStringPref(BILD_MOTIV, ""));
    const datei = /^drx-[a-z0-9]+\.jpg$/.exec(prefs.getStringPref(BILD_DATEI, ""))?.[0] ?? "";
    const vorab = /^[\w+/=]{0,4000}$/.exec(prefs.getStringPref(BILD_VORAB, ""))?.[0] ?? "";
    const eigenes = datei && `moz-newtab-wallpaper://${datei}`;
    return {
      an: !!(motiv || datei) && prefs.getBoolPref(BILD, false),
      motiv: motiv?.id ?? "",
      datei,
      eigenes,
      adresse: motiv ? `chrome://drx/content/bilder/${motiv.id}.avif` : eigenes,
      vorab: motiv ? motiv.vorab : vorab,
      farbe: motiv ? motiv.rahmen : this.farbe(BILD_RAHMEN, GRUENDE[0].wert),
      dunkel: Math.min(85, Math.max(0, motiv ? prefs.getIntPref(BILD_ABDUNKELN, 0) : prefs.getIntPref(BILD_DUNKEL, 35))),
    };
  },

  get lichtSelbst() {
    return Services.prefs.getBoolPref(LICHT_SELBST, Services.prefs.prefHasUserValue(LICHT));
  },

  /** true: das eigene Bild, false: keins, sonst der Name von einem aus bilder/. Die bringen ihr Licht mit. */
  waehleBild(was, mitLicht = true) {
    const { prefs } = Services, motiv = BILDER.find(b => b.id === was);
    if (!motiv && typeof was != "boolean") return;
    prefs.setStringPref(BILD_MOTIV, motiv?.id ?? "");
    prefs.setBoolPref(BILD, !!was);
    if (!motiv) prefs.setBoolPref(BILD_TAEGLICH, false);
    const licht = motiv ? mitLicht && motiv.licht : was && !this.lichtSelbst && this.farbe(BILD_LICHT, "");
    if (!licht) return;
    prefs.setStringPref(LICHT, licht);
    prefs.setBoolPref(LICHT_SELBST, false);
  },

  /** „Jeden Tag ein anderes Bild“: Der erste neue Tab am Tag bringt das nächste. Ein selbst gewähltes Licht bleibt. */
  tagesbild() {
    const { prefs } = Services, heute = new Date().toLocaleDateString("sv");
    if (!prefs.getBoolPref(BILD_TAEGLICH, false) || prefs.getStringPref(BILD_TAG, "") == heute) return;
    prefs.setStringPref(BILD_TAG, heute);
    const jetzt = BILDER.findIndex(b => b.id == this.bild.motiv);
    this.waehleBild(BILDER[(jetzt + 1) % BILDER.length].id, !this.lichtSelbst);
  },

  /** Eigenes Bild von der Startseite ablegen. Es liegt nur im Profil auf diesem Rechner. */
  async nimmBild(daten, { oben, bunt, hell, vorab } = {}) {
    const bytes = Uint8Array.fromBase64(daten);
    if (bytes[0] != 0xff || bytes[1] != 0xd8) return;
    const alt = this.bild.datei;
    const datei = `drx-${Date.now().toString(36)}.jpg`;
    const ordner = PathUtils.join(PathUtils.profileDir, "wallpaper");
    await IOUtils.makeDirectory(ordner);
    await IOUtils.write(PathUtils.join(ordner, datei), bytes);
    if (oben) Services.prefs.setStringPref(BILD_RAHMEN, rahmen(oben));
    Services.prefs.setStringPref(BILD_VORAB, String(vorab ?? ""));
    Services.prefs.setStringPref(BILD_DATEI, datei);
    if (bunt) Services.prefs.setStringPref(BILD_LICHT, passendesLicht(bunt));
    // Je heller das Bild, desto mehr abdunkeln, damit man die Schrift darauf lesen kann
    if (hell > 0) Services.prefs.setIntPref(BILD_DUNKEL, 5 * Math.round(Math.min(70, Math.max(10, 100 - 38 / hell)) / 5));
    this.waehleBild(true);
    if (alt) await IOUtils.remove(PathUtils.join(ordner, alt), { ignoreAbsent: true });
    await this.melde();
  },

  get zeigt() {
    return { ...ZEIGT, ...gemerkt("drx.zeigt") };
  },

  get ziele() {
    const liste = gemerkt(ZIELE);
    return Array.isArray(liste) ? liste : ZIELE_START;
  },

  /* ── Symbole im Schnellzugriff ── */

  get symbolDatei() {
    return PathUtils.join(PathUtils.profileDir, "drx-symbole.json");
  },

  /** Beim Besuch legt Firefox das Symbol einer Seite ab. Hier wird nur dort nachgesehen, nie im Netz. */
  async holeSymbole() {
    const db = await lazy.PlacesUtils.promiseDBConnection();
    const neu = {};
    for (const { url } of this.ziele) {
      try {
        neu[url] = (await this.symbol(url, db)) || symbole[url];
      } catch (e) {
        console.error("Drazyx: Symbol", e);
      }
    }
    if (JSON.stringify(neu) == JSON.stringify(symbole)) return;
    symbole = neu;
    await IOUtils.writeJSON(this.symbolDatei, symbole);
    await this.melde();
  },

  /** Leitet die Seite weiter (discord.com/app), hängt das Symbol an einer anderen Unterseite. */
  async symbol(url, db) {
    const { origin } = new URL(url);
    const andere = await db.executeCached(
      `SELECT page_url FROM moz_pages_w_icons WHERE page_url BETWEEN :a AND :b ORDER BY id DESC LIMIT 1`,
      { a: origin + "/", b: origin + "/\uffff" }
    );
    for (const seite of [url, ...andere.map(z => z.getResultByName("page_url"))]) {
      const symbol = await lazy.PlacesUtils.favicons.getFaviconForPage(Services.io.newURI(seite), 32);
      const daten = symbol?.dataURI?.spec;
      if (daten && daten.length < 120_000) return daten;
    }
    return null;
  },

  /* ── Startseite ── */

  anmelden(seite) {
    seiten.add(seite);
  },
  abmelden(seite) {
    seiten.delete(seite);
  },
  async melde() {
    if (!seiten.size) return;
    const stand = await this.stand();
    for (const s of seiten) s.zeige(stand);
  },

  /** Beim Start zählt jede Millisekunde: Was noch lädt, kommt aus dem Gedächtnis und wird gleich nachgereicht. */
  async stand(neueSeite = false) {
    const feedback = DrxFeedback.kurz(this.zuhause);
    await symboleGelesen;
    const gruss = neueSeite && !gegruesst;
    if (neueSeite) gegruesst = true;
    let maschine = Services.prefs.getStringPref("drx.gemerkt.maschine", "DuckDuckGo");
    let maschinen = [maschine];
    if (lazy.SearchService.isInitialized) {
      maschinen = (await lazy.SearchService.getVisibleEngines()).map(m => m.name);
      maschine = lazy.SearchService.defaultEngine?.name ?? maschine;
      Services.prefs.setStringPref("drx.gemerkt.maschine", maschine);
    } else {
      lazy.SearchService.init().then(() => this.melde());
    }
    const geblockt = Services.prefs.getIntPref("drx.gemerkt.geblockt", 0);
    this.geblockt().then(n => {
      if (n != geblockt) {
        Services.prefs.setIntPref("drx.gemerkt.geblockt", n);
        this.melde();
      }
    });
    if (neueSeite) {
      this.holeSymbole();
      this.tagesbild();
    }
    const { an: bild, motiv, datei, dunkel } = this.bild;
    return {
      licht: this.licht,
      lichter: LICHTER,
      grund: this.grund,
      gruende: GRUENDE,
      eigen: { grund: ausReglern("grund", gemerkt("drx.eigen.grund")), licht: ausReglern("licht", gemerkt("drx.eigen.licht")) },
      bild,
      motiv,
      bilder: BILDER.map(({ id, name, licht }) => ({ id, name, licht })),
      taeglich: Services.prefs.getBoolPref(BILD_TAEGLICH, false),
      bildDa: !!datei,
      dunkel,
      zeigt: this.zeigt,
      maschine,
      maschinen,
      ziele: this.ziele.map(z => ({ ...z, bild: symbole[z.url] })),
      geblockt,
      tresor: DrxTresor.kurz(),
      hinweis: ublockLaeuft
        ? "Werbeblocker wird eingerichtet …"
        : ublockFehlt
          ? "Der Werbeblocker konnte noch nicht laden. Drazyx versucht es gleich wieder."
          : updateFehler,
      update: updateBereit,
      neueVersion: this.neueVersion,
      umbenannt: this.umbenannt,
      angaben: this.angaben,
      feedback: await feedback,
      fegen: Services.prefs.getBoolPref(FEGEN, false),
      gruss,
      ...(neueSeite && tafelAuf && !(tafelAuf = false) && { tafel: true }),
    };
  },

  /** Aus den Einstellungen heraus: Startseite aufmachen, „Anpassen“ ist schon offen. */
  zeigeTafel(win) {
    tafelAuf = true;
    win.openTrustedLinkIn("about:home", "tab");
  },

  /** „still“ heißt: Der Regler wird noch gezogen. Dann nur färben und die Seite in Ruhe lassen. */
  async setze(name, wert, still) {
    switch (name) {
      case "licht":
        if (!istFarbe(wert)) break;
        Services.prefs.setStringPref(LICHT, wert);
        Services.prefs.setBoolPref(LICHT_SELBST, true);
        break;
      case "grund":
        if (istFarbe(wert)) Services.prefs.setStringPref(GRUND, wert);
        this.waehleBild(false);
        break;
      case "eigenesLicht":
      case "eigenerGrund": {
        const art = name == "eigenesLicht" ? "licht" : "grund";
        const { farbe, ...regler } = ausReglern(art, wert);
        Services.prefs.setStringPref(art == "licht" ? LICHT : GRUND, farbe);
        Services.prefs.setStringPref(`drx.eigen.${art}`, JSON.stringify(regler));
        if (art == "grund") this.waehleBild(false);
        else Services.prefs.setBoolPref(LICHT_SELBST, true);
        break;
      }
      case "bild":
        this.waehleBild(wert);
        break;
      case "taeglich":
        Services.prefs.setBoolPref(BILD_TAEGLICH, !!wert);
        // Ist schon eins an, bleibt es für heute. Sonst kommt gleich das erste
        Services.prefs.setStringPref(BILD_TAG, this.bild.an && this.bild.motiv ? new Date().toLocaleDateString("sv") : "");
        this.tagesbild();
        break;
      case "dunkel":
        Services.prefs.setIntPref(this.bild.motiv ? BILD_ABDUNKELN : BILD_DUNKEL, Number(wert) || 0);
        break;
      case "zeigt":
        Services.prefs.setStringPref("drx.zeigt", JSON.stringify(Object.fromEntries(Object.keys(ZEIGT).map(k => [k, !!wert?.[k]]))));
        break;
      case "maschine": {
        const m = lazy.SearchService.getEngineByName(String(wert));
        if (m) await lazy.SearchService.setDefault(m, lazy.SearchService.CHANGE_REASON.USER);
        break;
      }
      case "ziele": {
        const sauber = (Array.isArray(wert) ? wert : [])
          .filter(z => z?.name && URL.canParse(z.url) && /^https?:$/.test(new URL(z.url).protocol))
          .slice(0, 10)
          .map(z => ({ name: String(z.name).slice(0, 24), url: new URL(z.url).href }));
        Services.prefs.setStringPref(ZIELE, JSON.stringify(sauber));
        this.holeSymbole();
        break;
      }
      case "fegen":
        Services.prefs.setBoolPref(FEGEN, !!wert);
        break;
    }
    if (!still) await this.melde();
  },

  /** Verlauf und Lesezeichen durchsuchen. Bleibt komplett auf dem Rechner. */
  async suche(text) {
    const klein = String(text).toLowerCase();
    const woerter = klein.split(/\s+/).filter(Boolean).slice(0, 6);
    if (!woerter.length) return { treffer: [] };
    const db = await lazy.PlacesUtils.promiseDBConnection();
    const werte = {};
    const wo = woerter.map((w, i) => {
      werte["w" + i] = "%" + w.replace(/[\\%_]/g, "\\$&") + "%";
      return `(IFNULL(title,'') LIKE :w${i} ESCAPE '\\' OR url LIKE :w${i} ESCAPE '\\')`;
    });
    const zeilen = await db.executeCached(
      `SELECT url, title, foreign_count FROM moz_places WHERE hidden = 0 AND substr(url, 1, 4) = 'http' AND title NOT NULL AND title <> '' AND ${wo.join(" AND ")}
       ORDER BY frecency DESC LIMIT 5`,
      werte
    );
    const treffer = zeilen.map(z => {
      const url = z.getResultByName("url");
      // Lesezeichen bleiben, auch wenn man sie aus dem Verlauf löscht
      const verlauf = !z.getResultByName("foreign_count");
      return { titel: z.getResultByName("title"), ort: url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), url, verlauf };
    });
    return { treffer, ergaenzung: await this.ergaenze(klein, db), adresse: !!this.alsAdresse(text) };
  },

  /** Ein Vorschlag, den man nicht mehr sehen will: raus aus dem Verlauf. */
  vergiss: url => lazy.PlacesUtils.history.remove(String(url)),

  istHeimnetz,

  /** Getippten Text als Adresse lesen. „node.js“ sieht nur so aus: Die Endung .js gibt es nicht. */
  alsAdresse(text) {
    let uri;
    try {
      uri = Services.uriFixup.getFixupURIInfo(text, Ci.nsIURIFixup.FIXUP_FLAG_FIX_SCHEME_TYPOS).preferredURI;
    } catch {}
    if (uri?.scheme == "about") return uri;
    if (!/^https?$/.test(uri?.scheme)) return null;
    const echt =
      /^https?:/i.test(text) || istHeimnetz(uri.host) || /^[\d.]+$/.test(uri.host) || Services.eTLD.hasKnownPublicSuffixFromHost(uri.host);
    return echt ? uri : null;
  },

  /** „you“ wird zu youtube.com, wenn du da schon öfter warst oder die Seite im Schnellzugriff liegt. */
  async ergaenze(anfang, db) {
    if (!/^[\p{L}\d][\p{L}\d.-]*$/u.test(anfang)) return null;
    const ohneWww = host => host.replace(/^www\./, "");
    const schnell = this.ziele.map(z => new URL(z.url)).find(u => ohneWww(u.host).startsWith(anfang));
    const [zeile] = await db.executeCached(
      `SELECT o.prefix, o.host FROM moz_origins o
       WHERE (o.host BETWEEN :a AND :b OR o.host BETWEEN 'www.' || :a AND 'www.' || :b)
         AND (SELECT SUM(visit_count) + 5 * SUM(foreign_count) FROM moz_places WHERE origin_id = o.id) >= 3
       ORDER BY o.frecency DESC LIMIT 1`,
      { a: anfang, b: anfang + "\uffff" }
    );
    if (zeile) {
      const host = zeile.getResultByName("host");
      return { host: ohneWww(host), url: zeile.getResultByName("prefix") + host + "/" };
    }
    return schnell ? { host: ohneWww(schnell.host), url: schnell.origin + "/" } : null;
  },

  /** Lesezeichen und Verlauf aus Chrome, Edge, Opera und Co. holen. */
  umzug(browser) {
    lazy.MigrationUtils.showMigrationWizard(browser.ownerDocument.defaultView, {
      entrypoint: lazy.MigrationUtils.MIGRATION_ENTRYPOINTS.PREFERENCES,
    });
  },

  async oeffne(browser, { text, direkt, adresse, neu, hinten }) {
    const fenster = browser.ownerDocument.defaultView;
    const wohin = neu ? "tab" : "current";
    const wer = Services.scriptSecurityManager.getSystemPrincipal();
    let ziel = direkt || adresse ? this.alsAdresse(text) : null;
    let daten = null;
    if (!ziel) {
      const anfrage = lazy.SearchService.defaultEngine.getSubmission(text);
      ziel = anfrage.uri;
      daten = anfrage.postData;
    }
    const inBackground = !!hinten && Services.prefs.getBoolPref("browser.tabs.loadInBackground");
    const userContextId = Number(browser.getAttribute("usercontextid")) || 0; // aus einem Wegwerf-Tab heraus bleibt es einer
    fenster.openTrustedLinkIn(ziel.spec, wohin, { postData: daten, triggeringPrincipal: wer, inBackground, userContextId });
  },

  /**
   * Was uBlock Origin und der Trackingschutz bisher gestoppt haben. Beide zählen oft dieselbe
   * Anfrage, deshalb nicht die Summe: Lieber ein paar zu wenig anzeigen als doppelt zählen.
   */
  async geblockt() {
    if (Date.now() - zaehler.zeit < 3000) return zaehler.wert;
    let ublock = 0, schutz = 0;
    try {
      const erweiterung = WebExtensionPolicy.getByID(UBLOCK)?.extension;
      if (erweiterung) {
        const db = await lazy.ExtensionStorageIDB.open(lazy.ExtensionStorageIDB.getStoragePrincipal(erweiterung));
        ublock = (await db.get(["requestStats"])).requestStats?.blockedCount ?? 0;
      }
    } catch (e) {
      console.error("Drazyx: Zähler uBlock", e);
    }
    try {
      const dienst = Cc["@mozilla.org/tracking-db-service;1"].getService(Ci.nsITrackingDBService);
      schutz = (await dienst.sumAllEvents()) || 0;
    } catch (e) {
      console.error("Drazyx: Zähler Trackingschutz", e);
    }
    zaehler = { zeit: Date.now(), wert: Math.max(ublock, schutz) };
    return zaehler.wert;
  },

  /** Selbsttest nach dem Bauen: Wenn die Startseite sich meldet, ist alles heil. */
  pruefungOk() {
    const datei = Services.env.get("DRX_PRUEFUNG");
    if (!datei) return;
    IOUtils.writeUTF8(datei, "ok " + Services.appinfo.version).then(() =>
      Services.startup.quit(Ci.nsIAppStartup.eForceQuit)
    );
  },
};
