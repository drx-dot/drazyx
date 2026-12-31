// Browser-Seite: Eine Webseite wollte einen gefährlichen Befehl unterschieben, oder hat gerade etwas kopiert.
import { DrxWache } from "chrome://drx/content/DrxWache.sys.mjs";

export class DrxFalleParent extends JSWindowActorParent {
  receiveMessage({ name, data }) {
    const browser = this.browsingContext.top.embedderElement;
    if (!browser) return;
    if (name == "Kopiert") DrxWache.siehNach(browser, text => this.sendQuery("IstFalle", text));
    else if (name == "Falle" && typeof data == "string") DrxWache.falle(browser, data.slice(0, 8000));
  }
}
