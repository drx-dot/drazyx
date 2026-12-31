"use strict";
// Das Fenster zu einem heruntergeladenen Programm. Wann es kommt, entscheidet DrxLader.sys.mjs.

window.addEventListener(
  "DOMContentLoaded",
  () => {
    const { funde, beiNeuen, entschieden, loesche, virustotal, merke } = window.arguments[0], $ = id => document.getElementById(id);
    const darf = "Startest du es, darf es auf deinem PC alles: Passwörter lesen, dein Discord übernehmen, Dateien löschen.";

    /** Die Endung hervorheben: Sie entscheidet, was beim Öffnen passiert. */
    const mitEndung = (name, hell = true) => {
      const punkt = name.lastIndexOf("."), endung = document.createElement("mark");
      endung.textContent = name.slice(punkt);
      return hell ? [name.slice(0, punkt), endung] : [name];
    };
    const zeile = (...inhalt) => {
      const e = document.createElement("div");
      e.append(...inhalt);
      return e;
    };

    const zeige = () => {
      // Die gefährlichste bestimmt, was da steht
      const alle = funde(), viele = alle.length > 1, { was, name, von, haus, drin, verkleidet, streng, mod } = alle.find(f => f.streng) ?? alle[0];
      const wer = streng ? `Über ${von} kann dir jeder alles schicken.` : haus ? `Auf ${von} kann jeder etwas hochladen.` : "";
      const [titel, text] = {
        programm: ["Das ist ein Programm", `${wer} ${mod ? "Auch Mods sind Programme. " : ""}${darf}`],
        archiv: ["Da steckt ein Programm drin", `${wer} ${darf}`],
        verkleidet: [`Das ist kein ${verkleidet}`, `Die Datei tut nur so. In Wirklichkeit ist sie ein Programm. ${darf}`],
        gesperrt: ["Das Archiv ist abgeschlossen", `${wer} Mit einem Passwort davor kommt es an jedem Virenscanner vorbei. Ist ein Programm drin, darf es auf deinem PC alles.`],
        blind: ["Vorsicht mit dem Archiv", `${wer} Drazyx kann nicht hineinsehen. Ist ein Programm drin, darf es auf deinem PC alles.`],
      }[was];
      $("titel").textContent = viele ? `${alle.length} Dateien, bei denen du aufpassen solltest` : titel;
      $("text").textContent = viele ? `${wer} In allen können Programme stecken. Startest du eins, darf es auf deinem PC alles: Passwörter lesen, dein Discord übernehmen, Dateien löschen.`.trim() : text.trim();
      $("masche").hidden = !streng;
      document.documentElement.classList.toggle("ruhig", !streng);

      const hell = f => !/^(gesperrt|blind|archiv)$/.test(f.was);
      $("dateiname").textContent = viele ? "Dateien" : "Datei";
      $("datei").classList.toggle("viele", viele);
      if (viele) {
        const rest = alle.length > 5 ? alle.length - 4 : 0;
        $("datei").replaceChildren(...alle.slice(0, rest ? 4 : 5).map(f => zeile(...mitEndung(f.name, hell(f)))), rest ? `und ${rest} weitere` : "");
      } else {
        $("datei").replaceChildren(...mitEndung(name, hell(alle[0])), ...(drin ? [zeile("└ ", ...mitEndung(drin))] : []));
      }
      const orte = [...new Set(alle.map(f => f.von).filter(Boolean))];
      $("wo").textContent = orte.slice(0, 3).join(", ") + (orte.length > 3 ? " …" : "");
      $("wo").hidden = $("woname").hidden = !orte.length;
      $("merkzeile").hidden = streng || orte.length != 1;
      $("merkzeile").querySelector("span").textContent = `Bei ${von} nicht mehr fragen`;

      // Der Virenscanner kann nur eine auf einmal ansehen
      $("fragen").hidden = viele;
      $("loeschen").textContent = viele ? "Alle löschen" : "Löschen";
      $("behalten").textContent = viele ? "Alle behalten" : "Behalten";
      $("loeschen").classList.toggle("haupt", viele);
    };
    zeige();

    const seit = performance.now(), wach = () => performance.now() - seit > 700;
    const passe = () => {
      document.documentElement.style.height = `${Math.ceil(document.body.getBoundingClientRect().height)}px`;
      window.resizeDialog?.();
    };
    const versuche = async tu => {
      try {
        await tu();
        return true;
      } catch (e) {
        console.error("Drazyx: Download", e);
        document.querySelector(".fehler").textContent = "Das ging nicht. Liegt die Datei noch da?";
        passe();
        return false;
      }
    };
    const zu = () => {
      entschieden();
      window.close();
    };
    $("loeschen").addEventListener("click", async () => wach() && (await versuche(loesche)) && zu());
    $("behalten").addEventListener("click", () => {
      if (!wach()) return;
      if ($("nichtmehr").checked) merke();
      zu();
    });
    window.addEventListener("keydown", e => e.key == "Escape" && entschieden(), true);
    $("fragen").addEventListener("click", async () => {
      if (!wach()) return;
      $("fragen").disabled = true;
      if (await versuche(virustotal)) $("erklaert").hidden = false;
      $("fragen").disabled = false;
      passe();
    });
    beiNeuen(() => {
      if (window.closed) return;
      zeige();
      passe();
    });
    ($("fragen").hidden ? $("loeschen") : $("fragen")).focus({ focusVisible: false });
  },
  { once: true }
);
