// Sagt dem Browser Bescheid, wenn du in ein Passwortfeld klickst, und was du dort eintippst. Weiter als bis zum Browser selbst geht
// das nie: Er vergleicht es mit deinen gespeicherten Passwörtern.
//
// Es zählt nur, was wirklich von deiner Tastatur kommt oder was du einfügst, nie der Inhalt vom Feld. Den kann eine Seite selbst
// setzen: Sie könnte sonst Passwörter durchprobieren und an der Warnung merken, welches deins ist.

const HOECHSTENS = 256; // länger ist kein Passwort

/** Betrüger nehmen statt eines Passwortfelds gern ein gewöhnliches, in dem nur Punkte zu sehen sind. */
const istGeheim = (feld, fenster) =>
  /^(input|textarea)$/.test(feld?.localName) &&
  (feld.type == "password" || fenster.getComputedStyle(feld).getPropertyValue("-webkit-text-security") != "none");

export class DrxWacheChild extends JSWindowActorChild {
  feld = null;
  getippt = "";
  gefragt = []; // wann zuletzt

  handleEvent(e) {
    const feld = e.composedTarget; // findet das Feld auch, wenn die Seite es in einem Baustein versteckt
    if (!e.isTrusted || !istGeheim(feld, this.contentWindow)) return;
    if (e.type == "focusin" || feld != this.feld) {
      this.feld = feld;
      this.getippt = "";
      this.frage();
    }
    if (e.type != "focusin") this.tippt(feld, e);
  }

  /** Eine Seite kann den Cursor tausendmal pro Sekunde hin und her setzen. Die ersten Male reichen, sonst hängt der ganze Browser. */
  async frage() {
    const jetzt = Date.now();
    this.gefragt = this.gefragt.filter(zeit => jetzt - zeit < 10_000);
    if (this.gefragt.length >= 8) return;
    this.gefragt.push(jetzt);
    this.achtet = await this.sendQuery("Passwortfeld").catch(() => false);
  }

  tippt(feld, e) {
    // Ist das Feld leer oder alles darin markiert, fängt mit dieser Taste ein neues Passwort an
    if (feld.selectionEnd - feld.selectionStart >= feld.value.length) this.getippt = "";
    if (e.type == "keydown") {
      const befehl = (e.ctrlKey || e.altKey || e.metaKey) && !e.getModifierState("AltGraph");
      if (e.key == "Backspace") this.getippt = befehl ? "" : [...this.getippt].slice(0, -1).join("");
      else if (befehl || e.isComposing || [...e.key].length != 1) return;
      else this.getippt += e.key;
    } else {
      this.getippt += e.data ?? (e.clipboardData ?? e.dataTransfer)?.getData("text/plain") ?? "";
    }
    if (this.achtet && this.getippt.length > 5 && this.getippt.length <= HOECHSTENS) this.sendAsyncMessage("Getippt", this.getippt);
  }
}
