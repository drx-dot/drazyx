// Alles, was man in Drazyx einstellen kann. Die Seite about:drazyx baut sich aus dieser Liste.
//
// Eine Einstellung hat einen Titel, oft einen Satz Hilfe und eine Art: schalter, wahl, text, liste, knopf oder eigen.
// lies() und setze() arbeiten direkt auf den Einstellungen der Firefox-Technik, es gibt also keine zweite Buchführung.

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import { Drx } from "chrome://drx/content/Drx.sys.mjs";
import { DrxRandlos } from "chrome://drx/content/DrxRandlos.sys.mjs";
import { DrxRuhe } from "chrome://drx/content/DrxRuhe.sys.mjs";
import { DrxTresor } from "chrome://drx/content/DrxTresor.sys.mjs";
import { DrxWache } from "chrome://drx/content/DrxWache.sys.mjs";
import { DrxWegwerf } from "chrome://drx/content/DrxWegwerf.sys.mjs";
import { BILDER } from "chrome://drx/content/DrxBilder.sys.mjs";
import { istFarbe } from "chrome://drx/content/DrxFarben.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AboutNewTab: "resource:///modules/AboutNewTab.sys.mjs",
  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",
  DoHController: "moz-src:///toolkit/components/doh/DoHController.sys.mjs",
  Downloads: "resource://gre/modules/Downloads.sys.mjs",
  FileUtils: "resource://gre/modules/FileUtils.sys.mjs",
  LoginBreaches: "moz-src:///browser/components/aboutlogins/LoginBreaches.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  SearchService: "moz-src:///toolkit/components/search/SearchService.sys.mjs",
  ShellService: "moz-src:///browser/components/shell/ShellService.sys.mjs",
});

const { prefs } = Services;
const WINDOWS = AppConstants.platform == "win";

/* ── Einstellungen lesen und schreiben, egal ob Ja/Nein, Zahl oder Text ── */

function hol(name) {
  switch (prefs.getPrefType(name)) {
    case prefs.PREF_BOOL:
      return prefs.getBoolPref(name);
    case prefs.PREF_INT:
      return prefs.getIntPref(name);
    case prefs.PREF_STRING:
      return prefs.getStringPref(name);
  }
  return undefined;
}

/** null heißt: zurück auf den Startwert. */
function leg(name, wert) {
  if (wert === null || wert === undefined) prefs.clearUserPref(name);
  else if (typeof wert == "boolean") prefs.setBoolPref(name, wert);
  else if (typeof wert == "number") prefs.setIntPref(name, wert);
  else prefs.setStringPref(name, wert);
}

function startwert(name) {
  const vorgabe = prefs.getDefaultBranch("");
  try {
    switch (vorgabe.getPrefType(name)) {
      case prefs.PREF_BOOL:
        return vorgabe.getBoolPref(name);
      case prefs.PREF_INT:
        return vorgabe.getIntPref(name);
      case prefs.PREF_STRING:
        return vorgabe.getStringPref(name);
    }
  } catch {}
  return undefined;
}

/* ── Bausteine für die Liste ── */

/** Welche Werte eine Einstellung annehmen kann. Etwas anderes nimmt lade() nicht aus einer Datei an. */
const MOEGLICH = { "network.trr.mode": [5] };
const moeglich = (name, werte) => (MOEGLICH[name] = [...(MOEGLICH[name] ?? []), ...werte]);

/** Ein Schalter. „namen“ ist eine Einstellung oder mehrere, die zusammen geschaltet werden. „sonst“ gilt, solange es sie noch nicht gibt. */
function schalter(titel, hilfe, namen, { an = true, aus = !an, sonst = aus, ...mehr } = {}) {
  const alle = [namen].flat();
  for (const n of alle) moeglich(n, [an, aus]);
  return {
    art: "schalter",
    titel,
    hilfe,
    namen: alle,
    lies: () => alle.every(n => (hol(n) ?? sonst) === an),
    setze: wert => alle.forEach(n => leg(n, wert ? an : aus)),
    ...mehr,
  };
}

/** Eine Auswahl. Jede Möglichkeit ist [Wert, Name] oder [Wert, Name, { Einstellung: Wert, … }]. */
function wahl(titel, hilfe, name, stellungen, mehr = {}) {
  if (name) {
    moeglich(name, stellungen.map(s => s[0]));
    return {
      art: "wahl",
      titel,
      hilfe,
      namen: [name],
      stellungen: stellungen.map(([wert, text]) => ({ wert, text })),
      lies: () => hol(name) ?? stellungen[0][0],
      setze: wert => leg(name, wert),
      ...mehr,
    };
  }
  const namen = [...new Set(stellungen.flatMap(s => Object.keys(s[2])))];
  for (const [n, wert] of stellungen.flatMap(s => Object.entries(s[2]))) moeglich(n, [wert]);
  return {
    art: "wahl",
    titel,
    hilfe,
    namen,
    stellungen: stellungen.map(([wert, text]) => ({ wert, text })),
    // Passt keine Möglichkeit genau, hat jemand einzeln etwas geändert
    lies: () => stellungen.find(([, , werte]) => namen.every(n => hol(n) === (werte[n] ?? startwert(n))))?.[0] ?? "eigen",
    setze: wert => {
      const werte = stellungen.find(s => s[0] === wert)?.[2];
      if (werte) for (const n of namen) leg(n, werte[n] ?? null);
    },
    ...mehr,
  };
}

/** Seiten, bei denen du einer Warnung widersprochen hast. Leer zeigt die Seite das Feld gar nicht. */
const liste = (titel, name, nurWenn) => ({
  art: "text",
  titel,
  platzhalter: "",
  namen: [name],
  zeigen: () => hol(nurWenn) && !!hol(name),
  lies: () => hol(name),
  setze: wert => leg(name, wert.toLowerCase().split(/[\s,]+/).filter(Boolean).join(", ") || null),
});

const knopf = (titel, hilfe, text, tu, mehr = {}) => ({ art: "knopf", titel, hilfe, text, tu, namen: [], ...mehr });

/* ── Sicherheitsstufen ── */

const STRENG = {
  "signon.autofillForms": false,
  "browser.formfill.enable": false,
  "security.tls.enable_0rtt_data": false,
  "security.ssl.require_safe_negotiation": true,
  "security.cert_pinning.enforcement_level": 2,
  "dom.security.https_only_mode_send_http_background_request": false,
  "network.IDN_show_punycode": true,
  "media.peerconnection.ice.no_host": true,
  "extensions.formautofill.creditCards.enabled": false,
};
const FESTUNG = {
  ...STRENG,
  "privacy.resistFingerprinting": true,
  "javascript.options.ion": false,
  "javascript.options.baselinejit": false,
  "javascript.options.wasm": false,
  "webgl.disabled": true,
  "media.peerconnection.enabled": false,
  "gfx.font_rendering.graphite.enabled": false,
  "gfx.font_rendering.opentype_svg.enabled": false,
  "permissions.default.geo": 2,
  "permissions.default.camera": 2,
  "permissions.default.microphone": 2,
  "permissions.default.desktop-notification": 2,
  "privacy.sanitize.sanitizeOnShutdown": true,
};

/* ── DNS ── */

