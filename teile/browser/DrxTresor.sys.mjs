// Passwörter in Drazyx: Hauptpasswort, automatische Sperre und der Umzug aus anderen Browsern.

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import { clearTimeout, setTimeout } from "resource://gre/modules/Timer.sys.mjs";
import { DrxWache } from "chrome://drx/content/DrxWache.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AsyncShutdown: "resource://gre/modules/AsyncShutdown.sys.mjs",
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  Downloads: "resource://gre/modules/Downloads.sys.mjs",
  DrxUmzug: "chrome://drx/content/DrxUmzug.sys.mjs",
  ProfileKekPassword: "resource://gre/modules/ProfileKekPassword.sys.mjs",
  Sqlite: "resource://gre/modules/Sqlite.sys.mjs",
  Subprocess: "resource://gre/modules/Subprocess.sys.mjs",
});

const WINDOWS = AppConstants.platform == "win";
const ANZAHL = "drx.gemerkt.passwoerter";
const GESCHUETZT = "drx.gemerkt.geschuetzt";
const GEFRAGT = "drx.tresor.gefragt";
const SPAETER = "drx.tresor.wieder";
const ANGEBOT = "drx.gemerkt.quelle"; // Browser, aus dem man noch Passwörter holen könnte
const KEIN_UMZUG = "drx.tresor.keinumzug";
const PAUSE = "drx.tresor.pause"; // Minuten ohne Maus und Tastatur, dann sperrt Drazyx die Passwörter wieder. 0 heißt nie
const STARK = "drx.tresor.stark"; // mit wie vielen Durchläufen das Hauptpasswort gesichert ist

// So oft rechnet Drazyx, bis aus dem Hauptpasswort der Schlüssel wird. Firefox nimmt 10 000, das ist mit einer schnellen
// Grafikkarte schnell durchprobiert. Beim Entsperren kostet das eine Zehntelsekunde, beim Ändern ein paar Sekunden.
const DURCHLAEUFE = 600_000;

const heim = (...teile) => PathUtils.join(Services.dirsvc.get("Home", Ci.nsIFile).path, ...teile);
const roaming = (...teile) => PathUtils.join(Services.env.get("APPDATA") || heim("AppData", "Roaming"), ...teile);
const lokal = (...teile) => PathUtils.join(Services.env.get("LOCALAPPDATA") || heim("AppData", "Local"), ...teile);
const konfig = (...teile) => PathUtils.join(Services.env.get("XDG_CONFIG_HOME") || heim(".config"), ...teile);
const flatpak = (id, ...teile) => heim(".var", "app", id, ...teile);

/** Browser mit derselben Technik wie Drazyx: Da geht der Umzug mit einem Klick. */
const verwandte = () =>
  WINDOWS
    ? [
        ["Firefox", roaming("Mozilla", "Firefox")],
        ["Waterfox", roaming("Waterfox")],
        ["LibreWolf", roaming("librewolf")],
        ["Zen", roaming("zen")],
        ["Floorp", roaming("Floorp")],
      ]
    : [
        ["Firefox", konfig("mozilla", "firefox")],
        ["Firefox", heim(".mozilla", "firefox")],
        ["Firefox", heim("snap", "firefox", "common", ".mozilla", "firefox")],
        ["Firefox", flatpak("org.mozilla.firefox", "config", "mozilla", "firefox")],
        ["Firefox", flatpak("org.mozilla.firefox", ".mozilla", "firefox")],
        ["Waterfox", heim(".waterfox")],
        ["Waterfox", konfig("waterfox")],
        ["Waterfox", konfig("waterfox", "waterfox")],
        ["Waterfox", flatpak("net.waterfox.waterfox", ".waterfox")],
        ["LibreWolf", heim(".librewolf")],
        ["LibreWolf", konfig("librewolf", "librewolf")],
        ["LibreWolf", flatpak("io.gitlab.librewolf-community", ".librewolf")],
        ["Zen", heim(".zen")],
        ["Zen", flatpak("app.zen_browser.zen", ".zen")],
        ["Floorp", heim(".floorp")],
        ["Floorp", flatpak("one.ablaze.floorp", ".floorp")],
      ];

