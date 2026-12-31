// Meldet dem Browser, wenn die Warnseite „Sichere Website nicht verfügbar“ aufgeht.
export class DrxHeimnetzChild extends JSWindowActorChild {
  handleEvent() {
    this.sendAsyncMessage("Heimnetz");
  }
}
