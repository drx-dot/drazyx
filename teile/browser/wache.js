"use strict";
// Das Fenster zur Warnung. Wann es kommt, entscheidet DrxWache.sys.mjs.

/** Welche Zeichen stehen nur in „a“, welche nur in „b“? Beides als Liste von Ja/Nein, eins pro Zeichen. */
function unterschied(a, b) {
  const laenge = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) laenge[i][j] = a[i] == b[j] ? laenge[i + 1][j + 1] + 1 : Math.max(laenge[i + 1][j], laenge[i][j + 1]);
  }
  const nurA = a.map(() => true), nurB = b.map(() => true);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] == b[j]) nurA[i++] = nurB[j++] = false;
    else if (laenge[i + 1][j] >= laenge[i][j + 1]) i++;
    else j++;
  }
  return [nurA, nurB];
}

/** Schreibt eine Adresse hin und hebt hervor, was abweicht. */
function schreibe(feld, zeichen, anders) {
  for (let i = 0, ende; i < zeichen.length; i = ende) {
    ende = i + 1;
    while (ende < zeichen.length && anders[ende] == anders[i]) ende++;
    const text = zeichen.slice(i, ende).join("");
    if (!anders[i]) {
      feld.append(text);
      continue;
    }
    const mark = document.createElement("mark");
    mark.textContent = text;
    feld.append(mark);
  }
}

window.addEventListener(
  "DOMContentLoaded",
  () => {
    const { fund, weg, kenne, loesche } = window.arguments[0], $ = id => document.getElementById(id);
    const { art, wie, marke, echt, host, ende } = fund;

    if (art == "liste") {
      $("titel").textContent = "Diese Seite ist als Betrug gemeldet";
      $("text").textContent = "Andere sind hier schon reingefallen. Gib nichts ein und lade nichts herunter.";
    } else if (art == "befehl") {
      $("titel").textContent = "Vorsicht, das ist eine Falle";
      $("text").textContent = "Diese Seite hat dir heimlich einen Befehl in die Zwischenablage gelegt. Fügst du ihn ein und drückst Enter, lädt er ein fremdes Programm auf deinen PC. Drazyx hat ihn gelöscht. Echte Prüfungen, ob du ein Mensch bist, verlangen so etwas nie.";
    } else if (art == "flut") {
      $("titel").textContent = "Diese Seite hört nicht auf";
      $("text").textContent = `Sie hat dir in einer Minute ${fund.anzahl} Dateien heruntergeladen und macht weiter. Drazyx lässt keine mehr durch.`;
      $("auchdie").hidden = false;
      $("auchdie").lastChild.textContent = `Die ${fund.anzahl} Dateien löschen`;
    } else if (art == "passwort") {
      $("titel").textContent = `Das ist dein Passwort von ${marke}`;
      $("text").textContent = `Du tippst es gerade auf einer Seite ein, die nicht zu ${marke} gehört. Hast du es schon abgeschickt, ändere es sofort.`;
    } else {
      $("titel").textContent = `Das ist nicht ${marke}`;
      $("text").textContent =
        wie == "steckt"
          ? `Vorne steht zwar ${echt}, aber es zählt nur das Ende. Die Seite gehört zu ${ende}. Gib hier kein Passwort ein.`
          : wie == "aehnlich"
            ? "Die Adresse sieht nur so ähnlich aus. Mit solchen Seiten werden Konten geklaut. Gib hier kein Passwort ein."
            : `Die Seite benutzt nur den Namen. Gib hier nicht dein Passwort von ${marke} ein.`;
    }
    $("kenne").textContent = { passwort: "Passt schon", befehl: "Trotzdem kopieren", flut: "Weiter laden lassen" }[art] ?? "Ich kenne die Seite";
    if (art == "befehl") {
      $("hiername").textContent = "Der Befehl";
      $("hier").classList.add("befehl");
      $("hier").textContent = fund.befehl.replace(/\s+/g, " ").slice(0, 400);
    }

    const hier = art == "befehl" ? [] : [...host], original = [...(echt ?? "")];
    let nurHier = hier.map(() => false), nurEcht = original.map(() => false);
    if (wie == "steckt") {
      nurHier = hier.map((_, i) => i >= hier.length - [...ende].length);
    } else if (wie == "aehnlich") {
      [nurHier, nurEcht] = unterschied(hier, original);
    } else if (echt) {
      // Der Name stimmt, alles drumherum nicht
      const name = echt.split(".")[0], ab = host.indexOf(name);
      if (ab >= 0) nurHier = hier.map((_, i) => i < ab || i >= ab + name.length);
    }
    schreibe($("hier"), hier, nurHier);
    $("adressen").hidden = !host;
    if (echt) schreibe($("echt"), original, nurEcht);
    for (const teil of document.querySelectorAll(".echt")) teil.hidden = !echt;

    // Kommt das Fenster mitten beim Tippen, soll die nächste Taste nicht gleich etwas auslösen
    const seit = performance.now(), wach = () => performance.now() - seit > 700;
    const schliesse = tu => {
      if (!wach()) return;
      window.close();
      tu();
    };
    $("weg").addEventListener("click", async () => {
      if (wach() && $("auchdie").firstChild.checked) await loesche();
      schliesse(weg);
    });
    $("kenne").addEventListener("click", () => schliesse(kenne));
    window.addEventListener(
      "keydown",
      e => {
        if (e.key != "Escape") return;
        e.preventDefault();
        schliesse(weg);
      },
      true
    );
    $("weg").focus({ focusVisible: false });
  },
  { once: true }
);