/** Alle auf Chrome-Basis geben ihre Passwörter nur selbst heraus, als Datei. */
const GOOGLE = "chrome://password-manager/settings";
const fremde = () =>
  WINDOWS
    ? [
        ["Chrome", GOOGLE, lokal("Google", "Chrome", "User Data")],
        ["Edge", "edge://settings/passwords", lokal("Microsoft", "Edge", "User Data")],
        ["Opera", "opera://password-manager/settings", roaming("Opera Software", "Opera Stable")],
        ["Opera GX", "opera://password-manager/settings", roaming("Opera Software", "Opera GX Stable")],
        ["Brave", "brave://password-manager/settings", lokal("BraveSoftware", "Brave-Browser", "User Data")],
        ["Vivaldi", "vivaldi://password-manager/settings", lokal("Vivaldi", "User Data")],
        ["Chromium", GOOGLE, lokal("Chromium", "User Data")],
      ]
    : [
        ["Chrome", GOOGLE, konfig("google-chrome")],
        ["Chrome", GOOGLE, flatpak("com.google.Chrome", "config", "google-chrome")],
        ["Chromium", GOOGLE, konfig("chromium")],
        ["Chromium", GOOGLE, flatpak("org.chromium.Chromium", "config", "chromium")],
        ["Edge", "edge://settings/passwords", konfig("microsoft-edge")],
        ["Edge", "edge://settings/passwords", flatpak("com.microsoft.Edge", "config", "microsoft-edge")],
        ["Opera", "opera://password-manager/settings", konfig("opera")],
        ["Opera", "opera://password-manager/settings", flatpak("com.opera.Opera", "config", "opera")],
        ["Brave", "brave://password-manager/settings", konfig("BraveSoftware", "Brave-Browser")],
        ["Brave", "brave://password-manager/settings", flatpak("com.brave.Browser", "config", "BraveSoftware", "Brave-Browser")],
        ["Vivaldi", "vivaldi://password-manager/settings", konfig("vivaldi")],
        ["Vivaldi", "vivaldi://password-manager/settings", flatpak("com.vivaldi.Vivaldi", "config", "vivaldi")],
      ];

/** Der Schlüsselbund, in dem der Schlüssel für alle gespeicherten Passwörter liegt. */
const bund = () => Cc["@mozilla.org/security/internalkeytoken;1"].createInstance(Ci.nsIPKCS11Token);

const istFalschesPasswort = e => {
  const dienst = Cc["@mozilla.org/nss_errors_service;1"].getService(Ci.nsINSSErrorsService);
  return e.result == dienst.getXPCOMFromNSSError(Ci.nsINSSErrorsService.NSS_SEC_ERROR_BASE + 15) || e.result == Cr.NS_ERROR_ABORT;
};

let melde = () => {};
let zaehlt = 0;
let uhr = 0; // Sekunden, nach denen gerade gesperrt wird
let nimmtAuf = false;
let getippt = ""; // das Hauptpasswort, solange es noch verstärkt werden muss, sonst leer