const DNS = {
  auto: { text: "Automatisch (Quad9, außer dein Heimnetz filtert selbst)" },
  quad9: { text: "Quad9, sperrt gefährliche Seiten", uri: "https://dns.quad9.net/dns-query" },
  adguard: { text: "AdGuard, sperrt Werbung und Tracker", uri: "https://dns.adguard-dns.com/dns-query" },
  mullvad: { text: "Mullvad, ohne Filter", uri: "https://dns.mullvad.net/dns-query" },
  cloudflare: { text: "Cloudflare, ohne Filter", uri: "https://mozilla.cloudflare-dns.com/dns-query" },
  eigen: { text: "Eigene Adresse" },
  aus: { text: "Aus, dein Router macht das" },
};
const dns = {
  lies() {
    const mode = hol("network.trr.mode");
    if (mode == 5) return "aus";
    if (!prefs.prefHasUserValue("network.trr.mode")) return "auto";
    const uri = hol("network.trr.uri");
    return Object.keys(DNS).find(k => DNS[k].uri == uri) ?? "eigen";
  },
  async setze(wert) {
    const nur = hol("network.trr.mode") == 3;
    if (wert == "auto") {
      leg("network.trr.mode", null);
      leg("network.trr.uri", null);
      leg("doh-rollout.disable-heuristics", null);
      await lazy.DoHController.reset?.();
    } else if (wert == "aus") {
      leg("network.trr.mode", 5);
      leg("network.trr.uri", null);
    } else {
      leg("network.trr.uri", DNS[wert]?.uri ?? (hol("network.trr.uri") || DNS.quad9.uri));
      leg("network.trr.mode", nur ? 3 : 2);
    }
  },
};

/* ── Größe von allem ── */

const GROESSE = "drx.groesse";
const PIXEL = "layout.css.devPixelsPerPx";
const GROESSEN = [80, 90, 100, 110, 125, 150, 175];

function setzeGroesse(prozent) {
  // Bei 100 % gilt, was das System vorgibt. Sonst von dort aus rechnen, sonst wäre auf scharfen Bildschirmen alles winzig
  const jetzt = Services.wm.getMostRecentWindow("navigator:browser")?.devicePixelRatio ?? 1;
  const system = prefs.prefHasUserValue(PIXEL) ? parseFloat(hol(PIXEL)) / ((hol(GROESSE) ?? 100) / 100) : jetzt;
  if (prozent == 100) {
    leg(PIXEL, null);
    leg(GROESSE, null);
  } else {
    leg(GROESSE, prozent);
    leg(PIXEL, String(Math.round(system * prozent) / 100));
  }
}

/* ── Tabs oben oder an der Seite ── */

const tabsSeite = {
  lies: () => (hol("sidebar.verticalTabs") ? "seite" : "oben"),
  setze(wert) {
    if (wert == "seite") {
      leg("sidebar.revamp", true);
      leg("sidebar.verticalTabs", true);
    } else {
      leg("sidebar.verticalTabs", false);
      leg("sidebar.visibility", "hide-on-close");
    }
    // Die schmale Leiste mit den Symbolen kam mit den Tabs an die Seite. Ohne die Tabs soll sie auch wieder weg
    if (wert == "seite") return;
    for (const win of Services.wm.getEnumerator("navigator:browser")) {
      win.setTimeout(() => {
        win.SidebarController?.hide?.();
        if (win.SidebarController?._state) win.SidebarController._state.userLauncherVisible = false;
      }, 400);
    }
  },
};

/* ── Neuer Tab ── */

const NEUER_TAB = "drx.neuertab";
const LEER = "chrome://browser/content/blanktab.html";

/** Beim Start und nach jeder Änderung: Was geht in neuen Tabs auf? */
function neuerTab() {
  const wert = prefs.getStringPref(NEUER_TAB, "");
  if (wert == "leer") lazy.AboutNewTab.newTabURL = LEER;
  else if (/^https?:/.test(wert)) lazy.AboutNewTab.newTabURL = wert;
  else lazy.AboutNewTab.resetNewTabURL();
}

/** Aus „drx.de“ wird „https://drx.de/“. Alles, was keine Webadresse ist, fällt weg. */
function alsUrl(text) {
  const uri = Drx.alsAdresse(String(text).trim());
  return uri && /^https?$/.test(uri.scheme) ? uri.spec : "";
}

/* ── Angemeldet bleiben, obwohl beim Schließen alles gelöscht wird ── */

const BLEIBT = "drx.bleibt";
const bleibt = {
  hosts: () => prefs.getStringPref(BLEIBT, "").split(", ").filter(Boolean),

  /** Für die Technik darunter ist das ein Recht der Webseite, so wie Kamera oder Standort. */
  gib(ja) {
    for (const host of this.hosts()) {
      const wer = Services.scriptSecurityManager.createContentPrincipalFromOrigin("https://" + host);
      if (ja) Services.perms.addFromPrincipal(wer, "persist-data-on-shutdown", Services.perms.ALLOW_ACTION);
      else Services.perms.removeFromPrincipal(wer, "persist-data-on-shutdown");
    }
  },

  setze(text) {
    const worte = String(text).split(/[\s,;]+/).filter(Boolean), urls = worte.map(alsUrl);
    const falsch = worte.find((_, i) => !urls[i]);
    if (falsch) return `„${falsch}“ ist keine Webadresse.`;
    this.gib(false);
    leg(BLEIBT, [...new Set(urls.map(u => new URL(u).host.replace(/^www\./, "")))].join(", ") || null);
    this.gib(true);
    return "";
  },
};

const ublock = () => lazy.AddonManager.getAddonByID("uBlock0@raymondhill.net");

/* ── Die Liste ── */

const NEUSTART = { neustart: true };
const FRAGEN = [
  [0, "Fragen"],
  [2, "Nie"],
];

