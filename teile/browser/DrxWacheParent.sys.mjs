// Browser-Seite: bekommt nur mit, dass jemand in ein Passwortfeld klickt oder tippt.
import { DrxWache } from "chrome://drx/content/DrxWache.sys.mjs";

export class DrxWacheParent extends JSWindowActorParent {
  receiveMessage({ name, data }) {
    const browser = this.browsingContext.top.embedderElement;
    if (!browser) return false;
    const uris = [browser.currentURI, this.manager.documentURI];
    if (name == "Passwortfeld") return DrxWache.passwortfeld(browser, uris);
    if (name == "Getippt" && typeof data == "string") DrxWache.getippt(browser, uris, data);
    return undefined;
  }
}
