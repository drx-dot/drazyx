// Tempo und Speicher: Drazyx räumt hinter sich auf, Tabs, die du lange nicht angesehen hast, schlafen ein, und beim Zocken
// macht sich Drazyx klein.

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import { setInterval, setTimeout } from "resource://gre/modules/Timer.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ctypes: "resource://gre/modules/ctypes.sys.mjs",
  Subprocess: "resource://gre/modules/Subprocess.sys.mjs",
  webrtcUI: "resource:///modules/webrtcUI.sys.mjs",
});

const WINDOWS = AppConstants.platform == "win";
const NACH = "drx.ruhe.nach"; // Minuten, 0 heißt nie
const WACH = "drx.ruhe.wach"; // Seiten, die nie einschlafen
const SPIEL = "drx.spiel";
const SPIEL_AUTO = "drx.spiel.auto";
const SPIEL_KNOPF = "drx.spiel.knopf";
const BILDRATE = "layout.frame_rate";
const BILDRATE_VORHER = "drx.spiel.bildrate";
const VIDEO = "drx.video.schonen";
const OHNE_AV1 = "drx.video.ohneav1"; // Das findet Drazyx selbst heraus

/** Woran man unter Linux laufende Spiele erkennt: Steam, Minecraft mit den üblichen Startern, Lutris, Heroic. */
const SPIELE =
  /\/reaper SteamLaunch AppId=\d|net\.minecraft\.client\.main\.Main|\.KnotClient|prismlauncher\.EntryPoint|genesis\.Genesis|theseus\.MinecraftLaunch|lutris-wrapper|(^|\/)umu-run |(^|\/)gamescope /;

const MINUTE = 60_000;
const GEWACHSEN = 25 * 2 ** 20; // so viel mehr muss ein Prozess seit dem letzten Aufräumen belegen, bis es sich wieder lohnt

const pfade = new Map(); // Prozessnummer → ist ein Spiel
const halbfertig = new WeakMap(); // Tab mit etwas Ungespeichertem → wann wieder nachfragen
const tonZuletzt = new WeakMap(); // Tab → wann er zuletzt zu hören war
const geputzt = new Map(); // Prozessnummer → wie groß er nach dem Aufräumen noch war und ab wann er wieder dran sein darf
const vorrangVorher = new Map(); // Prozessnummer → sein Vorrang vor dem Spielmodus (Windows)
let vonAllein = false; // hat Drazyx den Spielmodus selbst eingeschaltet?
let abgelehnt = false; // von Hand ausgeschaltet, obwohl das Spiel noch läuft
let zuletztVorn = 0; // wann Drazyx zuletzt das Fenster war, in dem man arbeitet
let gefegt = false; // seit dem letzten Mal, dass jemand da war
let zuletztGefegt = 0;
let spielZuletzt = 0; // wann zuletzt ein Spiel zu sehen war
let videoAn = false;

function* fenster() {
  for (const win of Services.wm.getEnumerator("navigator:browser")) if (!win.closed && win.gBrowser) yield win;
}

