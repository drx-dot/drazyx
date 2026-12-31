// Browser-Seite der Startseite: beantwortet ihre Fragen.
import { Drx } from "chrome://drx/content/Drx.sys.mjs";
import { DrxTresor } from "chrome://drx/content/DrxTresor.sys.mjs";
import { DrxWegwerf } from "chrome://drx/content/DrxWegwerf.sys.mjs";

export class AboutNewTabParent extends JSWindowActorParent {
  actorCreated() {
    Drx.anmelden(this);
  }
  didDestroy() {
    Drx.abmelden(this);
  }
  zeige(stand) {
    this.sendAsyncMessage("DrxNeu", this.passend(stand));
  }
  /** Private Fenster und Wegwerf-Tabs fahren ohne Licht und ohne eigenes Bild. */
  passend(stand) {
    const wegwerf = DrxWegwerf.ist(this.browsingContext.top.embedderElement);
    if (!wegwerf && !this.browsingContext.usePrivateBrowsing) return stand;
    return { ...stand, privat: !wegwerf, wegwerf, bild: false, zeigt: { ...stand.zeigt, wort: true } };
  }
  /** Neuer Tab: Cursor in die Lichtleiste, außer du tippst schon oben. */
  fokus(browser) {
    const { gBrowser, gURLBar, document } = browser.ownerDocument.defaultView;
    if (gBrowser?.selectedBrowser != browser || gURLBar.value || gURLBar.view.isOpen) return;
    if (document.activeElement == browser || gURLBar.focused) {
      browser.focus();
      this.sendAsyncMessage("DrxFokus");
    }
  }
  async receiveMessage({ name, data }) {
    if (name != "Drx") return null;
    const browser = this.browsingContext.top.embedderElement;
    if (!browser) return null; // der Tab ist schon zu
    switch (data.was) {
      case "bereit":
        Drx.pruefungOk();
        if (data.sichtbar) this.fokus(browser);
        return this.passend(await Drx.stand(!data.wieder));
      case "suche":
        return Drx.suche(data.text);
      case "vergiss":
        return Drx.vergiss(data.url);
      case "oeffne":
        return Drx.oeffne(browser, data);
      case "setze":
        return Drx.setze(data.name, data.wert, data.still);
      case "bild":
        return Drx.nimmBild(data.daten, data);
      case "tresor":
        return void DrxTresor.oeffne(browser, data.seite);
      case "tresorSpaeter":
        return DrxTresor.spaeter();
      case "keinUmzug":
        return DrxTresor.keinUmzug();
      case "sperren":
        return DrxTresor.sperre();
      case "passwoerter":
        return void browser.ownerDocument.defaultView.openTrustedLinkIn("about:logins", "tab");
      case "feedback":
        return Drx.schickeFeedback(data);
      case "feedbackSeite":
        return void Drx.oeffneFeedback(browser, data.text);
      case "kopiere":
        return Drx.kopiere(data.text);
      case "neustart":
        return Drx.neustart();
      case "gesehen":
        return Drx.gesehen(data.zeigen && browser.ownerDocument.defaultView);
      case "umzug":
        return void Drx.umzug(browser);
      case "einstellungen":
        return void browser.ownerDocument.defaultView.openPreferences();
    }
    return null;
  }
}

export { AboutNewTabParent as DrxPrivatParent };
