"use strict";
// Fenster für Hauptpasswort und Umzug. Die Arbeit macht DrxTresor.sys.mjs, hier ist nur die Oberfläche.

const { DrxTresor } = ChromeUtils.importESModule("chrome://drx/content/DrxTresor.sys.mjs");
const BITWARDEN = "https://addons.mozilla.org/de/firefox/addon/bitwarden-password-manager/";

window.addEventListener(
  "DOMContentLoaded",
  () => {
    const { seite: start, oeffne } = window.arguments[0];
    const $ = id => document.getElementById(id);
    let hier = null, wartet = 0;

    /** Fenster so hoch machen, wie der Inhalt gerade ist. Firefox springt dabei sonst ins erste Feld. */
    const passe = () => {
      const feld = document.activeElement;
      // Aufrunden, sonst zeigt Windows wegen eines halben Pixels Rollbalken
      document.documentElement.style.height = `${Math.ceil(document.body.getBoundingClientRect().height)}px`;
      window.resizeDialog?.();
      if (feld != document.body) feld.focus({ focusVisible: false });
    };
    const titel = text => {
      hier.querySelector("h1").textContent = text;
      passe();
    };

    /** Seite im Fenster wechseln. */
    function gehe(id) {
      clearTimeout(wartet);
      for (const teil of document.body.children) teil.hidden = teil.id != id;
      hier = $(id);
      fehler("");
      hier.querySelector("input[type=password], button.haupt:not([hidden], :disabled), footer button:not([hidden])")?.focus({ focusVisible: false });
      passe();
    }
    function fehler(text) {
      const zeile = hier.querySelector(".fehler");
      if (!zeile || zeile.textContent == text) return;
      zeile.textContent = text;
      passe();
    }
    const passwoerter = n => (n == 1 ? "1 Passwort" : `${n.toLocaleString("de-DE")} Passwörter`);

    /* ── Hauptpasswort ── */

    const alt = $("alt"), neu1 = $("neu1"), neu2 = $("neu2"), schuetzen = document.querySelector("#schutz .haupt");

    function schutz() {
      const da = DrxTresor.geschuetzt;
      gehe("schutz");
      titel(da ? "Hauptpasswort ändern" : "Passwörter schützen");
      $("stext").hidden = $("handy").hidden = da;
      $("altzeile").hidden = $("vergessen").hidden = $("entfernen").hidden = !da;
      $("neuname").textContent = da ? "Neues Hauptpasswort" : "Hauptpasswort";
      hier.querySelector(".ende").textContent = da ? "Abbrechen" : "Jetzt nicht";
      schuetzen.textContent = da ? "Ändern" : "Schützen";
      for (const feld of [alt, neu1, neu2]) feld.value = "";
      pruefe();
      passe();
      (da ? alt : neu1).focus();
    }

    /** Grob geschätzt, wie viele Bit jemand raten müsste. Muster und Allerweltswörter zählen kaum. */
    function bits(passwort) {
      const klein = passwort
        .toLowerCase()
        .replace(/passwor[td]|geheim|hallo|schatz|minecraft|discord|browser|qwert[zy]?|asdf|(19|20)\d\d/g, "x")
        .replace(/(.)\1+/gu, "$1");
      let laenge = 0;
      for (let i = 0; i < klein.length; i++) laenge += Math.abs(klein.charCodeAt(i) - klein.charCodeAt(i - 1)) == 1 ? 0.3 : 1;
      const vorrat = [[/\p{Ll}/u, 26], [/\p{Lu}/u, 26], [/\d/, 10], [/[^\p{L}\d]/u, 20]].reduce((n, [art, mehr]) => n + (art.test(passwort) ? mehr : 0), 0);
      return laenge * Math.log2(vorrat || 1);
    }

    function pruefe() {
      const kurz = neu1.value.length < 8, wert = bits(neu1.value);
      const wort = !neu1.value ? "" : kurz ? "zu kurz" : wert < 38 ? "leicht zu raten" : wert < 52 ? "geht" : wert < 68 ? "gut" : "stark";
      $("staerke").firstElementChild.textContent = wort;
      $("staerke").style.setProperty("--weit", Math.min(1, wert / 72));
      schuetzen.disabled = kurz || neu1.value != neu2.value || (!$("altzeile").hidden && !alt.value);
      $("entfernen").disabled = !alt.value;
      const ungleich = neu2.value && !neu1.value.startsWith(neu2.value);
      fehler(ungleich ? "Die beiden sind noch nicht gleich." : "");
    }
    $("schutz").addEventListener("input", pruefe);

    async function setze(neu) {
      schuetzen.disabled = $("entfernen").disabled = true;
      // Ein paar Sekunden dauert es mit Absicht: Genau so lange braucht auch, wer das Passwort knacken will, für jeden Versuch
      const warten = setTimeout(() => {
        gehe("arbeit");
        titel("Verschlüssele deine Passwörter …");
      }, 300);
      const zurueck = text => {
        if (hier.id != "schutz") gehe("schutz");
        pruefe();
        fehler(text);
      };
      try {
        if (!(await DrxTresor.aendere(alt.value, neu))) {
          clearTimeout(warten);
          zurueck("Das bisherige Hauptpasswort stimmt nicht.");
          alt.select();
          return alt.focus();
        }
      } catch (e) {
        clearTimeout(warten);
        console.error("Drazyx: Hauptpasswort", e);
        return zurueck("Das hat nicht geklappt. Starte Drazyx neu und versuch es noch mal.");
      }
      clearTimeout(warten);
      return neu
        ? fertig("Deine Passwörter sind geschützt", "Drazyx fragt nach dem Hauptpasswort, sobald du ein gespeichertes Passwort brauchst. Nach 15 Minuten Pause und im Standby sperrt es sie wieder.")
        : fertig("Hauptpasswort entfernt", "Deine Passwörter sind jetzt nicht mehr geschützt.", true);
    }
    $("schutz").addEventListener("submit", e => {
      e.preventDefault();
      setze(neu1.value);
    });
    $("entfernen").addEventListener("click", () => setze(""));
    $("schutz").querySelector(".ende").addEventListener("click", () => {
      if (!DrxTresor.geschuetzt) DrxTresor.spaeter();
      window.close();
    });
    $("ruecksetzen").addEventListener("click", () => gehe("neuanfang"));
    $("neuanfang").querySelector(".ende").addEventListener("click", schutz);
    $("neuanfang").addEventListener("submit", async e => {
      e.preventDefault();
      try {
        await DrxTresor.fangNeuAn();
        fertig("Alle Passwörter gelöscht", "Du kannst jetzt neue speichern und ein neues Hauptpasswort festlegen.");
      } catch (f) {
        console.error("Drazyx: Zurücksetzen", f);
        fehler("Das hat nicht geklappt. Starte Drazyx neu und versuch es noch mal.");
      }
    });
    $("bitwarden").addEventListener("click", () => {
      oeffne(BITWARDEN);
      window.close();
    });

    /* ── Aus anderen Browsern ── */

    async function quellen(meldung = "") {
      const liste = await DrxTresor.quellen();
      $("qtext").textContent = liste.length ? "Diese Browser hat Drazyx auf deinem PC gefunden." : "Auf diesem PC hat Drazyx keinen anderen Browser gefunden.";
      const zeile = (name, zusatz, klick) => {
        const li = document.createElement("li"), b = document.createElement("button"), i = document.createElement("i"), small = document.createElement("small");
        b.type = "button";
        i.textContent = name[0];
        small.textContent = zusatz;
        b.append(i, name, small);
        b.addEventListener("click", klick);
        li.append(b);
        return li;
      };
      $("liste").replaceChildren(
        ...liste.map(q =>
          q.profil
            ? zeile(q.name, q.anzahl === null ? "mit einem Klick" : passwoerter(q.anzahl), () => hole(q))
            : zeile(q.name, "über eine Datei", () => anleitung(q))
        ),
        zeile("Andere Datei", "CSV von einem Passwort-Manager", () => waehle())
      );
      gehe("quellen");
      fehler(meldung);
    }

    /** Passwörter ablegen geht nur, wenn Drazyx gerade nicht gesperrt ist. */
    async function offen() {
      if (await DrxTresor.entsperre()) return true;
      await quellen("Dafür braucht Drazyx dein Hauptpasswort.");
      return false;
    }

    async function hole(quelle, passwort) {
      if (!(await offen())) return;
      gehe("arbeit");
      titel(`Hole Passwörter aus ${quelle.name} …`);
      let ergebnis;
      try {
        ergebnis = await DrxTresor.uebernimm(quelle.profil, passwort);
      } catch (e) {
        console.error("Drazyx: Umzug", e);
        await quellen(`Das hat nicht geklappt. Schließ ${quelle.name} ganz und versuch es noch mal.`);
        return;
      }
      if (ergebnis.frage) return frageFremd(quelle, ergebnis.frage == "falsch");
      abschluss(ergebnis);
    }

    let fremd = null;
    function frageFremd(quelle, falsch) {
      fremd = quelle;
      gehe("fremd");
      titel(`${quelle.name} hat selbst ein Hauptpasswort`);
      hier.querySelector("label span").textContent = `Hauptpasswort von ${quelle.name}`;
      $("fremdpw").value = "";
      if (falsch) fehler("Das stimmt nicht.");
      passe();
    }
    $("fremd").addEventListener("submit", e => {
      e.preventDefault();
      if ($("fremdpw").value) hole(fremd, $("fremdpw").value);
    });

    let fund = null;
    const uebernehmen = document.querySelector("#datei .haupt");

    function zeigeFund(neu) {
      fund = neu;
      $("fund").textContent = neu ? `Gefunden: ${neu.name} (${passwoerter(neu.anzahl)})` : "";
      $("warten").hidden = !!neu;
      $("fund").hidden = !neu;
      uebernehmen.disabled = !neu;
      if (neu) uebernehmen.focus({ focusVisible: false });
      passe();
    }

    function anleitung(quelle) {
      gehe("datei");
      titel(`Aus ${quelle.name} übernehmen`);
      const edge = quelle.name == "Edge";
      $("dtext").textContent = `${quelle.name} gibt Passwörter nur als Datei heraus. Das dauert eine Minute:`;
      $("schritte").hidden = false;
      hier.querySelector(".wer").textContent = quelle.name;
      hier.querySelector("code").textContent = quelle.adresse;
      $("klicken").textContent = edge
        ? "Klick auf die drei Punkte und dann auf „Kennwörter exportieren“. Speichere die Datei im Ordner Downloads."
        : "Klick bei „Passwörter exportieren“ auf „Datei herunterladen“. Speichere sie im Ordner Downloads.";
      zeigeFund(null);
      $("kopieren").focus({ focusVisible: false });
      // Auch eine Datei, die schon ein paar Minuten da liegt, zählt
      const seit = Date.now() - 10 * 60_000;
      const suche = async () => {
        const neu = await DrxTresor.findeDatei(seit).catch(() => null);
        if (hier.id != "datei" || fund) return;
        if (neu) zeigeFund(neu);
        else wartet = setTimeout(suche, 1000);
      };
      suche();
    }
    $("kopieren").addEventListener("click", () => {
      Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString($("adresse").firstElementChild.textContent);
      $("kopieren").textContent = "Kopiert";
      setTimeout(() => ($("kopieren").textContent = "Kopieren"), 1800);
    });

    async function waehle() {
      const wahl = Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
      wahl.init(window.browsingContext, "Passwort-Datei wählen", Ci.nsIFilePicker.modeOpen);
      wahl.appendFilter("CSV-Datei", "*.csv");
      if ((await new Promise(fertig => wahl.open(fertig))) != Ci.nsIFilePicker.returnOK) return;
      const pfad = wahl.file.path, anzahl = await DrxTresor.leseDatei(pfad);
      if (hier.id != "datei") {
        gehe("datei");
        titel("Aus einer Datei übernehmen");
        $("dtext").textContent = "";
        $("schritte").hidden = true;
      }
      clearTimeout(wartet);
      zeigeFund(anzahl === null ? null : { pfad, name: wahl.file.leafName, anzahl });
      $("warten").hidden = true;
      fehler(anzahl === null ? "In dieser Datei stehen keine Passwörter, die Drazyx lesen kann." : "");
    }
    $("waehlen").addEventListener("click", waehle);
    $("datei").addEventListener("submit", async e => {
      e.preventDefault();
      if (!fund || !(await offen())) return;
      const { pfad } = fund;
      gehe("arbeit");
      titel("Übernehme Passwörter …");
      try {
        abschluss(await DrxTresor.uebernimmDatei(pfad, $("loeschen").checked));
      } catch (e) {
        console.error("Drazyx: Datei", e);
        await quellen("Diese Datei konnte Drazyx nicht lesen.");
      }
    });

    for (const knopf of document.querySelectorAll("footer .zurueck")) knopf.addEventListener("click", () => quellen());
    $("quellen").querySelector(".ende").addEventListener("click", () => window.close());

    /* ── Schluss ── */

    function abschluss({ neu, geaendert, da, zweite, ohneSeite, fehler: kaputt }) {
      const saetze = [];
      if (neu && geaendert) saetze.push(geaendert == 1 ? "1 hat Drazyx auf den neuen Stand gebracht." : `${geaendert} hat Drazyx auf den neuen Stand gebracht.`);
      if (da) saetze.push(da == 1 ? "1 war schon da." : `${da} waren schon da.`);
      if (zweite) saetze.push(`${zweite == 1 ? "Bei einem Konto" : `Bei ${zweite} Konten`} gab es zwei verschiedene Passwörter. Das zuletzt benutzte steht oben, das andere darunter.`);
      if (ohneSeite) saetze.push(ohneSeite == 1 ? "Ein Passwort gehört zu einer Handy-App ohne Webseite und ist nicht dabei." : `${ohneSeite} Passwörter gehören zu Handy-Apps ohne Webseite und sind nicht dabei.`);
      if (kaputt) saetze.push(kaputt == 1 ? "1 Eintrag war unvollständig." : `${kaputt} Einträge waren unvollständig.`);
      const kopf = neu ? `${passwoerter(neu)} übernommen` : geaendert ? `${passwoerter(geaendert)} aktualisiert` : zweite ? "Passwörter verglichen" : "Nichts Neues dabei";
      fertig(kopf, saetze.join(" "), true);
    }

    function fertig(ueberschrift, text, anbieten = false) {
      gehe("fertig");
      titel(ueberschrift);
      const schuetz = anbieten && !DrxTresor.geschuetzt && DrxTresor.kurz().anzahl > 0;
      const absatz = hier.querySelector("p");
      absatz.textContent = schuetz && !/entfernt/.test(ueberschrift) ? `${text} Schütz alle am besten gleich mit einem Hauptpasswort.`.trim() : text;
      absatz.hidden = !absatz.textContent;
      hier.querySelector(".haupt").hidden = !schuetz || /entfernt/.test(ueberschrift);
      hier.querySelector(".ende").textContent = hier.querySelector(".haupt").hidden ? "Fertig" : "Später";
      (hier.querySelector(".haupt:not([hidden])") ?? hier.querySelector(".ende")).focus({ focusVisible: false });
      passe();
    }
    $("fertig").querySelector(".ende").addEventListener("click", () => window.close());
    $("fertig").querySelector(".haupt").addEventListener("click", schutz);

    document.addEventListener("keydown", e => {
      if (e.key == "Escape") window.close();
      if (e.key != "Tab" || e.ctrlKey || e.altKey) return;
      // Mit Tab im Kreis durch dieses Fenster, nicht hinaus auf die Seite darunter
      const felder = [...hier.querySelectorAll("input, button")].filter(f => !f.disabled && f.checkVisibility());
      const ende = e.shiftKey ? felder[0] : felder.at(-1);
      if (document.activeElement == ende || !felder.includes(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? felder.at(-1) : felder[0])?.focus();
      }
    });
    if (start == "schutz") schutz();
    else document.mozSubdialogReady = quellen();
  },
  { once: true }
);
