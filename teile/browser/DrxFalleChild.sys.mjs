// Fängt ab, wenn eine Webseite einen gefährlichen Befehl in die Zwischenablage legt. Ob etwas wie so ein Befehl aussieht, prüft
// Drazyx auf deinem PC. Was du sonst kopierst, merkt es sich nicht und schickt es nirgendwohin.

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  istFalle: "chrome://drx/content/DrxBefehle.sys.mjs",
  siehtSoAus: "chrome://drx/content/DrxBefehle.sys.mjs",
});

const WEBSEITE = /^(web|file)/.test(Services.appinfo.remoteType ?? "");
let zuletzt = 0, zuletztKopiert = 0; // wann der Browser zuletzt Bescheid bekam

/**
 * Der Weg über navigator.clipboard. Es bleibt alles, wie die Seite es kennt, nur schaut Drazyx vorher auf den Text. Das passiert,
 * bevor das erste Skript läuft, und in jedem Rahmen: Sonst merkt sich eine Seite einfach vorher die echte Funktion.
 */
function haengeEin(fenster) {
  const seite = fenster.wrappedJSObject, vorlage = seite.Clipboard?.prototype; // gibt es nur auf HTTPS-Seiten
  if (!vorlage) return;
  const { writeText, write } = vorlage;
  const wache = () => {
    try {
      return fenster.windowGlobalChild.getActor("DrxFalle");
    } catch {
      return null; // in den Einstellungen gerade ausgeschaltet
    }
  };
  // Eine Seite soll nicht merken, dass hier Drazyx dazwischen sitzt: Auch das Echte lässt sich nicht mit „new“ aufrufen
  const nurRufen = (neu, name) => {
    if (neu) throw new seite.TypeError(`${name} is not a constructor`);
  };
  Cu.exportFunction(
    function (text) {
      nurRufen(new.target, "writeText");
      const angaben = Array.from(arguments);
      if (text && typeof text == "object") angaben[0] = `${Cu.waiveXrays(text)}`; // auch daraus macht Firefox einen Text
      if (typeof angaben[0] == "string" && wache()?.falle(angaben[0])) return seite.Promise.resolve();
      return Reflect.apply(writeText, this, angaben);
    },
    vorlage,
    { defineAs: "writeText" }
  );
  Cu.exportFunction(
    function (_teile) {
      nurRufen(new.target, "write");
      const fertig = Reflect.apply(write, this, Array.from(arguments));
      fertig.then(Cu.exportFunction(() => wache()?.siehNach(), seite), Cu.exportFunction(() => {}, seite));
      return fertig;
    },
    vorlage,
    { defineAs: "write" }
  );
}

export class DrxFalleChild extends JSWindowActorChild {
  handleEvent(e) {
    if (!WEBSEITE) return;
    if (e.type == "DOMWindowCreated") haengeEin(this.contentWindow);
    else this.kopiert(e);
  }

  /** Der alte Weg: die Seite markiert etwas und kopiert es, oder tauscht beim Kopieren den Text aus. */
  kopiert(e) {
    // Ein Eingabefeld kann markiert sein, ohne dass der Cursor darin steht
    const feld = [e.composedTarget, this.document.activeElement].find(el => typeof el?.value == "string" && el.selectionEnd > el.selectionStart);
    const text = e.defaultPrevented
      ? e.clipboardData.getData("text/plain")
      : feld
        ? feld.value.slice(feld.selectionStart, feld.selectionEnd)
        : String(this.contentWindow.getSelection());
    if (!text || !this.falle(text)) return void this.siehNach();
    e.preventDefault();
    e.clipboardData.clearData();
  }

  /** Was markiert aussieht und was wirklich kopiert wird, ist nicht immer dasselbe. Deshalb sieht der Browser gleich noch mal nach. */
  siehNach() {
    if (Date.now() - zuletztKopiert < 50) return; // er wartet sowieso einen Moment, bevor er nachsieht
    zuletztKopiert = Date.now();
    this.sendAsyncMessage("Kopiert");
  }

  receiveMessage({ data }) {
    return lazy.istFalle(data, this.zuSehen());
  }

  /** Hier kommt der Befehl gar nicht erst in die Zwischenablage. Eine Seite, die es dauernd probiert, meldet Drazyx nur jede Sekunde. */
  falle(text) {
    if (!lazy.siehtSoAus(text) || !lazy.istFalle(text, this.zuSehen())) return false;
    if (Date.now() - zuletzt > 1000) {
      zuletzt = Date.now();
      this.sendAsyncMessage("Falle", text.slice(0, 8000));
    }
    return true;
  }

  /** Alles, was gerade auf der Seite steht, auch drumherum, wenn sie nur ein Rahmen in einer anderen ist. */
  zuSehen() {
    const stuecke = [];
    for (let ort = this.browsingContext; ort; ort = ort.parent) if (ort.window) stuecke.push(...textIn(ort.window));
    return stuecke.join("\n");
  }
}

/** Auch in Eingabefeldern und in Bausteinen, die ihren Inhalt einkapseln. */
function textIn(fenster) {
  const { document, innerWidth, scrollY } = fenster, stuecke = [document.body?.innerText ?? ""];
  // Zum Kopieren legen Seiten gern ein Feld an, das weit neben dem Bildschirm steht oder durchsichtig ist. Das zählt nicht
  const imBild = el => {
    const { left, right, bottom, width, height } = el.getBoundingClientRect();
    const daneben = right <= 0 || left >= innerWidth || bottom + scrollY <= 0;
    return width > 80 && height > 10 && !daneben && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  for (const el of document.querySelectorAll("*")) {
    const innen = el.openOrClosedShadowRoot;
    if (innen) for (const kind of innen.children) stuecke.push(kind.innerText ?? "");
    if (/^(input|textarea)$/.test(el.localName) && el.value && imBild(el)) stuecke.push(el.value);
  }
  return stuecke;
}