function hostVon(tab) {
  try {
    return tab.linkedBrowser.currentURI.host.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export const DrxRuhe = {
  /** Einmal, wenn das erste Fenster steht. */
  starte() {
    // Der Spielmodus gilt nur bis zum Schließen. Stand er beim letzten Mal noch an, hier aufräumen
    if (Services.prefs.getBoolPref(SPIEL, false)) this.spielmodus(false);
    zuletztVorn = Date.now();
    setInterval(() => this.sieHin().catch(e => console.error("Drazyx: Ruhe", e)), MINUTE);
    setInterval(() => this.suchSpiel(), 30_000);
    setTimeout(() => this.pruefeVideo(), 10_000);
    Services.prefs.addObserver(SPIEL_KNOPF, () => this.zeigeKnopf());
  },

  /** Einmal in der Minute: Was kann weg? */
  async sieHin() {
    this.pruefeVideo();
    await this.putze();
    this.fegeWennNiemandDaIst();
    await this.schlafeBald();
  },

  /* ── Aufräumen ──
     Was der Start und geschlossene Seiten übrig lassen, räumt die Firefox-Technik erst weg, wenn es eng wird. Allein bei
     uBlock Origin sind das nach dem Start über 100 MB. */

  /** Ist der Tab gerade zu sehen oder zu hören? */
  imBlick(tab) {
    const browser = tab.linkedBrowser;
    return browser.docShellIsActive || tab.soundPlaying || tab.pictureinpicture || this.spieltAb(browser);
  },
  spieltAb: browser => browser.browsingContext?.mediaController?.playbackState == "playing",

  /** Prozesse, in die gerade niemand hineinsieht, räumen auf: einmal, und wieder, wenn sie deutlich gewachsen sind. */
  async putze() {
    const { children } = await ChromeUtils.requestProcInfo();
    const groesse = new Map(children.map(k => [k.pid, k.memory]));
    for (const pid of geputzt.keys()) if (!groesse.has(pid)) geputzt.delete(pid);

    const inRuhe = new Set();
    for (const { gBrowser } of fenster()) {
      for (const tab of gBrowser.tabs) {
        const kontext = tab.linkedPanel && tab.linkedBrowser.browsingContext;
        if (!kontext || !(this.imBlick(tab) || tab.hasAttribute("busy") || Date.now() - tab.lastAccessed < 2 * MINUTE)) continue;
        for (const teil of kontext.getAllBrowsingContextsInSubtree()) inRuhe.add(teil.currentWindowGlobal?.osPid);
      }
    }
    const dran = [];
    for (let i = 0; i < Services.ppmm.childCount; i++) {
      const prozess = Services.ppmm.getChildAt(i), pid = prozess.osPid, alt = geputzt.get(pid);
      if (!groesse.has(pid) || inRuhe.has(pid) || !/^(extension|web)/.test(prozess.remoteType)) continue;
      if (alt && (groesse.get(pid) < alt.rest + GEWACHSEN || Date.now() < alt.ab)) continue;
      prozess.loadProcessScript("chrome://drx/content/putzen.js", false);
      const pause = Math.min(16, 2 * (alt?.pause ?? 1)); // wer ständig nachwächst, kommt immer seltener dran
      geputzt.set(pid, { rest: Infinity, ab: Date.now() + pause * MINUTE, pause });
      dran.push(pid);
    }
    if (!dran.length) return;
    await new Promise(weiter => setTimeout(weiter, 5000));
    const { children: danach } = await ChromeUtils.requestProcInfo();
    for (const k of danach) if (dran.includes(k.pid)) geputzt.get(k.pid).rest = k.memory;
  },

  /**
   * Seit ein paar Minuten sieht niemand hin: Dann darf es gründlicher sein. Der nächste Klick dauert danach einen
   * Wimpernschlag länger, deshalb nur einmal, bis wieder jemand da war. Nach dem Start reicht ein kurzer ruhiger Moment.
   */
  fegeWennNiemandDaIst() {
    const pause = Cc["@mozilla.org/widget/useridleservice;1"].getService(Ci.nsIUserIdleService).idleTime;
    if (Services.focus.activeWindow) zuletztVorn = Date.now();
    const weg = Date.now() - zuletztVorn >= 3 * MINUTE || pause >= 5 * MINUTE;
    if (!weg) gefegt = false;
    if ((weg && !gefegt) || (!zuletztGefegt && pause >= 20_000)) this.fege();
  },

  fege() {
    if (Date.now() - zuletztGefegt < 10 * MINUTE) return;
    // Ein Video soll dabei nicht hängen bleiben
    for (const { gBrowser } of fenster()) {
      if (gBrowser.tabs.some(tab => tab.linkedPanel && (tab.soundPlaying || this.spieltAb(tab.linkedBrowser)))) return;
    }
    gefegt = true;
    zuletztGefegt = Date.now();
    Services.obs.notifyObservers(null, "memory-pressure", "heap-minimize");
  },

  /** Wie viel Arbeitsspeicher im ganzen Rechner noch frei ist, von 0 bis 1. */
  async frei() {
    if (WINDOWS) {
      const { ctypes } = lazy, { uint32_t, uint64_t } = ctypes;
      const Stand = new ctypes.StructType("MEMORYSTATUSEX", [
        { laenge: uint32_t }, { belegt: uint32_t }, { ram: uint64_t }, { ramFrei: uint64_t }, { datei: uint64_t },
        { dateiFrei: uint64_t }, { virtuell: uint64_t }, { virtuellFrei: uint64_t }, { dazu: uint64_t },
      ]);
      const kernel = ctypes.open("kernel32.dll");
      try {
        const frage = kernel.declare("GlobalMemoryStatusEx", ctypes.winapi_abi, ctypes.bool, Stand.ptr);
        const s = Stand();
        s.laenge = Stand.size;
        return frage(s.address()) ? 1 - s.belegt / 100 : 1;
      } finally {
        kernel.close();
      }
    }
    const text = await this.lies("/proc/meminfo");
    const zahl = name => Number(text.match(new RegExp(`^${name}:\\s+(\\d+)`, "m"))?.[1]);
    return zahl("MemAvailable") / zahl("MemTotal") || 1;
  },

  /* ── Schlafende Tabs ── */

  get wach() {
    return Services.prefs.getStringPref(WACH, "").toLowerCase().split(/[\s,;]+/).filter(Boolean);
  },

  /** Alles, was gerade etwas tut oder etwas melden will, bleibt wach. */
  darfSchlafen(tab) {
    const browser = tab.linkedBrowser;
    if (tab.selected || tab.multiselected || tab.closing || tab.pinned || !tab.linkedPanel || tab.undiscardable) return false;
    if (this.imBlick(tab) || tab.hasAttribute("busy")) return false;
    // Musik macht zwischen zwei Liedern kurz Pause, und wer nur eben anhält, will gleich weiterhören
    if (Date.now() - (tonZuletzt.get(tab) ?? 0) < 30 * MINUTE) return false;
    if (!/^https?$/.test(browser.currentURI?.scheme)) return false;
    if (lazy.webrtcUI.browserHasStreams(browser) || browser.browsingContext?.currentWindowGlobal?.hasActivePeerConnections()) return false;
    const host = hostVon(tab);
    if (this.wach.some(w => host == w || host.endsWith("." + w))) return false;
    // Wer Mitteilungen schicken darf, soll das auch können, zum Beispiel Discord oder WhatsApp
    return Services.perms.testPermissionFromPrincipal(browser.contentPrincipal, "desktop-notification") != Ci.nsIPermissionManager.ALLOW_ACTION;
  },

  async schlafe(tab) {
    const { gBrowser } = tab.ownerDocument.defaultView, browser = tab.linkedBrowser;
    // Dieselbe Frage wie beim Schließen, nur ohne Fenster: Hat die Seite etwas, das noch nicht gespeichert ist?
    if (browser.hasBeforeUnload && !(await browser.asyncPermitUnload("dontUnload")).permitUnload) {
      halbfertig.set(tab, Date.now() + 15 * MINUTE);
      return false;
    }
    await gBrowser.prepareDiscardBrowser(tab); // merkt sich Scrollstelle und Eingetipptes
    return this.darfSchlafen(tab) && gBrowser.discardBrowser(tab);
  },

  /** Alle, die seit so vielen Minuten niemand angesehen hat. Gibt zurück, wie viele eingeschlafen sind. */
  async schlafeEin(minuten) {
    const grenze = Date.now() - minuten * MINUTE;
    let zahl = 0;
    for (const { gBrowser } of fenster()) {
      for (const tab of [...gBrowser.tabs]) {
        if (tab.lastAccessed > grenze || halbfertig.get(tab) > Date.now() || !this.darfSchlafen(tab)) continue;
        try {
          if (await this.schlafe(tab)) zahl++;
        } catch (e) {
          console.error("Drazyx: Tab schläft nicht ein", e);
        }
      }
    }
    return zahl;
  },

  /** Wird der Arbeitsspeicher knapp, gehen Tabs früher schlafen, bevor der ganze Rechner zäh wird. */
  async schlafeBald() {
    let nach = Services.prefs.getIntPref(NACH, 30);
    if (nach <= 0) return;
    const frei = await this.frei().catch(() => 1);
    if (frei < 0.1) nach = Math.min(nach, 5);
    else if (frei < 0.2) nach = Math.min(nach, 15);
    await this.schlafeEin(nach);
  },

  /** Für jedes neue Fenster: merken, welche Tabs zu hören waren. */
  hoerZu({ gBrowser }) {
    gBrowser.tabContainer.addEventListener("TabAttrModified", e => {
      if (e.detail.changed.includes("soundplaying")) tonZuletzt.set(e.target, Date.now());
    });
  },

  /* ── Videos ──
     YouTube schickt bis 1080p am liebsten AV1. Das spielen nur neuere Grafikkarten selbst ab, bei allen anderen rechnet der
     Prozessor. Siehe DrxVideoChild. */

  /** Schon vor dem ersten Fenster, mit dem Ergebnis vom letzten Mal. */
  richteVideoEin() {
    const { prefs } = Services, stelleEin = () => {
      const an = prefs.getBoolPref(VIDEO, true) && prefs.getBoolPref(OHNE_AV1, false);
      if (an == videoAn) return;
      videoAn = an;
      if (!an) return void ChromeUtils.unregisterWindowActor("DrxVideo");
      ChromeUtils.registerWindowActor("DrxVideo", {
        child: { esModuleURI: "chrome://drx/content/DrxVideoChild.sys.mjs", events: { DOMWindowCreated: {} } },
        matches: ["*://*.youtube.com/*", "*://*.youtube-nocookie.com/*"],
        allFrames: true,
        safeForUntrustedWebProcess: true, // liest nichts von der Seite und schickt nichts
      });
    };
    for (const name of [VIDEO, OHNE_AV1]) prefs.addObserver(name, stelleEin);
    stelleEin();
  },

  /** Was Grafikkarte und Prozessor abspielen können, zum Beispiel „VP9 SWDEC HWDEC“. Steht erst fest, wenn der Teil für Videos läuft. */
  get formate() {
    return Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo).CodecSupportInfo;
  },
  pruefeVideo() {
    const formate = this.formate, aufKarte = name => new RegExp(`^${name} .*\\bHWDEC\\b`, "m").test(formate);
    if (/^AV1 /m.test(formate)) Services.prefs.setBoolPref(OHNE_AV1, aufKarte("VP9") && !aufKarte("AV1"));
  },
  get nvidia() {
    return /^(0x)?10de$/i.test(Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo).adapterVendorID);
  },
  /** Die Karte kann AV1, aber Windows fehlt die Erweiterung dafür. */
  get av1Fehlt() {
    return /^AV1 .*\bLACK_OF_EXTENSION\b/m.test(this.formate);
  },

  /* ── Speicher ── */

  async stand() {
    const { memory, children } = await ChromeUtils.requestProcInfo();
    let wach = 0, schlaeft = 0;
    for (const { gBrowser } of fenster()) for (const tab of gBrowser.tabs) tab.linkedPanel ? wach++ : schlaeft++;
    return { speicher: children.reduce((n, k) => n + k.memory, memory), wach, schlaeft };
  },

  /** Alle Hintergrund-Tabs schlafen legen und den Speicher ausfegen. */
  async raeumeAuf() {
    const vorher = await this.stand();
    await this.schlafeEin(0);
    const verwalter = Cc["@mozilla.org/memory-reporter-manager;1"].getService(Ci.nsIMemoryReporterManager);
    await new Promise(fertig => verwalter.minimizeMemoryUsage(fertig));
    await new Promise(weiter => setTimeout(weiter, 1500)); // die Prozesse der Tabs brauchen kurz, bis sie weg sind
    return { vorher, nachher: await this.stand() };
  },

  /* ── Spielmodus ── */

  get spielt() {
    return Services.prefs.getBoolPref(SPIEL, false);
  },

  /**
   * Von Hand eingeschaltet macht sich Drazyx so klein wie möglich. Von allein ist er sanfter: Auf dem zweiten Bildschirm
   * läuft vielleicht noch ein Stream, und wer kurz aus dem Spiel springt, will nicht jeden Tab neu laden sehen.
   */
  async spielmodus(an, vonHand = true) {
    if (an == this.spielt && Services.prefs.prefHasUserValue(SPIEL)) return;
    const { prefs } = Services;
    if (vonHand) abgelehnt = !an && vonAllein;
    vonAllein = an && !vonHand;
    if (an) {
      prefs.setBoolPref(SPIEL, true);
      if (vonHand) {
        if (prefs.prefHasUserValue(BILDRATE)) prefs.setIntPref(BILDRATE_VORHER, prefs.getIntPref(BILDRATE));
        prefs.setIntPref(BILDRATE, 30);
      }
    } else {
      prefs.clearUserPref(SPIEL);
      if (prefs.prefHasUserValue(BILDRATE_VORHER)) prefs.setIntPref(BILDRATE, prefs.getIntPref(BILDRATE_VORHER));
      else prefs.clearUserPref(BILDRATE);
      prefs.clearUserPref(BILDRATE_VORHER);
    }
    this.zeigeKnopf();
    if (vonHand || !an) this.vorrang(an).catch(e => console.error("Drazyx: Vorrang", e));
    if (!an) return;
    if (vonHand) {
      await this.raeumeAuf();
    } else {
      await this.schlafeEin(10);
      this.fege();
    }
  },

  /** Beim Zocken bekommt das Spiel den Prozessor zuerst. Danach ist alles wieder wie vorher. */
  async vorrang(zurueckhalten) {
    if (WINDOWS) {
      const { ctypes } = lazy, { winapi_abi, voidptr_t, uint32_t, bool } = ctypes;
      const kernel = ctypes.open("kernel32.dll");
      try {
        const oeffne = kernel.declare("OpenProcess", winapi_abi, voidptr_t, uint32_t, bool, uint32_t);
        const setze = kernel.declare("SetPriorityClass", winapi_abi, bool, voidptr_t, uint32_t);
        const frage = kernel.declare("GetPriorityClass", winapi_abi, uint32_t, voidptr_t);
        const schliesse = kernel.declare("CloseHandle", winapi_abi, bool, voidptr_t);
        const NORMAL = 0x20, NIEDRIGER = 0x4000;
        const { pid, children } = await ChromeUtils.requestProcInfo();
        for (const nummer of zurueckhalten ? [pid, ...children.map(k => k.pid)] : vorrangVorher.keys()) {
          const griff = oeffne(0x1200, false, nummer); // nur die Erlaubnis, nach dem Vorrang zu fragen und ihn zu ändern
          if (griff.isNull()) continue;
          // Tabs im Hintergrund hat die Firefox-Technik selbst schon gebremst. Die bleiben, wie sie sind
          const jetzt = frage(griff);
          if (zurueckhalten && jetzt == NORMAL && setze(griff, NIEDRIGER)) vorrangVorher.set(nummer, jetzt);
          else if (!zurueckhalten && jetzt == NIEDRIGER) setze(griff, vorrangVorher.get(nummer));
          schliesse(griff);
        }
        if (!zurueckhalten) vorrangVorher.clear();
      } finally {
        kernel.close();
      }
      return;
    }
    // Aus dem Startmenü gestartete Programme laufen bei KDE und GNOME in einer eigenen Gruppe. Die lässt sich ohne
    // Admin-Rechte bremsen und wieder freigeben, anders als mit „nice“. Aus dem Terminal gestartet gibt es die Gruppe nicht
    const gruppe = (await this.lies("/proc/self/cgroup")).match(/\/(app-[^/\n]*drx[^/\n]*\.(?:scope|service))\n?$/)?.[1];
    if (!gruppe) return;
    const lauf = await lazy.Subprocess.call({
      command: await lazy.Subprocess.pathSearch("systemctl"),
      arguments: ["--user", "set-property", "--runtime", gruppe, `CPUWeight=${zurueckhalten ? 20 : 100}`],
    });
    await lauf.wait();
  },

  /** Dateien unter /proc sind angeblich leer. Mit einer Obergrenze liest IOUtils trotzdem alles. */
  lies: async pfad => new TextDecoder().decode(await IOUtils.read(pfad, { maxBytes: 65_536 })),

  async suchSpiel() {
    if (!Services.prefs.getBoolPref(SPIEL_AUTO, false)) return;
    if (!this.spielt && Services.focus.activeWindow) return; // wer gerade in Drazyx arbeitet, zockt nicht
    let laeuft = false;
    try {
      laeuft = WINDOWS ? this.vollbildSpiel() : await this.spielProzess();
    } catch (e) {
      console.error("Drazyx: Spiel erkennen", e);
    }
    // Wer nur kurz aus dem Spiel springt, soll nicht jedes Mal umschalten
    if (laeuft) spielZuletzt = Date.now();
    const vorbei = Date.now() - spielZuletzt > 3 * MINUTE;
    if (vorbei) abgelehnt = false;
    if (laeuft && !this.spielt && !abgelehnt) this.spielmodus(true, false);
    else if (vorbei && this.spielt && vonAllein) this.spielmodus(false, false);
  },

  /** Windows sagt selbst, ob gerade etwas den ganzen Bildschirm belegt. */
  vollbildSpiel() {
    // Drazyx selbst im Vollbild, zum Beispiel bei einem Video auf dem anderen Bildschirm, ist kein Spiel
    for (const win of fenster()) if (win.fullScreen) return false;
    const { ctypes } = lazy;
    const shell = ctypes.open("shell32.dll");
    try {
      const frage = shell.declare("SHQueryUserNotificationState", ctypes.winapi_abi, ctypes.long, ctypes.int.ptr);
      const zustand = ctypes.int(0);
      if (frage(zustand.address()) != 0) return false;
      // 3: Vollbild mit 3D, 2: anderes Vollbild
      return zustand.value == 3 || (zustand.value == 2 && !Services.focus.activeWindow);
    } finally {
      shell.close();
    }
  },

  async spielProzess() {
    const da = new Set();
    for (const ordner of await IOUtils.getChildren("/proc")) {
      const nummer = PathUtils.filename(ordner);
      if (!/^\d+$/.test(nummer)) continue;
      da.add(nummer);
      if (pfade.has(nummer)) continue; // jeden Prozess nur einmal ansehen
      let befehl = "";
      try {
        befehl = (await this.lies(PathUtils.join(ordner, "cmdline"))).replaceAll("\0", " ");
      } catch {} // schon wieder weg
      pfade.set(nummer, SPIELE.test(befehl));
    }
    for (const nummer of pfade.keys()) if (!da.has(nummer)) pfade.delete(nummer);
    return [...pfade.values()].some(Boolean);
  },

  /* ── Knopf in der Leiste ── */

  /** Leuchtet, solange der Spielmodus an ist. Sonst ist der Knopf nur da, wenn man ihn haben will. */
  zeigeKnopf() {
    for (const win of fenster()) this.knopfIn(win);
  },
  knopfIn(win) {
    const { document } = win;
    let knopf = document.getElementById("drx-spiel");
    const zeigen = this.spielt || Services.prefs.getBoolPref(SPIEL_KNOPF, false);
    if (!knopf) {
      if (!zeigen) return;
      knopf = document.createXULElement("toolbarbutton");
      knopf.id = "drx-spiel";
      knopf.className = "toolbarbutton-1 chromeclass-toolbar-additional";
      knopf.addEventListener("command", () => this.spielmodus(!this.spielt));
      document.getElementById("PanelUI-button")?.before(knopf);
    }
    knopf.hidden = !zeigen;
    knopf.toggleAttribute("an", this.spielt);
    knopf.setAttribute("tooltiptext", this.spielt ? "Spielmodus ist an. Klick schaltet ihn aus." : "Spielmodus einschalten");
  },

  /** Im Menü rechts oben, gleich unter dem privaten Fenster. */
  menueIn(win) {
    const { document } = win, stelle = "#appMenu-new-private-window-button2";
    const danach = document.querySelector(stelle) ?? document.getElementById("appMenu-viewCache")?.content.querySelector(stelle);
    if (!danach) return;
    const eintrag = document.createXULElement("toolbarbutton");
    eintrag.id = "appMenu-drx-spiel";
    eintrag.className = "subviewbutton";
    eintrag.setAttribute("label", "Spielmodus");
    eintrag.addEventListener("command", () => this.spielmodus(!this.spielt));
    danach.after(eintrag);
    win.PanelUI.panel?.addEventListener("popupshowing", () => {
      eintrag.setAttribute("label", this.spielt ? "Spielmodus ausschalten" : "Spielmodus einschalten");
    });
  },
};
