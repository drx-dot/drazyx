// Randlos: Die Webseite füllt das ganze Fenster, oben bleibt nur eine Lichtlinie. Geht die Maus an den oberen Rand, gleiten
// die Leisten darüber. Sie kommen auch von allein, wenn du in die Adresszeile springst, den Tab wechselst oder auf einer
// anderen Webseite landest. So siehst du immer, wo du bist.

const { prefs } = Services;
const AN = "drx.randlos";
const ERKLAERT = "drx.randlos.erklaert"; // wie oft der Hinweis schon da war

const RAND = 10; // so viele Pixel am oberen Rand reichen
const NACHLAUF = 350; // so lange bleiben die Leisten, wenn die Maus weg ist
// Fenster, die aus der Seite heraus aufgehen und nicht aus den Leisten
const AUS_DER_SEITE = "tooltip, #contentAreaContextMenu, #PopupAutoComplete, #ContentSelectDropdown, #ContentSelectDropdown *, #tab-preview-panel";

const fenster = new WeakMap();

class Randlos {
  #bis = 0;
  #takt = 0;
  #maus = false; // ist sie oben am Rand oder auf den Leisten?
  #offen = new Set();

  constructor(win) {
    this.win = win;
    this.wurzel = win.document.documentElement;
    this.leisten = win.gNavToolbox;
    const { gBrowser, document } = win;

    this.linie = document.createElement("div");
    this.linie.id = "drx-randlicht";
    this.leisten.after(this.linie);

    // Solange sich die Maus nicht bewegt hat, denkt Firefox, sie sei oben links in der Ecke
    let warte = 0, bewegt = false;
    win.addEventListener("mousemove", () => (bewegt = true), { capture: true, once: true });
    win.MousePosTracker.addListener({
      getMouseTargetRect: () => ({ left: 0, right: bewegt ? win.innerWidth : -1, top: -4, bottom: this.da ? this.leisten.clientHeight : RAND }),
      onMouseEnter: () => {
        this.#maus = true;
        warte = win.setTimeout(() => this.zeige(), 60); // wer nur vorbeistreift, will nichts von ihnen
      },
      onMouseLeave: () => {
        this.#maus = false;
        win.clearTimeout(warte);
      },
    });
    this.leisten.addEventListener("focusin", () => this.zeige());
    this.leisten.addEventListener("dragenter", () => this.zeige());
    this.leisten.addEventListener("AlertActive", () => this.zeige());
    win.addEventListener("DOMMenuBarActive", () => this.zeige());
    // Ein Fenster, das an einem Knopf hängt, geht dort auf, wo der Knopf gerade ist. Also müssen die Leisten sofort da sein
    win.addEventListener(
      "popupshowing",
      e => {
        const auf = e.target;
        if (!this.an || !win.XULPopupElement.isInstance(auf) || auf.matches(AUS_DER_SEITE) || auf.triggerNode?.closest?.("browser")) return;
        this.#offen.add(auf);
        this.zeige(0, true);
      },
      true
    );
    win.addEventListener("popuphidden", e => this.#offen.delete(e.target), true);

    gBrowser.tabContainer.addEventListener("TabSelect", () => {
      this.zeige(1200);
      this.setzeLinie();
    });
    for (const was of ["TabOpen", "TabClose", "TabMove"]) gBrowser.tabContainer.addEventListener(was, () => this.setzeLinie());
    win.addEventListener("resize", () => this.setzeLinie());
    let zuletzt = "";
    gBrowser.addProgressListener({
      onLocationChange: (fortschritt, _anfrage, uri) => {
        const ort = uri?.schemeIs("http") || uri?.schemeIs("https") ? uri.host : uri?.spec;
        if (fortschritt.isTopLevel && ort != zuletzt) this.zeige(2000);
        zuletzt = ort;
      },
    });
    this.stelleUm(true);
  }

  get an() {
    return this.wurzel.hasAttribute("drx-randlos");
  }
  get da() {
    return this.wurzel.hasAttribute("drx-leisten");
  }

  stelleUm(gleich = false) {
    const an = prefs.getBoolPref(AN, false);
    if (an == this.an) return;
    if (an) {
      this.wurzel.setAttribute("drx-leisten", ""); // erst mal bleiben sie stehen, dann gleiten sie weg
      this.wurzel.setAttribute("drx-randlos", "");
      this.setzeLinie();
      this.zeige(gleich ? 1500 : 500);
      if (!gleich) this.erklaere();
    } else {
      this.wurzel.removeAttribute("drx-randlos");
      this.wurzel.removeAttribute("drx-leisten");
      this.win.clearInterval(this.#takt);
      this.#takt = 0;
      this.hinweis?.remove();
    }
  }

  zeige(dauer = NACHLAUF, sofort = false) {
    if (!this.an) return;
    this.#bis = Math.max(this.#bis, Date.now() + dauer);
    if (sofort && !this.da) {
      this.wurzel.setAttribute("drx-sofort", "");
      this.wurzel.setAttribute("drx-leisten", "");
      this.leisten.getBoundingClientRect(); // jetzt gleich an ihren Platz
      this.win.requestAnimationFrame(() => this.wurzel.removeAttribute("drx-sofort"));
    }
    this.wurzel.setAttribute("drx-leisten", "");
    this.#takt ||= this.win.setInterval(() => this.#pruefe(), 100);
  }

  /** Braucht gerade noch jemand die Leisten? */
  get #gebraucht() {
    const { win, leisten } = this, { activeElement } = win.document;
    for (const auf of this.#offen) if (!auf.isConnected || auf.state == "closed") this.#offen.delete(auf);
    return (
      this.#maus ||
      this.#offen.size > 0 ||
      win.gURLBar?.view?.isOpen ||
      (Services.focus.activeWindow == win && leisten.contains(activeElement)) ||
      !!win.document.querySelector("#notifications-toolbar notification-message") ||
      this.wurzel.hasAttribute("customizing")
    );
  }

  #pruefe() {
    if (this.#gebraucht) this.#bis = Math.max(this.#bis, Date.now() + NACHLAUF);
    if (Date.now() < this.#bis) return;
    this.win.clearInterval(this.#takt);
    this.#takt = 0;
    this.setzeLinie();
    this.wurzel.removeAttribute("drx-leisten");
  }

  /** Die Linie am Rand liegt genau da, wo sonst der aktive Tab ist. */
  setzeLinie() {
    if (!this.an) return;
    this.win.requestAnimationFrame(() => {
      const { gBrowser, windowUtils, innerWidth } = this.win;
      let { left, width } = windowUtils.getBoundsWithoutFlushing(gBrowser.selectedTab.querySelector(".tab-stack") ?? gBrowser.selectedTab);
      if (gBrowser.tabContainer.getAttribute("orient") != "horizontal" || width < 24) [left, width] = [innerWidth / 2 - 60, 120];
      this.linie.style.transform = `translateX(${Math.round(left + 8)}px)`;
      this.linie.style.width = `${Math.round(width - 16)}px`;
    });
  }

  /** Bei den ersten Malen dazusagen, wie man wieder an die Leisten kommt. */
  erklaere() {
    const mal = prefs.getIntPref(ERKLAERT, 0);
    if (mal >= 3) return;
    prefs.setIntPref(ERKLAERT, mal + 1);
    const { document, setTimeout } = this.win;
    this.hinweis?.remove();
    this.hinweis = document.createElement("div");
    this.hinweis.id = "drx-hinweis";
    this.hinweis.setAttribute("role", "status");
    this.hinweis.textContent = "Maus an den oberen Rand holt die Leisten zurück. Strg+F11 schaltet Randlos wieder aus.";
    this.leisten.after(this.hinweis);
    const weg = this.hinweis;
    setTimeout(() => weg.setAttribute("weg", ""), 5000);
    setTimeout(() => weg.remove(), 5600);
  }
}

export const DrxRandlos = {
  schalte: () => prefs.setBoolPref(AN, !prefs.getBoolPref(AN, false)),

  /** Für jedes neue Fenster. Kleine Fenster, die eine Webseite ohne Leisten öffnet, haben nichts zu verstecken. */
  richteEin(win) {
    if (!win.gBrowser || !win.toolbar?.visible) return;
    fenster.set(win, new Randlos(win));
    this.taste(win);
    this.menue(win);
  },

  /** Einmal, ganz am Anfang. */
  starte() {
    prefs.addObserver(AN, () => {
      for (const win of Services.wm.getEnumerator("navigator:browser")) fenster.get(win)?.stelleUm();
    });
  },

  taste(win) {
    const { document } = win;
    const satz = document.createXULElement("keyset"), taste = document.createXULElement("key");
    taste.id = "key_drxRandlos";
    taste.setAttribute("keycode", "VK_F11");
    taste.setAttribute("modifiers", "accel");
    taste.addEventListener("command", () => this.schalte());
    satz.append(taste);
    document.getElementById("mainKeyset")?.after(satz);
  },

  /** Im Menü rechts oben, unter dem Spielmodus. */
  menue(win) {
    const { document } = win, stelle = "#appMenu-drx-spiel";
    const danach = document.querySelector(stelle) ?? document.getElementById("appMenu-viewCache")?.content.querySelector(stelle);
    if (!danach) return;
    const eintrag = document.createXULElement("toolbarbutton");
    eintrag.id = "appMenu-drx-randlos";
    eintrag.className = "subviewbutton";
    eintrag.setAttribute("label", "Randlos");
    eintrag.setAttribute("shortcut", "Strg+F11");
    eintrag.addEventListener("command", () => this.schalte());
    danach.after(eintrag);
    win.PanelUI.panel?.addEventListener("popupshowing", () => {
      eintrag.setAttribute("label", prefs.getBoolPref(AN, false) ? "Randlos ausschalten" : "Randlos");
    });
  },
};
