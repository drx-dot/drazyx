// Welches Passwort gehört auf welche Seite? Firefox zeigt alle, die irgendwie zur Domain passen, nach dem Alphabet. Bei
// mehreren Konten oder nach dem Umzug aus einem anderen Browser steht dann leicht ein altes oben. Drazyx stellt nach vorn, was
// du zuletzt benutzt hast. Läuft im Hauptprogramm und in den Prozessen der Webseiten.

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, { PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs" });

// Namen, die es nur im eigenen Netz gibt, und die Adressbereiche dafür
const HEIMNETZ = /^[^.:]+$|(^|\.)(local|lan|home|home\.arpa|internal|intern|fritz\.box)$/i;
const PRIVATE_IP = /^(10|127|192\.168|172\.(1[6-9]|2\d|3[01])|169\.254)\.[\d.]+$|^(::1$|f[cd][\da-f]{2}:|fe[89ab][\da-f]:)/i;

// Vor der Domain steht oft nur, durch welche Tür man hereinkommt: www.twitch.tv und passport.twitch.tv sind ein Konto.
// nas.beispiel.de und cloud.beispiel.de sind eher zwei
const TUER =
  /^(www\d?|m|mobile|app|my|mein|login|signin|auth|oauth|accounts?|konto|kunden|id|sso|idp|passport|secure|users?|portal|web|store|shop|api|start|home|de|en)\./i;

// Titel, die nichts über das Programm dahinter sagen
const NICHTSSAGEND = /^(log ?in|sign ?in|anmelden|anmeldung|einloggen|index|home|start|startseite|übersicht|overview|dashboard|welcome|willkommen|untitled|loading.*|\d{3}\b.*|error.*|fehler.*)$/i;

const texte = new WeakMap(); // Login → zweite Zeile in der Liste
const eingaben = new Map(); // Tab → Name, der dort zuletzt auf einer Seite ohne Passwortfeld stand
const namen = new Map(); // Adresse im Heimnetz → Name vom Programm
const ueberholt = new Set(); // für die Passwortliste: Kennung → es gibt für dasselbe Konto ein neueres

/**
 * Firefox lässt pro Seite und Namen nur ein Passwort zu, außer das Formular schickt sie an verschiedene Stellen. Ein zweites
 * bekommt deshalb dieses Ziel (siehe DrxUmzug.sys.mjs).
 */
export const ZWEITES = "https://zweites-passwort.invalid";

export const istHeimnetz = host => HEIMNETZ.test(host) || PRIVATE_IP.test(host);

function ort(adresse) {
  try {
    const { host, hostPort } = Services.io.newURI(adresse);
    let basis = "", dienst = host;
    try {
      basis = Services.eTLD.getBaseDomainFromHost(host);
      while (dienst != basis && TUER.test(dienst)) dienst = dienst.replace(TUER, "");
    } catch {} // eine IP oder ein Name aus dem Heimnetz
    return { host, hostPort, basis, dienst };
  } catch {
    return null;
  }
}

function wann(zeit) {
  const tag = ms => Math.floor((ms - new Date(ms).getTimezoneOffset() * 60_000) / 86_400_000);
  const tage = tag(Date.now()) - tag(zeit);
  if (tage < 30) return new Intl.RelativeTimeFormat("de", { numeric: "auto" }).format(-Math.max(0, tage), "day");
  return `am ${new Date(zeit).toLocaleDateString("de", { day: "numeric", month: "long", year: "numeric" })}`;
}

function alter(login) {
  const { timeCreated, timeLastUsed, timePasswordChanged, timesUsed } = login.QueryInterface(Ci.nsILoginMetaInfo);
  return {
    login,
    // Mitgebracht oder von Hand eingetragen, aber noch nie benutzt. Fragt Drazyx nach dem Anmelden, merkt es sich auch die Felder
    neu: timesUsed < 2 && timeLastUsed - timeCreated < 1000 && !login.passwordField && !login.usernameField,
    zuletzt: Math.max(timeLastUsed, timePasswordChanged),
    geaendert: timePasswordChanged,
    benutzt: timeLastUsed,
  };
}
const frischer = (a, b) => a.neu - b.neu || b.zuletzt - a.zuletzt;

export const DrxKonten = {
  /**
   * Sortiert die Passwörter für eine Seite: erst die von hier, das zuletzt benutzte ganz oben, dann die von anderen Teilen
   * der Domain und von verwandten Seiten. Steht dasselbe Konto mit zwei Passwörtern da, gilt das, mit dem du dich zuletzt
   * angemeldet hast. Das andere kommt ans Ende. Steht im Formular schon ein Name, geht dessen Konto allen vor.
   */
  ordne(logins, adresse, name = "") {
    const hier = ort(adresse);
    if (!hier) return logins;
    let liste = logins.map(login => ({ ...alter(login), da: ort(login.origin) }));
    // Im Heimnetz ist jeder Name ein anderes Gerät und jeder Port ein anderes Programm
    const heim = istHeimnetz(hier.host);
    if (heim) {
      const genau = liste.filter(x => x.da?.hostPort == hier.hostPort);
      liste = genau.length ? genau : liste.filter(x => x.da?.host == hier.host);
    }
    for (const x of liste) {
      const hiesig = x.da?.hostPort == hier.hostPort || (!heim && x.da?.dienst == hier.dienst);
      x.nah = hiesig ? 0 : x.da?.basis && x.da.basis == hier.basis ? 1 : 2;
    }

    const neueste = new Map();
    const konto = x => `${x.nah ? x.da?.dienst : ""} ${x.login.httpRealm ?? ""} ${x.login.username.toLowerCase()}`;
    for (const x of liste) if (!neueste.has(konto(x)) || frischer(x, neueste.get(konto(x))) < 0) neueste.set(konto(x), x);
    for (const x of liste) {
      const gilt = neueste.get(konto(x));
      x.alt = gilt != x && gilt.login.password != x.login.password;
    }

    const gemeint = x => !!name && x.login.username.toLowerCase() == name.toLowerCase();
    liste.sort((a, b) => gemeint(b) - gemeint(a) || a.alt - b.alt || a.nah - b.nah || !!a.login.httpRealm - !!b.login.httpRealm || frischer(a, b));
    for (const x of liste) {
      const fremd = x.da?.hostPort != hier.hostPort ? x.login.displayOrigin : "";
      const text = x.alt
        ? x.neu ? "Anderes Passwort für dieses Konto" : `Älteres Passwort, zuletzt geändert ${wann(x.geaendert)}`
        : liste.length > 1 && !x.nah && !x.login.httpRealm
          ? `${x.neu ? "Gespeichert" : "Zuletzt benutzt"} ${wann(x.benutzt || x.geaendert)}`
          : fremd;
      texte.set(x.login, { text: x.alt && fremd ? `${text} (${fremd})` : text, alt: x.alt });
    }
    return liste.map(x => x.login);
  },

  /** Ohne die überholten. War das zweite Passwort das richtige, darf es ab dann von allein ins Feld wie jedes andere. */
  gueltige(logins, adresse) {
    const liste = this.ordne(logins, adresse).filter(l => !texte.get(l)?.alt);
    for (const l of liste) if (l.formActionOrigin == ZWEITES) l.formActionOrigin = "";
    return liste;
  },

  /**
   * Was beim Laden der Seite von allein ins Feld darf. Fragt die Seite nur nach dem Passwort, zählt der Name, der auf der
   * Seite davor eingegeben wurde: Bei Google, Microsoft und Co. stünde sonst das Passwort vom falschen Konto da.
   */
  zumAusfuellen(logins, adresse, tab) {
    const name = tab ? this.eingabe(tab, adresse).toLowerCase() : "";
    return this.gueltige(logins, adresse).filter(l => !name || l.username.toLowerCase() == name);
  },

  merkeEingabe(tab, adresse, name) {
    const da = ort(adresse);
    if (da && name) eingaben.set(tab.top.id, { name, wo: da.basis || da.hostPort, zeit: Date.now() });
  },
  /** Der Name von der Seite davor, wenn sie zum selben Anbieter gehört und keine zehn Minuten her ist. */
  eingabe(tab, adresse) {
    const e = eingaben.get(tab.top.id), da = ort(adresse);
    return e && da && e.wo == (da.basis || da.hostPort) && Date.now() - e.zeit < 600_000 ? e.name : "";
  },
  /** Dasselbe in der Form, die Firefox beim Speichern erwartet: So landet das Passwort nicht ohne Namen in der Liste. */
  feldVonDavor(tab, adresse) {
    const value = this.eingabe(tab, adresse);
    return value ? { name: "", value } : null;
  },

  /** Zweite Zeile unter dem Namen. Leer heißt: der übliche Text von Firefox. */
  zeile: login => texte.get(login)?.text,

  /**
   * Für die Passwortliste. Im Heimnetz sagt die Adresse wenig, der Titel der Seite schon: „Home Assistant“ statt
   * 192.168.178.50:8123. Er steht im Verlauf, wenn du schon mal dort warst.
   */
  async bereiteListeVor(logins) {
    ueberholt.clear();
    const neueste = new Map();
    for (const x of logins.map(alter).sort(frischer)) {
      const konto = JSON.stringify([x.login.origin, x.login.httpRealm, x.login.username.toLowerCase()]);
      if (!neueste.has(konto)) neueste.set(konto, x.login.password);
      else if (neueste.get(konto) != x.login.password) ueberholt.add(x.login.guid);
    }

    const orte = new Set(logins.map(l => l.origin).filter(o => istHeimnetz(ort(o)?.host ?? "")));
    if (!orte.size) return;
    const db = await lazy.PlacesUtils.promiseDBConnection();
    for (const adresse of orte) {
      const [, vorne, hinten] = adresse.match(/^(\w+:\/\/)(.*)$/);
      const zeilen = await db.executeCached(
        `SELECT p.title FROM moz_origins o JOIN moz_places p ON p.origin_id = o.id
         WHERE o.prefix = :vorne AND o.host = :hinten AND p.title <> '' ORDER BY p.visit_count DESC LIMIT 20`,
        { vorne, hinten }
      );
      for (const zeile of zeilen) {
        // „Anmelden – Nextcloud“: Der Name vom Programm steht fast immer hinten
        const name = zeile.getResultByName("title").split(/\s+[|·•:–—-]\s+/).filter(t => !NICHTSSAGEND.test(t.trim())).at(-1)?.trim();
        if (!name || name.includes(hinten)) continue;
        namen.set(adresse, name.slice(0, 40));
        break;
      }
    }
  },
  titel: (login, adresse) => (namen.get(login.origin) ?? adresse) + (ueberholt.has(login.guid) ? " (älteres Passwort)" : ""),
};