export const BEREICHE = [
  {
    id: "aussehen",
    titel: "Aussehen",
    gruppen: [
      {
        titel: "Startseite und Farben",
        inhalt: [
          { id: "farben", art: "eigen", titel: "Bild, Farbe und Licht", auch: "Hintergrund Wallpaper Foto", namen: [] },
          { ...schalter("Jeden Tag ein anderes Bild", "", "drx.bild.taeglich"), setze: wert => Drx.setze("taeglich", wert) },
        ],
      },
      {
        titel: "Look",
        inhalt: [
          wahl("Schrift", "", "drx.schrift", [["drx", "Drazyx"], ["system", "Vom System"], ["mono", "Schreibmaschine"]]),
          schalter("Licht in der Farbe der Webseite", "Auf YouTube leuchtet Drazyx rot, auf Twitch lila. Aus heißt: überall dein eigenes Licht.", "drx.licht.seite"),
          schalter("Licht läuft beim Laden mit", "An der Unterkante der Adressleiste siehst du, wie weit eine Seite ist.", "drx.ladelicht"),
          schalter("Leuchten", "Der Schein um Linien und Schalter.", "drx.leuchten"),
          schalter("Bewegung", "Gleitende Lichter und weiche Übergänge.", "ui.prefersReducedMotion", { an: 0, aus: 1, sonst: 0 }),
          wahl("Größe von allem", "Macht das Fenster und alle Webseiten größer oder kleiner.", null, GROESSEN.map(p => [p, `${p} %`, {}]), {
            lies: () => hol(GROESSE) ?? 100,
            setze: setzeGroesse,
            namen: [GROESSE, PIXEL],
            anfang: 100,
          }),
        ],
      },
      {
        titel: "Fenster",
        inhalt: [
          schalter("Randlos", "Die Webseite füllt das ganze Fenster. Die Leisten kommen, sobald du mit der Maus an den oberen Rand gehst. Tasten: Strg+F11.", "drx.randlos"),
          wahl("Tabs", "", null, [["oben", "Oben", {}], ["seite", "An der Seite", {}]], { ...tabsSeite, namen: ["sidebar.verticalTabs"], anfang: "oben" }),
          wahl("Breite der Tabs", "", "drx.tabs.breit", [[150, "Schmal"], [225, "Normal"], [340, "Breit"]], { zeigen: () => !hol("sidebar.verticalTabs") }),
          wahl("Adressleiste", "", "drx.leiste.breit", [[520, "Schmal"], [780, "Normal"], [0, "Ganz breit"]]),
          schalter("Adresse steht links", "Sonst in der Mitte.", "drx.leiste.links"),
          wahl("Platz in den Leisten", "Kompakt lässt mehr Platz für die Webseite.", "browser.uidensity", [[1, "Kompakt"], [0, "Normal"], [2, "Luftig"]]),
          wahl("Lesezeichenleiste", "", "browser.toolbars.bookmarks.visibility", [["never", "Aus"], ["newtab", "Nur neuer Tab"], ["always", "Immer"]]),
          schalter("Scrollleisten nur beim Scrollen", "Sonst sind sie immer zu sehen.", WINDOWS ? "widget.windows.overlay-scrollbars.enabled" : "widget.gtk.overlay-scrollbars.enabled", NEUSTART),
          schalter("Titelleiste vom System", "Für Fensterverwaltungen, die ihre eigene Leiste zeigen sollen.", "browser.tabs.inTitlebar", { an: 0, aus: 1 }),
          knopf("Knöpfe umräumen", "Leisten mit der Maus zusammenstellen.", "Umräumen", ({ win }) => win.gCustomizeMode.enter()),
        ],
      },
      {
        titel: "Webseiten",
        inhalt: [
          wahl("Webseiten zeigen", "Dunkel sind nur Seiten, die selbst einen dunklen Look haben.", "layout.css.prefers-color-scheme.content-override", [[2, "Dunkel"], [1, "Hell"]]),
        ],
      },
    ],
  },
  {
    id: "start",
    titel: "Startseite und Tabs",
    gruppen: [
      {
        titel: "Startseite",
        inhalt: [
          ...[
            ["wort", "Schriftzug"],
            ["uhr", "Uhr und Datum"],
            ["ziele", "Schnellzugriff"],
            ["zaehler", "Zähler für blockierte Werbung"],
          ].map(([name, titel]) => ({
            art: "schalter",
            titel,
            namen: ["drx.zeigt"],
            lies: () => Drx.zeigt[name],
            setze: wert => Drx.setze("zeigt", { ...Drx.zeigt, [name]: wert }),
          })),
        ],
      },
      {
        titel: "Öffnen",
        inhalt: [
          { id: "standard", art: "eigen", titel: "Standardbrowser", namen: [] },
          wahl("Wenn Drazyx startet", "", "browser.startup.page", [[1, "Startseite"], [3, "Tabs vom letzten Mal"], [0, "Leer"]]),
          wahl("Neuer Tab", "", null, [["", "Startseite", {}], ["leer", "Leer", {}], ["eigen", "Eigene Seite", {}]], {
            namen: [NEUER_TAB],
            anfang: "",
            lies: () => {
              const wert = prefs.getStringPref(NEUER_TAB, "");
              return /^https?:/.test(wert) || wert == "eigen" ? "eigen" : wert;
            },
            setze: wert => {
              leg(NEUER_TAB, wert || null);
              neuerTab();
            },
          }),
          {
            art: "text",
            titel: "Eigene Seite für neue Tabs",
            platzhalter: "https://",
            namen: [NEUER_TAB],
            zeigen: () => /^(eigen|https?:)/.test(prefs.getStringPref(NEUER_TAB, "")),
            lies: () => prefs.getStringPref(NEUER_TAB, "").replace(/^eigen$/, ""),
            setze: wert => {
              const url = alsUrl(wert);
              if (wert && !url) return "Das ist keine Webadresse.";
              leg(NEUER_TAB, url || "eigen");
              neuerTab();
              return "";
            },
          },
        ],
      },
      {
        titel: "Tabs",
        inhalt: [
          schalter("Links in neuem Tab sofort zeigen", "Sonst geht der Tab im Hintergrund auf.", "browser.tabs.loadInBackground", { an: false }),
          schalter("Neue Tabs neben dem aktuellen", "Sonst kommen sie ganz ans Ende.", "browser.tabs.insertAfterCurrent"),
          schalter("Strg+Tab geht nach Benutzung", "Springt zum zuletzt benutzten Tab statt zum nächsten in der Reihe.", "browser.ctrlTab.sortByRecentlyUsed"),
          schalter("Vorschau beim Drüberfahren", "Kleines Bild der Seite unter dem Tab.", ["browser.tabs.hoverPreview.enabled", "browser.tabs.hoverPreview.showThumbnails"]),
          schalter("Doppelklick schließt Tabs", "", "browser.tabs.closeTabByDblclick"),
          schalter("Mit dem letzten Tab schließt Drazyx", "", "browser.tabs.closeWindowWithLastTab"),
          schalter("Vor dem Schließen vieler Tabs fragen", "", "browser.tabs.warnOnClose"),
          schalter("Tab-Gruppen", "Tabs aufeinander ziehen, um sie zu sammeln.", "browser.tabs.groups.enabled"),
          schalter("Umgebungen", "Mit mehreren Konten gleichzeitig auf einer Seite sein. Halt dafür das + neben den Tabs gedrückt und wähl eine Umgebung.", ["privacy.userContext.enabled", "privacy.userContext.ui.enabled"]),
        ],
      },
    ],
  },
  {
    id: "suche",
    titel: "Suche",
    gruppen: [
      {
        titel: "Suchmaschine",
        inhalt: [
          {
            art: "wahl",
            titel: "Standard-Suchmaschine",
            namen: [],
            stellungen: async () => (await lazy.SearchService.getVisibleEngines()).map(m => ({ wert: m.name, text: m.name })),
            lies: async () => (await lazy.SearchService.getDefault())?.name,
            setze: wert => Drx.setze("maschine", wert),
          },
          { id: "maschine", art: "eigen", titel: "Eigene Suchmaschine", hilfe: "%s steht für das, was du suchst.", namen: [] },
          schalter("Vorschläge beim Tippen", "Schickt jeden Buchstaben an die Suchmaschine, noch bevor du Enter drückst.", ["browser.search.suggest.enabled", "browser.urlbar.suggest.searches"]),
        ],
      },
      {
        titel: "Adressleiste",
        inhalt: [
          schalter("Verlauf vorschlagen", "", "browser.urlbar.suggest.history"),
          schalter("Lesezeichen vorschlagen", "", "browser.urlbar.suggest.bookmark"),
          schalter("Offene Tabs vorschlagen", "", "browser.urlbar.suggest.openpage"),
          schalter("Rechnen und umrechnen", "Zum Beispiel „12*7“ oder „30 cm in inch“.", ["browser.urlbar.suggest.calculator", "browser.urlbar.unitConversion.enabled"]),
          schalter("Ganze Adresse zeigen", "Mit https:// davor.", "browser.urlbar.trimURLs", { an: false }),
          schalter("Eingaben in neuem Tab öffnen", "", "browser.urlbar.openintab"),
        ],
      },
    ],
  },
  {
    id: "privat",
    titel: "Privatsphäre",
    gruppen: [
      {
        titel: "Werbeblocker",
        inhalt: [
          {
            art: "schalter",
            titel: "Werbung blockieren",
            hilfe: "uBlock Origin hält auch Tracker und Cookie-Banner auf. Für eine einzelne Seite geht das über das rote Schild oben rechts.",
            namen: [],
            lies: async () => !!(await ublock())?.isActive,
            setze: async an => {
              const addon = await ublock();
              if (addon) await (an ? addon.enable() : addon.disable());
              else if (an) await Drx.holeUblock(true).catch(console.error);
            },
          },
          knopf("Filterlisten", "Bestimmt, was alles verschwindet.", "Öffnen", async ({ auf }) => {
            const seite = WebExtensionPolicy.getByID((await ublock())?.id)?.getURL("dashboard.html#3p-filters.html");
            if (seite) auf(seite);
          }),
        ],
      },
      {
        titel: "Tracking",
        inhalt: [
          {
            ...schalter("Strenger Trackingschutz", "Sperrt Tracker und trennt Cookies nach Webseiten.", "browser.contentblocking.category", { an: "strict", aus: "standard" }),
            setze: wert => prefs.setStringPref("browser.contentblocking.category", wert ? "strict" : "standard"),
            anfang: true,
            // Streng ist in Drazyx normal, für die Firefox-Technik aber schon eine Änderung
            geaendert: () => hol("browser.contentblocking.category") != "strict",
          },
          schalter("Kaputte Seiten reparieren", "Lässt ein paar Bausteine durch, ohne die manche Seiten gar nicht gehen.", "privacy.trackingprotection.allow_list.baseline.enabled"),
          schalter("Webseiten sagen, dass du nicht verfolgt werden willst", "", "privacy.globalprivacycontrol.enabled"),
          wahl("Fingerabdruck stark verwischen", "Alle sehen damit gleich aus. Dafür sind Seiten hell, die Uhrzeit stimmt nicht und manches sieht komisch aus.", null, [
            ["aus", "Aus", {}],
            ["privat", "In privaten Fenstern", { "privacy.resistFingerprinting.pbmode": true }],
            ["immer", "Immer", { "privacy.resistFingerprinting": true }],
          ]),
          wahl("Deine IP bei Anrufen im Browser", "Über WebRTC laufen zum Beispiel Sprachkanäle in Discord.", null, [
            ["normal", "Normal", {}],
            ["versteckt", "Heim-IP verstecken", { "media.peerconnection.ice.no_host": true }],
            ["aus", "Keine Anrufe", { "media.peerconnection.enabled": false }],
          ]),
        ],
      },
      {
        titel: "DNS",
        hilfe: "DNS übersetzt Adressen wie drx.de in Nummern. Verschlüsselt sieht dein Internetanbieter nicht, welche Seiten du aufrufst.",
        inhalt: [
          { ...wahl("DNS-Anbieter", "", null, Object.entries(DNS).map(([k, d]) => [k, d.text, {}]), dns), anfang: "auto", namen: ["network.trr.mode", "network.trr.uri", "doh-rollout.disable-heuristics"] },
          {
            art: "text",
            titel: "Eigene DNS-Adresse",
            platzhalter: "https://…/dns-query",
            namen: [],
            zeigen: () => dns.lies() == "eigen",
            lies: () => hol("network.trr.uri"),
            setze: wert => {
              if (!/^https:\/\/[^\s/]+\/\S*$/.test(wert)) return "So eine Adresse fängt mit https:// an und hat danach noch einen Teil wie /dns-query.";
              leg("network.trr.uri", wert);
              return "";
            },
          },
          {
            ...schalter("Nur verschlüsselt", "Antwortet der Anbieter nicht, lädt lieber nichts. In Hotels und Schulen kann das stören.", "network.trr.mode", { an: 3, aus: 2 }),
            zeigen: () => !["auto", "aus"].includes(dns.lies()),
          },
        ],
      },
      {
        titel: "Webseiten dürfen",
        inhalt: [
          wahl("Standort", "", "permissions.default.geo", FRAGEN),
          wahl("Kamera", "", "permissions.default.camera", FRAGEN),
          wahl("Mikrofon", "", "permissions.default.microphone", FRAGEN),
          wahl("Mitteilungen", "", "permissions.default.desktop-notification", FRAGEN),
          wahl("Von allein abspielen", "Stumm heißt: Videos laufen los, aber ohne Ton.", "media.autoplay.default", [[1, "Stumm"], [5, "Nichts"], [0, "Alles"]]),
          knopf("Was einzelne Seiten dürfen", "Erlaubnisse ansehen und wieder wegnehmen.", "Öffnen", ({ auf }) => auf("about:preferences#permissionsData")),
          schalter("Kopierschutz für Netflix und Spotify", "Lädt einen Baustein von Google, sobald eine Seite ihn braucht.", "media.eme.enabled"),
        ],
      },
      {
        titel: "Spuren",
        inhalt: [
          knopf("Wegwerf-Tab", "Ein Tab, der mit den anderen nichts teilt. Schließt du ihn, sind Verlauf, Cookies und Anmeldungen daraus weg. Tasten: Strg+Umschalt+X.", "Öffnen", ({ win }) => DrxWegwerf.oeffne(win)),
          schalter("Verlauf merken", "", "places.history.enabled"),
          schalter("Eingaben in Formularen merken", "", "browser.formfill.enable"),
          schalter("Beim Schließen aufräumen", "Löscht jedes Mal, was darunter an ist.", "privacy.sanitize.sanitizeOnShutdown"),
          ...[
            ["privacy.clearOnShutdown_v2.browsingHistoryAndDownloads", "Verlauf und Downloads"],
            ["privacy.clearOnShutdown_v2.cookiesAndStorage", "Cookies, danach musst du dich überall neu anmelden"],
            ["privacy.clearOnShutdown_v2.cache", "Zwischenspeicher"],
            ["privacy.clearOnShutdown_v2.formdata", "Eingaben in Formularen"],
          ].map(([name, titel]) => schalter(titel, "", name, { zeigen: () => hol("privacy.sanitize.sanitizeOnShutdown"), klein: true })),
          {
            art: "text",
            titel: "Auf diesen Seiten angemeldet bleiben",
            platzhalter: "discord.com, twitch.tv",
            namen: [BLEIBT],
            anfang: "",
            zeigen: () => hol("privacy.sanitize.sanitizeOnShutdown") && hol("privacy.clearOnShutdown_v2.cookiesAndStorage"),
            lies: () => prefs.getStringPref(BLEIBT, ""),
            setze: wert => bleibt.setze(wert),
            klein: true,
          },
          knopf("Jetzt löschen", "Verlauf, Cookies und mehr, für die Zeit, die du aussuchst.", "Löschen …", ({ win }) => win.Sanitizer.showUI(win)),
        ],
      },
    ],
  },
  {
    id: "sicher",
    titel: "Sicherheit",
    gruppen: [
      {
        titel: "Stufe",
        inhalt: [
          wahl("Wie streng soll Drazyx sein?", "", null, [["normal", "Normal", {}], ["streng", "Streng", STRENG], ["festung", "Festung", FESTUNG]], {
            id: "stufe",
            anfang: "normal",
            erklaert: {
              normal: "Gut geschützt, und alle Seiten gehen.",
              streng: "Füllt Passwörter erst nach einem Klick aus, merkt sich keine Eingaben und Karten, prüft Verbindungen härter und zeigt fremde Schriftzeichen in Adressen. Sehr selten geht eine alte Seite nicht. Schaut ein Virenscanner in deine Verbindungen hinein, kann es bei Google und YouTube klemmen.",
              festung: "Dazu: kein schneller JavaScript-Übersetzer, kein 3D, keine Anrufe, Kamera, Mikrofon und Standort sind zu, dein Fingerabdruck ist verwischt, und beim Schließen wird aufgeräumt. Vieles läuft langsamer oder gar nicht. Gut für kurze, heikle Sachen.",
              eigen: "Deine eigene Mischung.",
            },
          }),
        ],
      },
      { titel: "Sicherheits-Check", inhalt: [{ id: "check", art: "eigen", titel: "Sicherheits-Check", namen: [] }] },
      {
        titel: "Passwörter",
        inhalt: [
          { id: "hauptpasswort", art: "eigen", titel: "Hauptpasswort", namen: [] },
          wahl("Von allein sperren", "Nach so viel Pause ohne Maus und Tastatur, und sofort, wenn dein PC in den Standby geht.", "drx.tresor.pause", [[5, "5 Minuten"], [15, "15 Minuten"], [60, "1 Stunde"], [0, "Nie"]], { zeigen: () => DrxTresor.geschuetzt }),
          schalter("Passwörter speichern anbieten", "", "signon.rememberSignons"),
          schalter("Passwörter von allein ausfüllen", "Aus heißt: erst, wenn du ins Feld klickst. So kommen versteckte Felder nicht an deine Daten.", "signon.autofillForms"),
          schalter("Karten zum Bezahlen merken", "", "extensions.formautofill.creditCards.enabled"),
          { id: "passwortcheck", art: "eigen", titel: "Passwort-Check", hilfe: "Sucht schwache, mehrfach benutzte und überholte Passwörter und solche von Seiten, bei denen Daten geklaut wurden. Läuft nur auf deinem Rechner.", namen: [] },
        ],
      },
      {
        titel: "Betrug erkennen",
        inhalt: [
          schalter("Vor nachgemachten Seiten warnen", "Erkennt Adressen wie steamcommunlty.com und kennt zehntausende gemeldete Betrugsseiten. Die Liste holt Drazyx einmal am Tag. Verglichen wird nur auf deinem Rechner.", "drx.wache"),
          schalter("Passwort auf der falschen Seite bemerken", "Tippst du zum Beispiel dein Steam-Passwort woanders ein, sagt Drazyx Bescheid. Geht nur, solange die Passwörter entsperrt sind.", "drx.wache.passwort", { zeigen: () => hol("drx.wache"), klein: true }),
          schalter("Vor untergeschobenen Befehlen warnen", "„Beweise, dass du ein Mensch bist: Windows+R, Strg+V, Enter.“ So holen sich Betrüger ein Programm auf deinen PC. Drazyx löscht den Befehl aus der Zwischenablage und sagt Bescheid.", "drx.falle"),
          schalter("Bei heruntergeladenen Programmen nachfragen", "Vor allem, wenn sie aus einem Chat kommen oder von einer Seite, auf der jeder etwas hochladen kann.", "drx.lader"),
          liste("Diesen Seiten vertraust du", "drx.wache.bekannt", "drx.wache"),
          liste("Bei Downloads von hier fragt Drazyx nicht", "drx.lader.bekannt", "drx.lader"),
        ],
      },
      {
        titel: "Verbindungen und Dateien",
        inhalt: [
          schalter("Nur HTTPS", "Vor unverschlüsselten Seiten warnt Drazyx.", "dom.security.https_only_mode"),
          schalter("Vor gefährlichen Seiten warnen", "Vergleicht mit einer Liste von Google, direkt auf deinem Rechner.", ["browser.safebrowsing.malware.enabled", "browser.safebrowsing.phishing.enabled", "browser.safebrowsing.downloads.enabled"]),
          schalter("Fremde Schriftzeichen in Adressen zeigen", "Entlarvt nachgemachte Adressen. Umlaut-Adressen sehen dann aber auch seltsam aus.", "network.IDN_show_punycode"),
          schalter("PDF-Dateien dürfen Programme ausführen", "Brauchen nur ein paar Formulare, die rechnen.", "pdfjs.enableScripting"),
        ],
      },
      {
        titel: "Technik von Webseiten",
        hilfe: "Weniger Technik heißt weniger Angriffsfläche, aber auch langsamere oder kaputte Seiten.",
        inhalt: [
          schalter("Schneller JavaScript-Übersetzer", "Die meisten Angriffe auf Browser laufen darüber. Ohne ihn sind Webseiten langsamer.", ["javascript.options.ion", "javascript.options.baselinejit"], NEUSTART),
          schalter("WebAssembly", "Für Spiele und große Programme im Browser.", "javascript.options.wasm", NEUSTART),
          schalter("3D-Grafik (WebGL)", "Für Karten und Spiele.", "webgl.disabled", { an: false }),
        ],
      },
    ],
  },
  {
    id: "tempo",
    titel: "Leistung",
    gruppen: [
      { titel: "Speicher", inhalt: [{ id: "speicher", art: "eigen", titel: "Gerade belegt", namen: [] }] },
      {
        titel: "Schlafende Tabs",
        hilfe: "Ein schlafender Tab bleibt in der Leiste, braucht aber fast keinen Speicher. Klickst du ihn an, lädt er neu, da wo du warst.",
        inhalt: [
          wahl("Einschlafen nach", "Wird der Arbeitsspeicher knapp, geht es schneller. Wach bleibt, was Ton abspielt, angeheftet ist, telefoniert, Mitteilungen schicken darf oder etwas Ungespeichertes hat.", "drx.ruhe.nach", [[10, "10 Min."], [30, "30 Min."], [60, "1 Std."], [180, "3 Std."], [0, "Nie"]]),
          { art: "text", titel: "Diese Seiten bleiben immer wach", platzhalter: "discord.com, twitch.tv", namen: ["drx.ruhe.wach"], lies: () => prefs.getStringPref("drx.ruhe.wach", ""), setze: wert => leg("drx.ruhe.wach", wert.trim() || null) },
        ],
      },
      {
        titel: "Spielmodus",
        hilfe: "Beim Zocken macht sich Drazyx klein: Tabs im Hintergrund schlafen, Drazyx zeichnet nur noch 30 Bilder pro Sekunde und lässt deinem Spiel den Vortritt am Prozessor.",
        inhalt: [
          { ...schalter("Spielmodus", "", "drx.spiel"), lies: () => DrxRuhe.spielt, setze: wert => DrxRuhe.spielmodus(wert), geaendert: () => false },
          schalter("Von allein, wenn ein Spiel läuft", `${WINDOWS ? "Erkennt Spiele im Vollbild." : "Erkennt Steam, Minecraft, Lutris und Heroic."} Dann ist er sanfter: Tabs schlafen nach 10 Minuten, Updates warten, und ein Stream nebenbei läuft normal weiter.`, "drx.spiel.auto"),
          schalter("Knopf in der Leiste", "", "drx.spiel.knopf"),
        ],
      },
      {
        titel: "Tempo",
        inhalt: [
          wahl("Scrollen", "", null, [
            ["normal", "Normal", {}],
            ["weich", "Weich", { "general.smoothScroll.msdPhysics.enabled": true, "general.smoothScroll.msdPhysics.continuousMotionMaxDeltaMS": 12, "general.smoothScroll.msdPhysics.motionBeginSpringConstant": 600, "general.smoothScroll.msdPhysics.regularSpringConstant": 650, "general.smoothScroll.msdPhysics.slowdownMinDeltaMS": 25, "general.smoothScroll.msdPhysics.slowdownMinDeltaRatio": "2", "general.smoothScroll.msdPhysics.slowdownSpringConstant": 250, "mousewheel.default.delta_multiplier_y": 200 }],
            ["direkt", "Direkt", { "general.smoothScroll": false }],
          ]),
          schalter("Auch zu fremden Servern vorher verbinden", "Eine Verbindung baut Drazyx schon auf, während du auf einen Link klickst. Hiermit auch, wenn eine Seite das für andere Server vorschlägt oder du noch tippst. Etwas schneller, aber dann sehen dich auch Tracker.", "network.preconnect", {
            namen: ["network.preconnect", "network.early-hints.preconnect.enabled", "browser.urlbar.speculativeConnect.enabled", "browser.places.speculativeConnect.enabled"],
            setze: wert => ["network.preconnect", "network.early-hints.preconnect.enabled", "browser.urlbar.speculativeConnect.enabled", "browser.places.speculativeConnect.enabled"].forEach(n => leg(n, wert)),
          }),
          schalter("Zwischenspeicher auf der Festplatte", "Bilder und Seiten müssen nicht jedes Mal neu laden. Aus schont die SSD und hinterlässt keine Spuren.", "browser.cache.disk.enable"),
        ],
      },
      {
        titel: "Grafik",
        inhalt: [
          schalter("Grafikkarte benutzen", "Nur ausschalten, wenn es flackert oder ruckelt.", "layers.acceleration.disabled", { an: false, ...NEUSTART }),
          schalter("YouTube passend zur Grafikkarte", "Manche Karten können das neue Format AV1 nicht. Dann nimmt YouTube VP9, und der Prozessor hat Ruhe.", "drx.video.schonen"),
          knopf("AV1-Videos auf der Grafikkarte", "Deine Karte kann das. Windows fehlt dafür nur eine kostenlose Erweiterung von Microsoft.", "Holen", ({ win }) => win.openTrustedLinkIn("ms-windows-store://pdp/?ProductId=9MVZQVXJBQ9V", "current"), { zeigen: () => WINDOWS && DrxRuhe.av1Fehlt }),
          schalter("Videos über Vulkan abspielen", "Für NVIDIA-Karten unter Linux und noch ganz neu: Die Karte spielt Videos ab, und der Prozessor hat Ruhe. Bleibt ein Video schwarz oder ruckelt es, wieder ausschalten.", "media.hardware-video-decoding-vulkan.enabled", { ...NEUSTART, zeigen: () => !WINDOWS && DrxRuhe.nvidia }),
          schalter("Videos auf der Grafikkarte erzwingen", "Zum Ausprobieren, wenn Videos viel Prozessor brauchen. Ruckelt es danach, wieder ausschalten.", "media.hardware-video-decoding.force-enabled", NEUSTART),
        ],
      },
      { titel: "Nachsehen", inhalt: [knopf("Wer braucht wie viel?", "Prozessor und Speicher für jeden Tab.", "Anzeigen", ({ auf }) => auf("about:processes"))] },
    ],
  },
  {
    id: "bedienung",
    titel: "Bedienung",
    gruppen: [
      {
        titel: "Tastatur und Maus",
        inhalt: [
          knopf("Tastenkürzel", "Jede Taste umlegen, wie du willst.", "Ändern", ({ auf }) => auf("about:keyboard")),
          schalter("Mausrad-Klick zum Scrollen", "Klick aufs Mausrad und zieh, dann läuft die Seite mit.", "general.autoScroll"),
          ...(WINDOWS ? [] : [schalter("Mausrad-Klick fügt ein", "Fügt ein, was zuletzt markiert war.", "middlemouse.paste")]),
          schalter("Strg und Mausrad zoomt", "", "mousewheel.with_control.action", { an: 3, aus: 1 }),
          schalter("Rücktaste geht eine Seite zurück", "", "browser.backspace_action", { an: 0, aus: 2 }),
          schalter("Lostippen sucht auf der Seite", "", "accessibility.typeaheadfind"),
          schalter("Rechtsklick geht immer", "Auch auf Seiten, die ihn sperren. Eigene Menüs von Webseiten gehen dann nicht mehr.", "dom.event.contextmenu.enabled", { an: false }),
          schalter("Medientasten steuern Videos", "", "media.hardwaremediakeys.enabled"),
          schalter("Rechtschreibung prüfen", "", "layout.spellcheckDefault", { an: 1, aus: 0 }),
        ],
      },
      {
        titel: "Downloads",
        inhalt: [
          { id: "ordner", art: "eigen", titel: "Ordner", namen: [] },
          schalter("Jedes Mal fragen, wohin", "", "browser.download.useDownloadDir", { an: false }),
          schalter("Fenster zeigen, wenn ein Download startet", "", "browser.download.alwaysOpenPanel"),
        ],
      },
      {
        titel: "Videos",
        inhalt: [
          schalter("Knopf für Bild im Bild", "Zieht Videos in ein kleines Fenster, das immer vorne bleibt.", "media.videocontrols.picture-in-picture.video-toggle.enabled"),
          schalter("Bild im Bild beim Tabwechsel", "Läuft ein Video und du wechselst den Tab, spielt es klein weiter.", "media.videocontrols.picture-in-picture.enable-when-switching-tabs.enabled"),
        ],
      },
      {
        titel: "Sprache",
        inhalt: [schalter("Übersetzen anbieten", "Läuft komplett auf deinem Rechner.", ["browser.translations.enable", "browser.translations.automaticallyPopup"])],
      },
    ],
  },
  {
    id: "daten",
    titel: "Sichern und teilen",
    gruppen: [
      {
        titel: "Design teilen",
        inhalt: [{ id: "design", art: "eigen", titel: "Design-Code", hilfe: "Bild, Farben, Licht und Startseite als kurzer Code, zum Beispiel für Freunde auf Discord. Ein eigenes Bild geht damit nicht mit.", namen: [] }],
      },
      {
        titel: "Einstellungen",
        inhalt: [
          { id: "sichern", art: "eigen", titel: "Alle Einstellungen als Datei", hilfe: "Ohne Passwörter, Verlauf und Lesezeichen. Dein Bild ist dabei. Würde eine Datei Schutz ausschalten, fragt Drazyx vorher.", namen: [] },
          { id: "alleszurueck", art: "eigen", titel: "Alles auf Anfang", hilfe: "Setzt jede Einstellung auf dieser Seite zurück. Passwörter, Lesezeichen und Verlauf bleiben.", namen: [] },
        ],
      },
      {
        titel: "Umzug",
        inhalt: [
          knopf("Lesezeichen und Verlauf übernehmen", "Aus Chrome, Edge, Opera, Firefox und anderen.", "Übernehmen", ({ browser }) => Drx.umzug(browser)),
          knopf("Passwörter übernehmen", "", "Übernehmen", ({ browser }) => DrxTresor.oeffne(browser, "quellen")),
        ],
      },
    ],
  },
  {
    id: "ueber",
    titel: "Über Drazyx",
    gruppen: [
      { titel: "Drazyx", inhalt: [{ id: "ueber", art: "eigen", titel: "Version", namen: [] }] },
      {
        titel: "Zuletzt dazugekommen",
        ohneSuche: true,
        inhalt: [
          [null, "Neuer Name", "DRX heißt jetzt Drazyx. Lesezeichen, Passwörter und Einstellungen sind geblieben.", "", { zeigen: () => Drx.hiessDrx }],
          [({ geh }) => geh("sicher"), "Böse Seiten kommen nicht mehr so weit", "Sie erkennen Drazyx nicht mehr, sondern sehen einen normalen Firefox. Untergeschobene Befehle und getarnte Archive fallen besser auf, und bei Downloads ohne Ende ist nach 30 Schluss.", "Ansehen"],
          [({ geh }) => geh("aussehen"), "Licht in der Farbe der Webseite", "YouTube leuchtet rot, Twitch lila. Und während eine Seite lädt, läuft das Licht an der Adressleiste mit.", "Ansehen"],
          [() => DrxRandlos.schalte(), "Randlos", "Die Webseite bekommt das ganze Fenster, die Leisten kommen mit der Maus. Strg+F11 schaltet hin und her.", "Ausprobieren"],
          [({ win }) => DrxWegwerf.oeffne(win), "Wegwerf-Tab", "Ein Tab, der mit den anderen nichts teilt und beim Schließen alles vergisst. Tasten: Strg+Umschalt+X.", "Ausprobieren"],
          [({ geh }) => geh("sicher"), "Entschärft falsche Captchas", "„Drück Windows+R, dann Strg+V.“ Legt dir eine Seite heimlich einen Befehl in die Zwischenablage, löscht Drazyx ihn und warnt dich.", "Ansehen"],
          [({ geh }) => geh("tempo"), "Links gehen schneller auf", "Drazyx baut die Verbindung schon auf, während du die Maustaste noch drückst.", "Ansehen"],
        ].map(([tu, titel, hilfe, text, mehr]) => knopf(titel, hilfe, text, tu, mehr)),
      },
      {
        titel: "Noch mehr",
        inhalt: [
          knopf("Alle Einstellungen von Firefox", "Zertifikate, Proxy, Sprachen und alles, was hier nicht steht.", "Öffnen", ({ auf }) => auf("about:preferences")),
          knopf("Erweiterungen", "", "Öffnen", ({ auf }) => auf("about:addons")),
          knopf("Für Bastler", "Jede einzelne Einstellung der Technik. Hier kann man etwas kaputt machen.", "about:config", ({ auf }) => auf("about:config")),
          knopf("Quellcode", "Drazyx ist freie Software. Auf GitHub kann jeder nachlesen, was es tut.", "Ansehen", ({ auf }) => auf("https://github.com/drx-dot/drazyx")),
          knopf("Lizenzen", "Die Technik darunter ist Firefox, Drazyx selbst ist kein Produkt von Mozilla.", "Ansehen", ({ auf }) => auf("about:license")),
        ],
      },
    ],
  },
];