export const DrxTresor = {
  /** Einmal beim Start. Lädt nichts vor, das den Start bremst. */
  starte(beiAenderung) {
    melde = beiAenderung;
    Services.env.set("NSS_MIN_MP_PBE_ITERATION_COUNT", String(DURCHLAEUFE));
    Services.obs.addObserver(this, "passwordmgr-storage-changed");
    Services.obs.addObserver(this, "sleep_notification");
    this.stelleUhr();
    Services.prefs.addObserver(PAUSE, () => this.stelleUhr());
    setTimeout(() => this.zaehle(), 4000);
  },

  stelleUhr() {
    const dienst = Cc["@mozilla.org/widget/useridleservice;1"].getService(Ci.nsIUserIdleService);
    if (uhr) dienst.removeIdleObserver(this, uhr);
    uhr = 60 * Services.prefs.getIntPref(PAUSE, 15);
    if (uhr) dienst.addIdleObserver(this, uhr);
  },

  observe(_, was, daten) {
    if (was == "idle") {
      this.sperre();
    } else if (was == "sleep_notification") {
      if (uhr) this.sperre(); // wer „Nie“ gewählt hat, will das auch hier nicht
    } else if (was == "passwordmgr-storage-changed" && !nimmtAuf) {
      clearTimeout(zaehlt);
      zaehlt = setTimeout(async () => {
        await this.zaehle();
        if (daten == "addLogin") this.frageEinmal();
      }, 400);
    }
  },

  /* ── Stand ── */

  get geschuetzt() {
    return bund().hasPassword;
  },
  /** Kommt Drazyx gerade ohne zu fragen an die Passwörter? */
  get offen() {
    const b = bund();
    return !b.hasPassword || b.isLoggedIn;
  },

  /** Für die Startseite, aus dem Gedächtnis. */
  kurz() {
    const anzahl = Services.prefs.getIntPref(ANZAHL, 0), geschuetzt = Services.prefs.getBoolPref(GESCHUETZT, false);
    const mahnen = anzahl > 0 && !geschuetzt && Date.now() / 1000 > Services.prefs.getIntPref(SPAETER, 0);
    return { anzahl, geschuetzt, mahnen, angebot: anzahl ? "" : Services.prefs.getStringPref(ANGEBOT, "") };
  },

  async zaehle() {
    await Services.logins.initializationPromise;
    const vorher = JSON.stringify(this.kurz());
    const anzahl = await Services.logins.countLoginsAsync("", "", "");
    const suchen = !anzahl && !Services.prefs.getBoolPref(KEIN_UMZUG, false);
    Services.prefs.setIntPref(ANZAHL, anzahl);
    Services.prefs.setBoolPref(GESCHUETZT, this.geschuetzt);
    Services.prefs.setStringPref(ANGEBOT, suchen ? ((await this.quellen())[0]?.name ?? "") : "");
    if (JSON.stringify(this.kurz()) != vorher) melde();
  },

  /** „Später“: In zwei Wochen fragt die Startseite noch mal. */
  spaeter() {
    Services.prefs.setIntPref(SPAETER, Math.round(Date.now() / 1000) + 14 * 86_400);
    melde();
  },

  /** Wer nichts mitnehmen will, wird nicht noch mal gefragt. */
  keinUmzug() {
    Services.prefs.setBoolPref(KEIN_UMZUG, true);
    Services.prefs.setStringPref(ANGEBOT, "");
    melde();
  },

  /** Direkt nach dem ersten gespeicherten Passwort, genau einmal. */
  frageEinmal() {
    if (this.geschuetzt || Services.prefs.getBoolPref(GEFRAGT, false)) return;
    const browser = lazy.BrowserWindowTracker.getTopWindow({ private: false })?.gBrowser?.selectedBrowser;
    if (browser) this.oeffne(browser, "schutz");
  },

  oeffne(browser, seite) {
    const fenster = browser.ownerDocument.defaultView;
    if (seite == "schutz") Services.prefs.setBoolPref(GEFRAGT, true);
    fenster.gBrowser.getTabDialogBox(browser).open(
      "chrome://drx/content/tresor.html",
      { features: "resizable=no", modalType: Ci.nsIPrompt.MODAL_TYPE_CONTENT, allowDuplicateDialogs: false },
      { seite, oeffne: url => fenster.openTrustedLinkIn(url, "tab") }
    );
  },

  /* ── Hauptpasswort ── */

  async sperre() {
    const b = bund();
    if (!b.hasPassword || !b.isLoggedIn) return;
    getippt = "";
    DrxWache.vergissPasswoerter();
    await b.logout();
  },

  /** Falls gerade gesperrt: nach dem Hauptpasswort fragen. */
  async entsperre() {
    if (!this.offen) await bund().login().catch(() => {});
    return this.offen;
  },

  /**
   * Setzt, ändert oder entfernt (neu = "") das Hauptpasswort. Gleiche Reihenfolge wie in Mozillas eigenem
   * Dialog: erst der Zusatzschlüssel vom Profil, der lässt sich zurückdrehen, dann der Schlüsselbund.
   * Gibt false zurück, wenn das alte nicht stimmt.
   */
  async aendere(alt, neu) {
    const b = bund(), zusatz = lazy.ProfileKekPassword;
    let gedreht = false;
    try {
      if (!b.hasPassword || (await zusatz.exists())) {
        await zusatz.update(alt, neu);
        gedreht = true;
      }
      await b.changePassword(alt, neu);
    } catch (e) {
      if (gedreht) await zusatz.update(neu, alt).catch(console.error);
      if (istFalschesPasswort(e)) return false;
      throw e;
    }
    if (neu && alt != neu) Services.prefs.setIntPref(STARK, DURCHLAEUFE);
    await this.zaehle();
    return true;
  },

  /**
   * Bis Version 2.2 war das Hauptpasswort nur so gut gesichert wie bei Firefox. Verstärken geht nur, wenn Drazyx es gerade kennt,
   * also direkt nachdem du es eingetippt hast. Von dort kommt es hierher (siehe bauen.py). Das Rechnen dauert ein paar
   * Sekunden, und so lange kämen Webseiten nicht an Passwörter. Deshalb wartet Drazyx, bis du kurz nichts machst.
   */
  merkeEingabe(passwort) {
    if (Services.prefs.getIntPref(STARK, 0) >= DURCHLAEUFE) return;
    const dienst = Cc["@mozilla.org/widget/useridleservice;1"].getService(Ci.nsIUserIdleService), schon = !!getippt;
    getippt = passwort;
    if (schon) return;
    const ruhe = {
      observe: (_, was) => {
        if (was != "idle") return;
        dienst.removeIdleObserver(ruhe, 6);
        this.verstaerke(getippt).catch(e => console.error("Drazyx: Hauptpasswort verstärken", e));
        getippt = "";
      },
    };
    dienst.addIdleObserver(ruhe, 6);
  },

  async verstaerke(passwort) {
    if (!passwort || !this.geschuetzt || !this.offen) return;
    const arbeit = (async () => (await this.durchlaeufe()) >= DURCHLAEUFE || (await this.aendere(passwort, passwort)))();
    // Geht Drazyx gerade zu, wartet es darauf
    lazy.AsyncShutdown.profileBeforeChange.addBlocker("Drazyx: Hauptpasswort verstärken", arbeit.catch(() => {}));
    if (await arbeit) Services.prefs.setIntPref(STARK, DURCHLAEUFE);
  },

  /** Steht im Schlüsselbund neben dem Salz: PBKDF2, dahinter 32 Byte Salz und die Zahl. */
  async durchlaeufe() {
    const db = await lazy.Sqlite.openConnection({ path: PathUtils.join(PathUtils.profileDir, "key4.db"), readOnly: true });
    try {
      const [zeile] = await db.execute("SELECT item2 FROM metaData WHERE id = 'password'");
      const daten = Uint8Array.from(zeile.getResultByIndex(0)), kennung = "06092a864886f70d01050c30";
      const ab = daten.toHex().indexOf(kennung) / 2 + kennung.length / 2 + 1, zahl = ab + 2 + daten[ab + 1];
      return daten.slice(zahl + 2, zahl + 2 + daten[zahl + 1]).reduce((summe, b) => summe * 256 + b, 0);
    } finally {
      await db.close();
    }
  },

  /** Hauptpasswort vergessen: Schlüsselbund neu anlegen. Alles, was damit verschlüsselt war, ist weg. */
  async fangNeuAn() {
    await lazy.ProfileKekPassword.discard();
    await bund().reset();
    await Services.logins.removeAllUserFacingLoginsAsync();
    await this.zaehle();
  },

  /* ── Aus anderen Browsern ── */

  async quellen() {
    const liste = [];
    const schon = name => liste.some(q => q.name == name);
    for (const [name, ordner] of verwandte()) {
      if (schon(name)) continue;
      const profil = await this.profilIn(ordner);
      if (profil) liste.push({ name, profil, anzahl: await this.anzahlIn(profil) });
    }
    for (const [name, adresse, ordner] of fremde()) {
      if (!schon(name) && (await IOUtils.exists(ordner))) liste.push({ name, adresse });
    }
    return liste;
  },

  /** Das Profil mit Passwörtern, das der Browser zuletzt benutzt hat. */
  async profilIn(ordner) {
    const ini = PathUtils.join(ordner, "profiles.ini");
    if (!(await IOUtils.exists(ini))) return null;
    const gefunden = [];
    for (const [, relativ] of (await IOUtils.readUTF8(ini)).matchAll(/^(?:Path|Default)=(.*[^\d\r\n].*)$/gm)) {
      const absolut = WINDOWS ? /^[a-z]:/i.test(relativ) : relativ.startsWith("/");
      const pfad = absolut ? relativ : PathUtils.joinRelative(ordner, WINDOWS ? relativ.replaceAll("/", "\\") : relativ);
      if (pfad == PathUtils.profileDir || !(await IOUtils.exists(PathUtils.join(pfad, "key4.db")))) continue;
      for (const datei of ["logins.json", "logins.db"]) {
        const info = await IOUtils.stat(PathUtils.join(pfad, datei)).catch(() => null);
        if (info) gefunden.push({ pfad, zeit: info.lastModified });
      }
    }
    return gefunden.sort((a, b) => b.zeit - a.zeit)[0]?.pfad ?? null;
  },

  async anzahlIn(profil) {
    try {
      return (await IOUtils.readJSON(PathUtils.join(profil, "logins.json"))).logins.length;
    } catch {
      return null; // steht in der neueren Datenbank, zählt dann später mit
    }
  },

  /**
   * Passwörter aus Firefox, Waterfox und Co. holen. Lesen kann sie nur die Technik von Firefox selbst. Deshalb
   * öffnet ein zweites, unsichtbares Drazyx eine Kopie vom Schlüsselbund und reicht sie verschlüsselt herüber.
   * Am anderen Browser ändert sich nichts, und die Kopie ist danach wieder weg.
   */
  async uebernimm(profil, passwort = "") {
    const ordner = await IOUtils.createUniqueDirectory(PathUtils.tempDir, "drx-umzug", 0o700);
    try {
      const daten = await this.lassLesen(profil, ordner, passwort);
      if (daten.frage) return daten;
      return await this.nimmAuf(() => lazy.DrxUmzug.nimmAuf(daten.logins));
    } finally {
      await IOUtils.remove(ordner, { recursive: true, ignoreAbsent: true, retryReadonly: true }).catch(console.error);
    }
  },

  async lassLesen(profil, ordner, passwort) {
    // Firefox zieht gerade um: Meistens liegen die Passwörter in logins.json, bei manchen schon in der Datenbank
    const einstellungen = await IOUtils.readUTF8(PathUtils.join(profil, "prefs.js")).catch(() => "");
    const datenbank = /^user_pref\("signon\.storage\.rust\.active", true\)/m.test(einstellungen);
    for (const datei of datenbank ? ["key4.db", "logins.db"] : ["key4.db"]) {
      const db = await lazy.Sqlite.openConnection({ path: PathUtils.join(profil, datei), readOnly: true });
      try {
        await db.backup(PathUtils.join(ordner, datei));
      } finally {
        await db.close();
      }
    }
    if (datenbank) {
      const an = ["enabled", "active"].map(n => `user_pref("signon.storage.rust.${n}", true);\n`).join("");
      await IOUtils.writeUTF8(PathUtils.join(ordner, "user.js"), an);
    } else {
      await IOUtils.copy(PathUtils.join(profil, "logins.json"), PathUtils.join(ordner, "logins.json"));
    }

    const programm = Services.dirsvc.get("XREExeF", Ci.nsIFile).path;
    const geheim = crypto.getRandomValues(new Uint8Array(32)).toHex();
    const paket = PathUtils.join(ordner, "drx-paket");
    const umgebung = { DRX_HERGABE: paket, DRX_HERGABE_GEHEIM: geheim, DRX_HERGABE_PASSWORT: passwort };
    if (!WINDOWS) umgebung.XUL_APP_FILE = PathUtils.join(Services.dirsvc.get("XCurProcD", Ci.nsIFile).path, "application.ini");
    const lauf = await lazy.Subprocess.call({
      command: programm,
      arguments: [...(WINDOWS ? ["-wait-for-browser"] : []), "--headless", "--no-remote", "--profile", ordner, "about:blank"],
      environment: umgebung,
      environmentAppend: true,
      stderr: "ignore",
    });
    const frist = setTimeout(() => lauf.kill(0), 90_000);
    await lauf.wait();
    clearTimeout(frist);
    const verpackt = await IOUtils.read(paket);
    const klar = await crypto.subtle.decrypt({ name: "AES-GCM", iv: verpackt.subarray(0, 12) }, await this.schluessel(geheim), verpackt.subarray(12));
    const antwort = JSON.parse(new TextDecoder().decode(klar));
    if (antwort.fehler) throw new Error(antwort.fehler);
    return antwort;
  },

  schluessel(geheim) {
    return crypto.subtle.importKey("raw", Uint8Array.fromHex(geheim), "AES-GCM", false, ["encrypt", "decrypt"]);
  },

  /** Läuft im unsichtbaren zweiten Drazyx: lesen, verpacken, beenden. */
  async gibHer() {
    const [paket, geheim, passwort] = ["", "_GEHEIM", "_PASSWORT"].map(n => {
      const wert = Services.env.get("DRX_HERGABE" + n);
      Services.env.set("DRX_HERGABE" + n, "");
      return wert;
    });
    let antwort;
    try {
      const b = bund();
      // In der Kopie das fremde Hauptpasswort wegnehmen. Stimmt es nicht, muss Drazyx danach fragen.
      if (b.hasPassword && !(await b.changePassword(passwort, "").then(() => true, e => !istFalschesPasswort(e)))) {
        antwort = { frage: passwort ? "falsch" : "hauptpasswort" };
      } else {
        await Services.logins.initializationPromise;
        const felder = ["origin", "formActionOrigin", "httpRealm", "username", "password", "usernameField", "passwordField", "guid", "timeCreated", "timeLastUsed", "timePasswordChanged", "timesUsed"];
        const logins = (await Services.logins.getAllLogins())
          .map(l => l.QueryInterface(Ci.nsILoginMetaInfo))
          .filter(l => /^https?:/.test(l.origin))
          .map(l => Object.fromEntries(felder.map(f => [f, l[f]])));
        antwort = { logins };
      }
    } catch (e) {
      antwort = { fehler: String(e) };
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const verpackt = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await this.schluessel(geheim), new TextEncoder().encode(JSON.stringify(antwort)));
    await IOUtils.write(paket, new Uint8Array([...iv, ...new Uint8Array(verpackt)]));
    Services.startup.quit(Ci.nsIAppStartup.eForceQuit);
  },

  /** Beim Übernehmen kommen viele auf einmal. Erst danach zählen und nicht nach dem Hauptpasswort fragen: Das macht das Fenster selbst. */
  async nimmAuf(arbeit) {
    nimmtAuf = true;
    try {
      return await arbeit();
    } finally {
      nimmtAuf = false;
      await this.zaehle();
    }
  },

  /* ── Passwort-Dateien ── */

  /** Die neueste Passwort-Datei, die seit „seit“ in Downloads, auf dem Desktop oder in Dokumente gelandet ist. */
  async findeDatei(seit) {
    const ordner = new Set(["Downloads", "Desktop", "Schreibtisch", "Documents", "Dokumente"].map(name => heim(name)));
    for (const finde of ["getSystemDownloadsDirectory", "getPreferredDownloadsDirectory"]) {
      await lazy.Downloads[finde]().then(pfad => ordner.add(pfad), () => {});
    }
    for (const name of ["Desk", "Docs"]) {
      try {
        ordner.add(Services.dirsvc.get(name, Ci.nsIFile).path);
      } catch {}
    }
    const neu = [];
    for (const o of ordner) {
      for (const pfad of await IOUtils.getChildren(o).catch(() => [])) {
        if (!/\.csv$/i.test(pfad)) continue;
        const info = await IOUtils.stat(pfad).catch(() => null);
        if (info?.type == "regular" && info.lastModified >= seit && info.size > 0) neu.push({ pfad, zeit: info.lastModified });
      }
    }
    for (const { pfad } of neu.sort((a, b) => b.zeit - a.zeit)) {
      const anzahl = await this.leseDatei(pfad);
      if (anzahl !== null) return { pfad, name: PathUtils.filename(pfad), anzahl };
    }
    return null;
  },

  /** Wie viele Passwörter in der Datei stehen, oder null, wenn es keine Passwort-Datei ist. */
  leseDatei: pfad => lazy.DrxUmzug.lies(pfad).then(zeilen => zeilen?.length ?? null),

  async uebernimmDatei(pfad, loeschen) {
    const ergebnis = await this.nimmAuf(() => lazy.DrxUmzug.ausDatei(pfad, fremde().map(([, , ordner]) => ordner)));
    if (loeschen) await IOUtils.remove(pfad, { ignoreAbsent: true });
    return ergebnis;
  },
};
