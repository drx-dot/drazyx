// Fängt ab, wenn eine Webseite einen gefährlichen Befehl in die Zwischenablage legt. Ob etwas wie so ein Befehl aussieht, prüft
// Drazyx auf deinem PC. Was du sonst kopierst, merkt es sich nicht und schickt es nirgendwohin.

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  istBefehl: "chrome://drx/content/DrxBefehle.sys.mjs",
  istFalle: "chrome://drx/content/DrxBefehle.sys.mjs",
  vielleicht: "chrome://drx/content/DrxBefehle.sys.mjs",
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
  const { writeText, write } = vorlage, { String: alsText, Promise: Versprechen, TypeError: Typfehler } = seite;
  const wache = () => {
    try {
      return fenster.windowGlobalChild.getActor("DrxFalle");
    } catch {
      return null; // in den Einstellungen gerade ausgeschaltet
    }
  };
  // Eine Seite soll nicht merken, dass hier Drazyx dazwischen sitzt: Auch das Echte lässt sich nicht mit „new“ aufrufen
  const nurRufen = (neu, name) => {
    if (neu) throw new Typfehler(`${name} is not a constructor`);
  };
  Cu.exportFunction(
    function (text) {
      nurRufen(new.target, "writeText");
      const angaben = Array.from(arguments);
      // Aus allem anderen macht Firefox einen Text, auch aus Funktionen. Passiert das schon hier, kann die Seite es sich danach nicht anders überlegen
      if (angaben.length && !/^(string|symbol)$/.test(typeof text)) {
        try {
          angaben[0] = alsText(Cu.waiveXrays(text));
        } catch (fehler) {
          return Versprechen.reject(fehler);
        }
      }
      if (typeof angaben[0] == "string" && wache()?.falle(angaben[0])) return Versprechen.resolve();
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
    return this.istFalle(data);
  }

  istFalle(text) {
    try {
      return lazy.istFalle(text, this.seite());
    } catch (e) {
      console.error("Drazyx: Zwischenablage", e);
      return lazy.istBefehl(text); // lieber einmal zu viel gewarnt
    }
  }

  /** Hier kommt der Befehl gar nicht erst in die Zwischenablage. Eine Seite, die es dauernd probiert, meldet Drazyx nur jede Sekunde. */
  falle(text) {
    if (!lazy.vielleicht(text) || !this.istFalle(text)) return false;
    if (Date.now() - zuletzt > 1000) {
      zuletzt = Date.now();
      this.sendAsyncMessage("Falle", text.slice(0, 8000));
    }
    return true;
  }

  /** Was auf der Seite steht, auch drumherum, wenn sie nur ein Rahmen in einer anderen ist. */
  seite() {
    const fenster = [];
    for (let ort = this.browsingContext; ort; ort = ort.parent) if (ort.window) fenster.push(ort.window);
    let stuecke = null;
    return {
      text: () => fenster.flatMap(textIn).join("\n"),
      zeigt: zeile => steht(zeile, (stuecke ??= fenster.map(stueckeIn))),
    };
  }
}

/** Auch in Eingabefeldern und in Bausteinen, die ihren Inhalt einkapseln. */
function textIn({ document }) {
  const stuecke = [document.body?.innerText ?? ""];
  for (const el of document.querySelectorAll("*")) {
    const innen = el.openOrClosedShadowRoot;
    if (innen) for (const kind of innen.children) stuecke.push(kind.innerText ?? "");
    if (/^(input|textarea)$/.test(el.localName) && el.value && lesbar(el)) stuecke.push(el.value);
  }
  return stuecke;
}

/* ── Kann man eine Zeile auf der Seite lesen? ── */

const ohneLuecken = text => text.replace(/\s+/g, "");

