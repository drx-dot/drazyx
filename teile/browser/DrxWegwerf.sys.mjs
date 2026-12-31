// Wegwerf-Tab: mitten im normalen Fenster ein Tab, der mit den anderen nichts teilt. Er hat eigene Cookies und schreibt keinen
// Verlauf. Geht er zu, löscht Drazyx alles, was Webseiten darin abgelegt haben. Links aus ihm gehören dazu, bis der letzte Tab zu ist.

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, { AsyncShutdown: "resource://gre/modules/AsyncShutdown.sys.mjs" });

// Firefox kann Tabs voneinander trennen, dafür haben sie eine Nummer. Seine eigenen „Umgebungen“ zählt es von 1 an, ab hier
// gehören die Nummern zu Wegwerf-Tabs. In bauen.py steht dieselbe Zahl: Daran erkennt die Technik, was sie nicht merken soll.
const AB = 5_000_000;
const OFFEN = "drx.wegwerf.offen"; // was noch aufgeräumt werden muss. Stürzt Drazyx ab, passiert das beim nächsten Start
const START = "about:privatebrowsing";

const { prefs } = Services;
const offen = () => prefs.getStringPref(OFFEN, "").split(",").filter(Boolean).map(Number);
const merke = nummern => (nummern.length ? prefs.setStringPref(OFFEN, nummern.join()) : prefs.clearUserPref(OFFEN));

function raeume(nummer) {
  return new Promise(fertig => Services.clearData.deleteDataFromOriginAttributesPattern({ userContextId: nummer }, fertig)).then(() =>
    merke(offen().filter(n => n != nummer))
  );
}

function* tabs() {
  for (const win of Services.wm.getEnumerator("navigator:browser")) if (!win.closed) yield* win.gBrowser?.tabs ?? [];
}

export const DrxWegwerf = {
  ist: teil => Number(teil?.getAttribute("usercontextid")) >= AB,

  /** Einmal, sobald das erste Fenster steht. */
  starte() {
    const benutzt = new Set([...tabs()].map(t => t.userContextId));
    for (const nummer of offen()) if (!benutzt.has(nummer)) raeume(nummer);
    lazy.AsyncShutdown.profileBeforeChange.addBlocker("Drazyx: Wegwerf-Tabs", () => Promise.all(offen().map(raeume)));
  },

  oeffne(win, url = START, mehr = {}) {
    // Eine zufällige, damit nie zwei Tabs dieselbe bekommen. Über 2^31 dürfte sie nicht liegen, daran stürzt die Technik ab
    const nummer = AB + (crypto.getRandomValues(new Uint32Array(1))[0] % 2_000_000_000);
    merke([...offen(), nummer]);
    const wer = Services.scriptSecurityManager.getSystemPrincipal();
    return win.openLinkIn(url, "tab", { triggeringPrincipal: wer, inBackground: false, ...mehr, userContextId: nummer });
  },

  /** Für jedes neue Fenster: Tabs kennzeichnen, und aufräumen, wenn der letzte von ihnen zugeht. */
  hoerZu(win) {
    const { gBrowser, document } = win;
    if (!gBrowser || document.documentElement.hasAttribute("privatebrowsingmode")) return; // in privaten Fenstern ist schon alles so
    const zeichne = tab => tab.toggleAttribute("drx-wegwerf", this.ist(tab));
    const zeige = () => document.documentElement.toggleAttribute("drx-wegwerf", this.ist(gBrowser.selectedTab));
    const pruefe = nummern => {
      const benutzt = new Set([...tabs()].filter(t => !t.closing).map(t => t.userContextId));
      for (const n of nummern) if (n >= AB && !benutzt.has(n)) raeume(n);
    };
    gBrowser.tabs.forEach(zeichne);
    gBrowser.tabContainer.addEventListener("TabOpen", e => zeichne(e.target));
    gBrowser.tabContainer.addEventListener("TabSelect", zeige);
    // Erst wenn der Tab wirklich weg ist, sonst schreibt die Seite beim Schließen noch etwas hinterher. Zieht er nur in ein anderes
    // Fenster um, gibt es ihn dann dort schon
    gBrowser.tabContainer.addEventListener("TabClose", e => this.ist(e.target) && win.setTimeout(pruefe, 1500, [e.target.userContextId]));
    win.addEventListener("unload", () => Services.tm.dispatchToMainThread(() => pruefe(offen())), { once: true });
    zeige();
    this.menues(win);
  },

  menues(win) {
    const { document, gBrowser } = win;
    // Im Menü rechts oben, unter dem privaten Fenster
    const stelle = "#appMenu-new-private-window-button2";
    const danach = document.querySelector(stelle) ?? document.getElementById("appMenu-viewCache")?.content.querySelector(stelle);
    if (danach) {
      const eintrag = document.createXULElement("toolbarbutton");
      eintrag.id = "appMenu-drx-wegwerf";
      eintrag.className = "subviewbutton";
      eintrag.setAttribute("label", "Neuer Wegwerf-Tab");
      eintrag.setAttribute("shortcut", "Strg+Umschalt+X");
      eintrag.addEventListener("command", () => this.oeffne(win));
      danach.after(eintrag);
    }
    // Rechtsklick auf einen Link. Auch hier unter dem privaten Fenster, und nur, wenn Firefox das für diesen Link anbietet
    const privat = document.getElementById("context-openlinkprivate"), menue = document.getElementById("contentAreaContextMenu");
    if (privat) {
      const eintrag = document.createXULElement("menuitem");
      eintrag.id = "context-drx-wegwerf";
      eintrag.setAttribute("label", "Link in Wegwerf-Tab öffnen");
      eintrag.addEventListener("command", () => {
        const stand = win.gContextMenu, hinten = prefs.getBoolPref("browser.tabs.loadInBackground", true);
        this.oeffne(win, stand.linkURL, { ...stand._openLinkInParameters({ userContextId: AB }), inBackground: hinten });
      });
      privat.after(eintrag);
      menue.addEventListener("popupshowing", e => {
        if (e.target == menue) eintrag.hidden = privat.hidden;
      });
    }
    // Strg+Umschalt+X. Firefox hat dort den Wechsel der Schreibrichtung liegen, den es nur mit arabischen Texten gibt
    document.getElementById("key_switchTextDirection")?.remove();
    const satz = document.createXULElement("keyset"), taste = document.createXULElement("key");
    taste.id = "key_drxWegwerf";
    taste.setAttribute("key", "X");
    taste.setAttribute("modifiers", "accel,shift");
    taste.addEventListener("command", () => this.oeffne(win));
    satz.append(taste);
    document.getElementById("mainKeyset")?.after(satz);
  },
};