for (const bereich of BEREICHE) {
  for (const [g, gruppe] of bereich.gruppen.entries()) {
    for (const [i, e] of gruppe.inhalt.entries()) {
      e.id ??= `${bereich.id}-${g}-${i}`;
      e.wo = bereich.id;
    }
  }
}
const ALLE = BEREICHE.flatMap(b => b.gruppen.flatMap(g => g.inhalt));

/* ── Was die Seite braucht ── */

/** Diese Einstellungen gehören zum Design und wandern mit den Farben und der Startseite in den Design-Code. */
const DESIGN = {
  d: "browser.uidensity",
  s: "sidebar.verticalTabs",
  f: "drx.schrift",
  e: "drx.leuchten",
  a: "drx.leiste.breit",
  k: "drx.leiste.links",
  t: "drx.tabs.breit",
  c: "drx.licht.seite",
  n: "drx.ladelicht",
};
const DAZU = [
  "drx.grund", "drx.licht", "drx.licht.selbst", "drx.eigen.grund", "drx.eigen.licht", "drx.ziele",
  "drx.bild", "drx.bild.motiv", "drx.bild.abdunkeln", "drx.bild.rahmen", "drx.bild.vorab", "drx.bild.dunkel",
];
moeglich("drx.bild.motiv", ["", ...BILDER.map(b => b.id)]);

