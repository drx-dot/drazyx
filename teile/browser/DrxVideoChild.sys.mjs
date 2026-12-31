// YouTube fragt den Browser, welche Videoformate er kann. Bei AV1 sagt Drazyx hier nein, wenn die Grafikkarte es nicht selbst
// abspielt: Sonst rechnet der Prozessor. YouTube schickt dann VP9, und das können fast alle Karten.
export class DrxVideoChild extends JSWindowActorChild {
  handleEvent() {
    const seite = this.contentWindow.wrappedJSObject;
    for (const quelle of [seite.MediaSource, seite.ManagedMediaSource]) {
      if (!quelle) continue;
      const echt = quelle.isTypeSupported;
      Cu.exportFunction(art => !/\bav01\b/i.test(art) && echt.call(quelle, art), quelle, { defineAs: "isTypeSupported" });
    }
  }
}