/** Alle Textstücke einer Seite hintereinander, und bei jedem, wo es herkommt. Farbiger Code besteht aus vielen kleinen. */
function stueckeIn({ document, NodeFilter }) {
  const liste = [];
  let alles = "";
  const nimm = (text, knoten) => {
    const kurz = ohneLuecken(text);
    if (kurz) liste.push({ von: alles.length, knoten }) && (alles += kurz);
  };
  const lauf = wurzel => {
    const gang = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let k = gang.currentNode; k && liste.length < 200_000; k = gang.nextNode()) {
      if (k.nodeType == k.TEXT_NODE) nimm(k.data, k);
      else if (/^(input|textarea)$/.test(k.localName)) nimm(k.value ?? "", k);
      if (k.openOrClosedShadowRoot) lauf(k.openOrClosedShadowRoot);
    }
  };
  if (document.body) lauf(document.body);
  return { alles, liste };
}

function steht(zeile, seiten) {
  const kurz = ohneLuecken(zeile);
  return seiten.some(({ alles, liste }) => {
    for (let ort = alles.indexOf(kurz), n = 0; ort >= 0 && n < 50; ort = alles.indexOf(kurz, ort + 1), n++) {
      const bis = ort + kurz.length;
      if (liste.every(({ von, knoten }, i) => von >= bis || (liste[i + 1]?.von ?? alles.length) <= ort || lesbar(knoten))) return true;
    }
    return false;
  });
}

const { colorToRGBA } = InspectorUtils; // kennt auch neue Schreibweisen wie „oklch(0.9 0.01 240)“

/**
 * Versteckt ist Text, der durchsichtig, winzig oder abgeschnitten ist, neben dem Bildschirm steht oder dieselbe Farbe wie der
 * Hintergrund hat. So tut eine Seite so, als stünde ein Befehl da, obwohl ihn niemand sieht.
 */
function lesbar(knoten) {
  const el = knoten.nodeType == knoten.TEXT_NODE ? (knoten.parentElement ?? knoten.getRootNode().host) : knoten;
  if (!el?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
  const fenster = el.ownerDocument.defaultView, stil = e => fenster.getComputedStyle(e);
  const { document, scrollX, scrollY, innerWidth } = fenster;
  const bereich = document.createRange();
  bereich.selectNodeContents(knoten);
  const kaesten = knoten == el ? [el.getBoundingClientRect()] : [...bereich.getClientRects()];
  const breit = Math.max(innerWidth, document.documentElement.scrollWidth);
  if (!kaesten.some(k => k.height >= 7 && k.width >= 2 && k.right + scrollX > 0 && k.bottom + scrollY > 0 && k.left + scrollX < breit)) return false;

  const { color, backgroundClip, colorScheme } = stil(el), schrift = colorToRGBA(color);
  const verlauf = !schrift || backgroundClip == "text"; // da kommt die Farbe der Buchstaben vom Hintergrund
  if (!verlauf && schrift.a < 0.3) return false;
  let sichtbar = 1, grund = null;
  for (let e = el; e; e = e.parentElement ?? e.getRootNode().host) {
    const s = stil(e), { width, height } = e.getBoundingClientRect();
    if ((sichtbar *= s.opacity) < 0.3) return false;
    if (s.overflowX != "visible" && s.display != "contents" && (width < 30 || height < 10)) return false;
    if (/rect\(0px, 0px|rect\(1px, 1px/.test(s.clip) || /inset\((50|100)%|circle\(0/.test(s.clipPath)) return false;
    if (grund === null && s.backgroundImage != "none") grund = false; // ein Bild: Da weiß Drazyx nicht, wie es dahinter aussieht
    const flaeche = colorToRGBA(s.backgroundColor);
    if (grund === null && flaeche?.a > 0.5) grund = flaeche;
  }
  // Ohne eigene Farbe ist eine Seite weiß, außer sie kann auch dunkel, oder sie steckt in einer anderen
  if (grund === null && fenster == fenster.top && !/dark/.test(colorScheme)) grund = { r: 255, g: 255, b: 255 };
  return verlauf || !grund || ["r", "g", "b"].some(teil => Math.abs(schrift[teil] - grund[teil]) > 24);
}