/** Diese Einstellungen brauchen beim Laden aus einer Datei mehr, als sie nur einzutragen. */
const BEIM_LADEN = {
  [PIXEL]: () => {}, // hängt am Bildschirm, zählt nur die Größe in Prozent
  [GROESSE]: wert => GROESSEN.includes(wert) && setzeGroesse(wert),
  [BLEIBT]: wert => bleibt.setze(wert),
  [NEUER_TAB]: wert => /^(leer|https?:\/\/.*)$/.test(wert) && leg(NEUER_TAB, wert),
  "network.trr.uri": wert => /^https:\/\/[^\s/]+\//.test(wert) && leg("network.trr.uri", wert),
  "drx.ziele": async wert => {
    try {
      await Drx.setze("ziele", JSON.parse(wert));
    } catch {}
  },
};

/** Damit würde eine Einstellungsdatei Schutz ausschalten oder jemand Fremdem vertrauen. So etwas kommt nur nach einer Frage hinein. */
const aus = wert => !wert, gefuellt = wert => !!wert;
const SCHWAECHER = {
  [NEUER_TAB]: wert => /^https?:/.test(wert),
  "browser.contentblocking.category": wert => wert == "standard",
  "privacy.globalprivacycontrol.enabled": aus,
  "network.trr.mode": wert => wert == 5,
  "network.trr.uri": wert => !Object.values(DNS).some(d => d.uri == wert),
  "network.preconnect": gefuellt,
  "drx.tresor.pause": aus,
  "drx.wache": aus,
  "drx.wache.passwort": aus,
  "drx.wache.bekannt": gefuellt,
  "drx.falle": aus,
  "drx.lader": aus,
  "drx.lader.bekannt": gefuellt,
  "dom.security.https_only_mode": aus,
  "browser.safebrowsing.malware.enabled": aus,
  "browser.safebrowsing.phishing.enabled": aus,
  "browser.safebrowsing.downloads.enabled": aus,
  "pdfjs.enableScripting": gefuellt,
};

