// Seiten-Seite der Startseite: reicht Fragen an den Browser weiter und Antworten zurück.
export class AboutNewTabChild extends JSWindowActorChild {
  async handleEvent(e) {
    if (e.type != "DrxFrage") return;
    const frage = JSON.parse(e.detail);
    const daten = await this.sendQuery("Drx", frage);
    this.antworte(frage.id, daten);
  }
  receiveMessage({ name, data }) {
    if (name == "DrxNeu") this.antworte(0, data);
    if (name == "DrxFokus") this.document.getElementById("eingabe")?.focus();
  }
  antworte(id, daten) {
    const fenster = this.contentWindow;
    if (!fenster) return;
    this.document.dispatchEvent(
      new fenster.CustomEvent("DrxAntwort", { detail: JSON.stringify({ id, daten: daten ?? null }) })
    );
  }
}

export { AboutNewTabChild as DrxPrivatChild };