export const DrxEinstellungen = {
  neuerTab,

  oeffne(win, bereich = "") {
    // Schläft die Seite schon in einem Tab, käme beim Aufwecken der Bereich von damals zurück
    const alt = win.gBrowser.tabs.find(t => t.hasAttribute("pending") && t.linkedBrowser.currentURI.specIgnoringRef == "about:drazyx");
    if (alt) win.gBrowser.removeTab(alt, { animate: false });
    win.switchToTabHavingURI("about:drazyx" + (bereich && "#" + bereich), true, {
      ignoreFragment: "whenComparingAndReplace",
      triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
    });
  },

  finde: id => ALLE.find(e => e.id == id),

  /** Weicht etwas vom Startwert ab? Dann bietet die Seite an, es zurückzusetzen. */
  geaendert: e => (e.geaendert ? e.geaendert() : e.namen.some(n => prefs.prefHasUserValue(n) && hol(n) !== startwert(n))),

  /** Hängt an einer Einstellung mehr als ein Wert, zum Beispiel beim DNS, macht setze() die Arbeit drumherum. */
  async zurueck(e) {
    if ("anfang" in e) return e.setze(e.anfang);
    for (const n of e.namen) prefs.clearUserPref(n);
    if (e.namen.includes("drx.zeigt")) await Drx.melde();
    return undefined;
  },

  async allesZurueck() {
    for (const e of ALLE) if (e.namen.length) await this.zurueck(e);
    for (const n of DAZU) if (n != "drx.ziele") prefs.clearUserPref(n);
    await Drx.melde();
  },

  /* ── Sichern und teilen ── */

  async sichere() {
    const namen = new Set([...ALLE.flatMap(e => e.namen), ...DAZU]);
    const werte = {};
    for (const n of [...namen].sort()) if (prefs.prefHasUserValue(n) && n != "drx.spiel") werte[n] = hol(n);
    const { datei } = Drx.bild;
    const bild = datei && (await IOUtils.read(PathUtils.join(PathUtils.profileDir, "wallpaper", datei)).then(b => b.toBase64(), () => ""));
    return JSON.stringify({ drx: prefs.getStringPref("drx.version", ""), werte, ...(bild && { bild }) }, null, 1);
  },

  /** Nur bekannte Einstellungen mit passenden Werten. Eine fremde oder kaputte Datei soll nichts anderes verstellen können. */
  liesDatei(text) {
    let daten = null;
    try {
      daten = JSON.parse(text);
    } catch {}
    if (!daten?.drx || !daten.werte || typeof daten.werte != "object") return null;
    const erlaubt = new Set([...ALLE.flatMap(e => e.namen), ...DAZU]);
    const werte = Object.entries(daten.werte).filter(([n, wert]) => {
      const soll = startwert(n) ?? hol(n);
      if (!erlaubt.has(n) || !["boolean", "number", "string"].includes(typeof wert)) return false;
      return (soll === undefined || typeof soll == typeof wert) && (!MOEGLICH[n] || MOEGLICH[n].includes(wert));
    });
    // Was hier schon so eingestellt ist, macht nichts schlechter
    const schwaecher = werte.filter(([n, wert]) => SCHWAECHER[n]?.(wert) && hol(n) !== wert).map(([n]) => n);
    return { werte, schwaecher, bild: typeof daten.bild == "string" ? daten.bild : "" };
  },

  /** „Nur HTTPS“ aus, DNS-Anbieter: https://…: So steht es in der Frage. */
  inWorten({ werte, schwaecher }) {
    const zeilen = schwaecher.map(n => {
      const wert = werte.find(w => w[0] == n)[1], { titel } = ALLE.find(e => e.namen.includes(n));
      return typeof wert == "string" && n != "browser.contentblocking.category" ? `${titel}: ${wert}` : `„${titel}“ geht ${wert === true ? "an" : "aus"}`;
    });
    return [...new Set(zeilen)];
  },

  async lade({ werte, schwaecher, bild }, auchSchwaecher = false) {
    if (bild) await Drx.nimmBild(bild).catch(console.error);
    for (const [n, wert] of werte) {
      if (!auchSchwaecher && schwaecher.includes(n)) continue;
      if (n in BEIM_LADEN) await BEIM_LADEN[n](wert);
      else leg(n, wert);
    }
    neuerTab();
    await Drx.melde();
  },

  /** Was so ist wie am Anfang, fehlt im Code. So bleibt er kurz. */
  async designCode() {
    const { grund, licht, zeigt, bild } = Drx;
    const design = { g: grund, l: licht, z: Object.keys(zeigt).filter(k => zeigt[k]).join() };
    // Ein eigenes Bild passt in keinen Code, eins von Drazyx schon: Das haben alle
    if (bild.an && bild.motiv) Object.assign(design, { b: bild.motiv }, bild.dunkel && { i: bild.dunkel });
    for (const [k, n] of Object.entries(DESIGN)) {
      const e = ALLE.find(e => e.namen.includes(n));
      if (this.geaendert(e)) design[k] = await e.lies();
    }
    return "Drazyx-" + btoa(JSON.stringify(design)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  },

  async nimmDesign(code) {
    let design;
    try {
      const kern = code.trim().match(/(?:Drazyx|DRX)-([\w-]+)/i)[1];
      design = JSON.parse(atob(kern.replaceAll("-", "+").replaceAll("_", "/")));
    } catch {
      return false;
    }
    if (!istFarbe(design?.g) || !istFarbe(design.l)) return false;
    await Drx.setze("grund", design.g);
    if (typeof design.b == "string") {
      await Drx.setze("bild", design.b); // kennt diese Version das Bild nicht, bleibt es bei der Farbe
      if (Drx.bild.motiv) await Drx.setze("dunkel", design.i);
    }
    await Drx.setze("licht", design.l);
    const zeigt = String(design.z).split(",");
    await Drx.setze("zeigt", Object.fromEntries(Object.keys(Drx.zeigt).map(k => [k, zeigt.includes(k)])));
    for (const [k, n] of Object.entries(DESIGN)) {
      const e = ALLE.find(e => e.namen.includes(n)), wert = design[k];
      const passt = e.art == "schalter" ? typeof wert == "boolean" : e.stellungen.some(s => s.wert === wert);
      await (passt ? e.setze(wert) : this.zurueck(e));
    }
    return true;
  },

  /* ── Standardbrowser ── */

  get istStandard() {
    try {
      return lazy.ShellService.isDefaultBrowser(false, true);
    } catch {
      return false;
    }
  },
  werdeStandard: () => lazy.ShellService.setAsDefault(),

  /* ── Suchmaschine dazu ── */

  async neueMaschine(name, adresse) {
    const url = adresse.trim().replaceAll("%s", "{searchTerms}");
    if (!name.trim() || !url.includes("{searchTerms}") || !/^https:\/\//.test(url) || !URL.canParse(url)) {
      return "Es braucht einen Namen und eine Adresse mit https:// und %s, zum Beispiel https://search.brave.com/search?q=%s";
    }
    if (lazy.SearchService.getEngineByName(name.trim())) return "Eine Suchmaschine mit diesem Namen gibt es schon.";
    const neu = await lazy.SearchService.addUserEngine({ name: name.trim(), url });
    await Drx.setze("maschine", neu?.name ?? name.trim());
    return "";
  },

  /* ── Downloads ── */

  downloadOrdner: () => lazy.Downloads.getPreferredDownloadsDirectory(),
  async waehleOrdner(win) {
    const wahl = Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
    wahl.init(win.browsingContext, "Ordner für Downloads", Ci.nsIFilePicker.modeGetFolder);
    wahl.displayDirectory = new lazy.FileUtils.File(await this.downloadOrdner());
    const ergebnis = await new Promise(fertig => wahl.open(fertig));
    if (ergebnis != Ci.nsIFilePicker.returnOK) return;
    prefs.setComplexValue("browser.download.dir", Ci.nsIFile, wahl.file);
    prefs.setIntPref("browser.download.folderList", 2);
  },

  /* ── Sicherheits-Check ── */

  async check() {
    const addon = await ublock();
    const stand = await Drx.updateStand();
    const geschuetzt = DrxTresor.geschuetzt, passwoerter = DrxTresor.kurz().anzahl;
    const mode = hol("network.trr.mode"), rollout = hol("doh-rollout.mode");
    const verschluesselt = mode == 2 || mode == 3 || (mode == 0 && rollout > 0 && rollout < 5);
    const punkt = (gut, text, fix) => ({ gut, text, ...(!gut && fix) });
    const setze = (name, wert) => () => leg(name, wert);
    return [
      punkt(!stand.fehler, stand.fehler || stand.text),
      punkt(addon?.isActive, addon?.isActive ? "Werbeblocker läuft" : "Der Werbeblocker ist aus", {
        knopf: addon ? "Einschalten" : "Holen",
        tu: () => (addon ? addon.enable() : Drx.holeUblock(true)),
      }),
      punkt(geschuetzt || !passwoerter, geschuetzt ? "Passwörter sind mit Hauptpasswort verschlüsselt" : passwoerter ? "Deine Passwörter haben kein Hauptpasswort" : "Keine Passwörter gespeichert", {
        knopf: "Festlegen",
        tresor: "schutz",
      }),
      punkt(hol("browser.contentblocking.category") != "standard", hol("browser.contentblocking.category") != "standard" ? "Trackingschutz ist an" : "Trackingschutz läuft nur auf Sparflamme", { knopf: "Einschalten", tu: () => prefs.setStringPref("browser.contentblocking.category", "strict") }),
      punkt(hol("dom.security.https_only_mode"), hol("dom.security.https_only_mode") ? "Seiten laden nur verschlüsselt" : "Unverschlüsselte Seiten laden ohne Warnung", { knopf: "Einschalten", tu: setze("dom.security.https_only_mode", true) }),
      punkt(hol("browser.safebrowsing.phishing.enabled") && hol("browser.safebrowsing.malware.enabled"), hol("browser.safebrowsing.phishing.enabled") && hol("browser.safebrowsing.malware.enabled") ? "Schutz vor Betrugsseiten ist an" : "Schutz vor Betrugsseiten ist aus", {
        knopf: "Einschalten",
        tu: () => ["malware", "phishing", "downloads"].forEach(n => leg(`browser.safebrowsing.${n}.enabled`, true)),
      }),
      punkt(hol("drx.wache") && hol("drx.lader") && hol("drx.falle"), !hol("drx.wache") ? "Drazyx achtet nicht auf nachgemachte Seiten" : !hol("drx.lader") ? "Drazyx fragt bei Programmen nicht nach" : !hol("drx.falle") ? "Drazyx achtet nicht auf untergeschobene Befehle" : DrxWache.anzahl ? `Drazyx kennt ${DrxWache.anzahl.toLocaleString("de")} Betrugsseiten und achtet auf nachgemachte Adressen` : "Drazyx achtet auf nachgemachte Adressen", {
        knopf: "Einschalten",
        tu: () => ["drx.wache", "drx.lader", "drx.falle"].forEach(n => leg(n, true)),
      }),
      // Filtert das Heimnetz selbst, ist unverschlüsseltes DNS dort Absicht
      punkt(verschluesselt || (mode == 0 && rollout !== undefined), verschluesselt ? "DNS ist verschlüsselt" : mode == 0 ? "DNS läuft über dein Heimnetz, es filtert selbst" : "DNS ist nicht verschlüsselt", { knopf: "Einschalten", tu: () => dns.setze("auto") }),
    ];
  },

  /** Schwache, doppelte und geklaute Passwörter. Fragt erst nach dem Hauptpasswort, wenn es eins gibt. */
  async pruefePasswoerter() {
    if (!(await DrxTresor.entsperre())) return null;
    const alle = (await Services.logins.getAllLogins()).filter(l => /^https?:/.test(l.origin) && l.password);
    const host = l => l.origin.replace(/^https?:\/\/(www\.)?/, "");
    const nach = new Map(), konten = new Map();
    for (const l of alle) {
      nach.set(l.password, (nach.get(l.password) ?? new Set()).add(host(l)));
      const konto = `${host(l)} (${l.username || "ohne Namen"})`;
      konten.set(konto, (konten.get(konto) ?? new Set()).add(l.password));
    }
    // Kurz, nur Ziffern, Tastaturmuster oder ein Wort mit einer Jahreszahl dahinter
    const schwach = l => l.password.length < 10 || /^\d+$|^(.)\1+$|passwor|12345|qwert|asdf|^\p{L}{1,12}\d{0,4}[!.?]?$/iu.test(l.password);
    let geklaut = new Map();
    try {
      geklaut = await lazy.LoginBreaches.getPotentialBreachesByLoginGUID(alle);
    } catch (e) {
      console.error("Drazyx: Datenlecks", e);
    }
    const eindeutig = liste => [...new Set(liste)].sort();
    return {
      anzahl: alle.length,
      geklaut: eindeutig(alle.filter(l => geklaut.has(l.guid)).map(host)),
      doppelt: [...nach.values()].filter(s => s.size > 1).map(s => [...s].sort()),
      zweifach: [...konten].filter(([, s]) => s.size > 1).map(([konto]) => konto).sort(),
      schwach: eindeutig(alle.filter(schwach).map(host)),
    };
  },
};
