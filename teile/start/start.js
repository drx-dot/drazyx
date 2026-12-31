"use strict";
// Startseite von Drazyx. Redet nur mit dem Browser selbst, nie mit dem Netz.
{
  const $ = id => document.getElementById(id);
  const eingabe = $("eingabe"), treffer = $("treffer"), ziele = $("ziele"), leiste = $("leiste");
  const privat = document.documentElement.classList.contains("privat");
  const vorn = $("geist").firstChild, rest = vorn.firstChild;
  let stand = null, zeilen = [], wahl = 0, frageNr = 0, zielNr = -1;

  /* Verbindung zum Browser */
  const offen = new Map();
  const frage = (was, daten = {}) =>
    new Promise(fertig => {
      const id = ++frageNr;
      offen.set(id, fertig);
      document.dispatchEvent(new CustomEvent("DrxFrage", { detail: JSON.stringify({ id, was, ...daten }) }));
    });
  const setze = (name, wert, still) => frage("setze", { name, wert, still });
  document.addEventListener("DrxAntwort", e => {
    const { id, daten } = JSON.parse(e.detail);
    if (id) {
      offen.get(id)?.(daten);
      offen.delete(id);
    } else {
      zeige(daten);
    }
  });

  const macheKnopf = (text, klick, klasse = "") => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = klasse;
    b.append(text);
    b.addEventListener("click", klick);
    return b;
  };

  /* Anzeige. Die Farben selbst setzt Drazyx, hier kommt nur an, was gerade gewählt ist. */
  function zeige(neu) {
    const vorher = stand;
    stand = neu;
    const klassen = document.body.classList;
    klassen.toggle("mitbild", neu.bild);
    klassen.toggle("ohne-wort", !neu.zeigt.wort);
    klassen.toggle("ohne-ziele", !neu.zeigt.ziele);
    $("uhr").hidden = !neu.zeigt.uhr;
    if (neu.zeigt.uhr) stelleUhr();
    eingabe.placeholder = `Mit ${neu.maschine} suchen oder Adresse eingeben`;
    const schutz = $("schutz");
    schutz.replaceChildren();
    if (neu.update) {
      schutz.append("Ein Update ist fertig. ", macheKnopf("Jetzt neu starten", () => frage("neustart")));
    } else if (neu.hinweis) {
      schutz.append(neu.hinweis);
    } else if (neu.neueVersion) {
      schutz.append(
        neu.umbenannt ? "DRX heißt jetzt Drazyx. " : `Drazyx ${neu.neueVersion} ist da. `,
        macheKnopf("Was ist neu?", () => frage("gesehen", { zeigen: true })),
        macheKnopf("Okay", () => frage("gesehen"), "leise")
      );
    } else if (neu.tresor.mahnen) {
      schutz.append(
        "Deine Passwörter haben noch kein Hauptpasswort. ",
        macheKnopf("Jetzt schützen", () => frage("tresor", { seite: "schutz" })),
        macheKnopf("Später", () => frage("tresorSpaeter"), "leise")
      );
    } else if (neu.tresor.angebot) {
      schutz.append(
        `Passwörter aus ${neu.tresor.angebot} mitnehmen? `,
        macheKnopf("Übernehmen", () => frage("tresor", { seite: "quellen" })),
        macheKnopf("Nein", () => frage("keinUmzug"), "leise")
      );
    } else if (neu.zeigt.zaehler && neu.geblockt > 0) {
      const zahl = document.createElement("b");
      zahl.textContent = neu.geblockt.toLocaleString("de-DE");
      schutz.append(zahl, " Tracker und Werbung geblockt");
    }
    if (privat) {
      // Ein Wegwerf-Tab sitzt mitten in einem normalen Fenster. Er behält dessen Farbe, nur das Licht ist aus
      document.documentElement.classList.toggle("wegwerf", neu.wegwerf);
      if (neu.wegwerf) document.title = "Wegwerf-Tab";
      $("privatinfo").textContent = neu.wegwerf
        ? "Dieser Tab teilt mit den anderen nichts. Schließt du ihn, sind Verlauf, Cookies und Anmeldungen daraus weg. Webseiten und dein Internetanbieter sehen dich trotzdem."
        : neu.privat
        ? "Verlauf, Cookies und Suchen sind weg, sobald du alle privaten Fenster schließt. Webseiten und dein Internetanbieter sehen dich trotzdem."
        : "Dieses Fenster ist nicht privat. Mit Strg+Umschalt+P öffnest du ein privates.";
    }
    // Nur neu aufbauen, was sich geändert hat, sonst flackern die Symbole
    if (JSON.stringify(vorher?.ziele) != JSON.stringify(neu.ziele)) baueZiele();
    zeigeTafel();
  }

  function baueZiele() {
    ziele.replaceChildren(
      ...stand.ziele.map((z, i) => {
        const a = document.createElement("a"), name = document.createElement("span");
        a.href = z.url;
        a.dataset.nr = i;
        name.textContent = z.name;
        a.append(bildFuer(z), name);
        a.title = "Rechtsklick zum Bearbeiten, ziehen zum Sortieren";
        a.addEventListener("contextmenu", e => {
          e.preventDefault();
          zielBearbeiten(i);
        });
        return a;
      })
    );
    if (stand.ziele.length < 10) {
      const plus = macheKnopf(symbol("M8 3.5v9M3.5 8h9"), () => zielBearbeiten(-1));
      plus.title = "Seite hinzufügen";
      plus.setAttribute("aria-label", "Seite hinzufügen");
      ziele.append(plus);
    }
  }

  /** Geht genau mit der vollen Minute weiter. Ist die Uhr aus oder der Tab nicht zu sehen, läuft nichts. */
  let uhr = 0;
  function stelleUhr() {
    clearTimeout(uhr);
    if ($("uhr").hidden || document.hidden) return;
    const jetzt = new Date();
    $("zeit").textContent = jetzt.toLocaleTimeString("de", { hour: "2-digit", minute: "2-digit" });
    $("tag").textContent = jetzt.toLocaleDateString("de", { weekday: "long", day: "numeric", month: "long" });
    uhr = setTimeout(stelleUhr, 60_050 - (Date.now() % 60_000));
  }
  document.addEventListener("visibilitychange", stelleUhr);

  /* Neben jedem Link das echte Symbol der Seite. Das merkt sich Drazyx beim ersten Besuch. Vorher gibt es ein
     schlichtes eigenes Zeichen, denn dafür schon mal bei YouTube und Co. anzuklopfen, wäre nicht privat. */
  const ZEICHEN = [
    [/(^|\.)(youtube|vimeo|netflix|disneyplus|primevideo|joyn|ardmediathek|zdf)\./, "M5 3.2v9.6L13 8z"],
    [/(^|\.)(discord|whatsapp|telegram|signal|messenger|slack|reddit)\./, "M2.5 3h11v7.5h-6L4.5 13v-2.5h-2z"],
    [/(^|\.)(twitch|kick)\./, "M8 8h.01M5.2 10.8a4 4 0 0 1 0-5.6M10.8 5.2a4 4 0 0 1 0 5.6M3 13A7 7 0 0 1 3 3M13 3a7 7 0 0 1 0 10"],
    [/(^|\.)(github|gitlab|codeberg|stackoverflow)\./, "M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5"],
    [/(^|\.)(wikipedia|wiktionary|duden|dict)\./, "M8 4.5C6.5 3.3 4.5 3 2 3v9c2.5 0 4.5.3 6 1.5 1.5-1.2 3.5-1.5 6-1.5V3c-2.5 0-4.5.3-6 1.5v9"],
    [/^(mail|posteingang|outlook)\.|(^|\.)(gmx|web|gmail|proton|t-online)\./, "M2 4h12v8.5H2zM2.5 4.5 8 9l5.5-4.5"],
    [/(^|\.)(spotify|soundcloud|deezer)\.|^music\./, "M6 12.5V4l7-1.5V11M6 12.5a2 1.5 0 1 1-4 0 2 1.5 0 0 1 4 0zM13 11a2 1.5 0 1 1-4 0 2 1.5 0 0 1 4 0z"],
    [/(^|\.)(amazon|ebay|kleinanzeigen|zalando|otto|idealo)\./, "M3 5.5h10l.7 8H2.3zM5.5 7V4.5a2.5 2.5 0 0 1 5 0V7"],
    [/(^|\.)(google|duckduckgo|startpage|ecosia|bing|qwant)\./, "M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.5 10.5 14 14"],
  ];

  function symbol(pfad) {
    const rahmen = document.createElement("span");
    rahmen.className = "bild";
    rahmen.setAttribute("aria-hidden", "true");
    if (pfad) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const linie = document.createElementNS(svg.namespaceURI, "path");
      svg.setAttribute("viewBox", "0 0 16 16");
      linie.setAttribute("d", pfad);
      svg.append(linie);
      rahmen.append(svg);
    }
    return rahmen;
  }

  function bildFuer(z) {
    const pfad = z.bild ? "" : ZEICHEN.find(([wo]) => wo.test(new URL(z.url).hostname))?.[1];
    const rahmen = symbol(pfad);
    if (z.bild) {
      const bild = new Image(16, 16);
      bild.alt = "";
      bild.addEventListener("load", () => bild.classList.toggle("umkehren", istDunkel(bild)));
      bild.src = z.bild;
      rahmen.append(bild);
    } else if (!pfad) {
      rahmen.textContent = [...z.name][0].toUpperCase();
    }
    return rahmen;
  }

  const punkte = (bild, breite, hoehe) => {
    const stift = new OffscreenCanvas(breite, hoehe).getContext("2d");
    stift.imageSmoothingQuality = "high";
    stift.drawImage(bild, 0, 0, breite, hoehe);
    return stift.getImageData(0, 0, breite, hoehe).data;
  };

  /** Schwarze Zeichen auf durchsichtigem Grund (GitHub, Wikipedia) sieht man hier sonst nicht. */
  function istDunkel(bild) {
    const daten = punkte(bild, 16, 16);
    let summe = 0, voll = 0, bunt = 0;
    for (let i = 0; i < daten.length; i += 4) {
      if (daten[i + 3] < 100) continue;
      const [r, g, b] = daten.subarray(i, i + 3);
      voll++;
      summe += 0.3 * r + 0.59 * g + 0.11 * b;
      bunt += Math.max(r, g, b) - Math.min(r, g, b);
    }
    return voll > 0 && voll < 235 && summe / voll < 75 && bunt / voll < 40;
  }

  /* Anpassen */
  const tafel = $("tafel"), anpassen = $("anpassen");
  const motive = [], proben = [], lichter = [];

  /** Ein Feld in „Anpassen“, das man auswählt: Bild, Farbe oder Licht. */
  function wahlfeld(name, klick, istAn, klasse) {
    const b = macheKnopf(name, klick, klasse);
    b.setAttribute("role", "radio");
    return { b, istAn };
  }

  function baueTafel() {
    // Liegt schon ein eigenes Bild da, schaltet der erste Klick es wieder ein. Ist es an, wählt man ein anderes.
    const eigenesAn = () => stand.bild && !stand.motiv;
    const foto = wahlfeld("", () => (stand.bildDa && !eigenesAn() ? setze("bild", true) : $("datei").click()), eigenesAn, "motiv");
    foto.b.append(document.createElement("span"));
    foto.b.id = "foto";
    foto.b.title = "Eigenes Bild, auch zum Hineinziehen";
    motive.push(foto);
    for (const m of stand.bilder) {
      const p = wahlfeld("", () => setze("bild", m.id), () => stand.bild && stand.motiv == m.id, "motiv");
      p.b.title = m.name;
      p.b.setAttribute("aria-label", m.name);
      p.b.dataset.motiv = m.id;
      p.b.style.setProperty("--l", m.licht);
      motive.push(p);
    }
    $("bilder").append(...motive.map(p => p.b));

    const flaeche = () => document.createElement("i");
    for (const g of stand.gruende) {
      const p = wahlfeld(g.name, () => setze("grund", g.wert), () => !stand.bild && stand.grund == g.wert, "probe");
      p.b.prepend(flaeche());
      p.b.style.setProperty("--g", g.wert);
      proben.push(p);
    }
    const eigen = wahlfeld("Eigene", () => setze("eigenerGrund", stand.eigen.grund), () => istEigen("grund"), "probe");
    eigen.b.prepend(flaeche());
    eigen.b.title = "Eigene Farbe";
    eigen.b.id = "eigenergrund";
    proben.push(eigen);
    $("gruende").append(...proben.map(p => p.b));

    for (const f of stand.lichter) {
      const l = wahlfeld("", () => setze("licht", f.wert), () => stand.licht == f.wert);
      l.b.title = f.name;
      l.b.setAttribute("aria-label", f.name);
      l.b.style.setProperty("--f", f.wert);
      lichter.push(l);
    }
    const bunt = wahlfeld("", () => setze("eigenesLicht", stand.eigen.licht), () => istEigen("licht"));
    bunt.b.id = "eigeneslicht";
    bunt.b.title = "Eigene Farbe";
    bunt.b.setAttribute("aria-label", "Eigene Farbe");
    lichter.push(bunt);
    $("lichter").append(...lichter.map(l => l.b));
  }

  const istEigen = art =>
    art == "licht" ? !stand.lichter.some(f => f.wert == stand.licht) : !stand.bild && !stand.gruende.some(g => g.wert == stand.grund);

  function zeigeTafel() {
    if (!proben.length) baueTafel();
    for (const { b, istAn } of [...motive, ...proben, ...lichter]) b.setAttribute("aria-checked", String(istAn()));
    $("eigenergrund").style.setProperty("--g", stand.eigen.grund.farbe);
    $("eigeneslicht").style.setProperty("--f", stand.eigen.licht.farbe);
    const foto = $("foto");
    foto.classList.toggle("leer", !stand.bildDa);
    foto.lastChild.textContent = stand.bild && !stand.motiv ? "Anderes" : "Eigenes";
    $("taeglich").checked = stand.taeglich;
    for (const art of ["grund", "licht"]) {
      klappe($(art + "regler"), istEigen(art));
      for (const regler of $(art + "regler").querySelectorAll("input")) {
        if (regler != document.activeElement) regler.value = stand.eigen[art][regler.name];
      }
      malRegler(art, stand.eigen[art]);
    }
    klappe($("bildregler"), stand.bild);
    if ($("dunkel") != document.activeElement) $("dunkel").value = stand.dunkel;
    for (const feld of document.querySelectorAll("[data-zeigt]")) feld.checked = stand.zeigt[feld.dataset.zeigt];

    const { anzahl, geschuetzt } = stand.tresor;
    const menge = macheKnopf(anzahl == 1 ? "1 Passwort" : `${anzahl.toLocaleString("de-DE")} Passwörter`, () => frage("passwoerter"));
    menge.title = "Ansehen und bearbeiten";
    if (anzahl) $("pwstand").replaceChildren(menge, geschuetzt ? " gespeichert, mit Hauptpasswort geschützt." : " gespeichert, noch ohne Hauptpasswort.");
    else $("pwstand").textContent = geschuetzt ? "Dein Hauptpasswort ist festgelegt. Gespeichert ist noch nichts." : "Noch keine gespeichert.";
    $("pwschutz").textContent = geschuetzt ? "Hauptpasswort ändern" : "Hauptpasswort festlegen";
    $("pwschutz").classList.toggle("wichtig", anzahl > 0 && !geschuetzt);
    $("pwsperre").hidden = !geschuetzt;

    $("maschine").replaceChildren(...stand.maschinen.map(m => new Option(m, m, false, m == stand.maschine)));
    $("fegen").checked = stand.fegen;
  }

  function klappe(kasten, auf) {
    kasten.classList.toggle("auf", auf);
    kasten.inert = !auf;
  }

  /** Die Regler zeigen auf ihrer Linie, welche Farbe wo liegt. */
  const malRegler = (art, { ton, kraft, hell }) => {
    const stil = $(art + "regler").style;
    stil.setProperty("--ton", ton);
    stil.setProperty("--kraft", kraft / 100);
    if (hell) stil.setProperty("--hell-r", hell / 100);
  };

  /** Holt der Browser alte Tabs zurück, trägt er auch alte Werte in die Felder ein und meldet das wie eine Eingabe.
      Zählen darf nur, was du bei offener Tafel selbst verstellst. */
  const beiEingabe = (feld, was, tu) =>
    feld.addEventListener(was, e => {
      if (tafel.classList.contains("auf")) tu(e);
    });

  for (const [art, name] of [["grund", "eigenerGrund"], ["licht", "eigenesLicht"]]) {
    const kasten = $(art + "regler");
    const werte = () => Object.fromEntries([...kasten.querySelectorAll("input")].map(r => [r.name, +r.value]));
    // Schon beim Ziehen färbt sich das ganze Fenster mit
    let wartet = false;
    beiEingabe(kasten, "input", () => {
      malRegler(art, werte());
      if (wartet) return;
      wartet = true;
      setTimeout(() => {
        wartet = false;
        setze(name, werte(), true);
      }, 40);
    });
    beiEingabe(kasten, "change", () => setTimeout(() => setze(name, werte()), 60));
  }
  const dunkel = $("dunkel"), wurzel = document.documentElement;
  beiEingabe(dunkel, "input", () => wurzel.style.setProperty("--drx-dunkel", `${dunkel.value}%`));
  beiEingabe(dunkel, "change", async () => {
    await setze("dunkel", +dunkel.value);
    wurzel.style.removeProperty("--drx-dunkel");
  });

  /** Eigenes Bild: hier auf Bildschirmgröße bringen, damit neue Tabs schnell bleiben, und dann ablegen lassen. */
  async function ladeBild(datei) {
    if (!datei) return;
    const meldung = $("bildfehler");
    meldung.hidden = true;
    let bild;
    try {
      bild = await createImageBitmap(datei);
    } catch {
      meldung.hidden = false;
      return;
    }
    const mass = Math.min(1, Math.max(2560 / bild.width, 1440 / bild.height));
    const flaeche = new OffscreenCanvas(Math.round(bild.width * mass), Math.round(bild.height * mass));
    const stift = flaeche.getContext("2d");
    stift.imageSmoothingQuality = "high";
    stift.drawImage(bild, 0, 0, flaeche.width, flaeche.height);
    const daten = await alsText(await flaeche.convertToBlob({ type: "image/jpeg", quality: 0.9 }));
    const klein = new OffscreenCanvas(32, 18);
    klein.getContext("2d").drawImage(flaeche, 0, 0, 32, 18);
    const vorab = await alsText(await klein.convertToBlob({ type: "image/webp", quality: 0.6 }));
    await frage("bild", { daten, vorab, ...farbenVon(flaeche) });
  }
  const alsText = blob =>
    new Promise(fertig => {
      const leser = new FileReader();
      leser.addEventListener("load", () => fertig(leser.result.split(",")[1]));
      leser.readAsDataURL(blob);
    });

  /** Der obere Rand gibt dem Fenster seine Farbe, die kräftigste Farbe sucht das Licht aus, die Helligkeit bestimmt, wie stark Drazyx abdunkelt. */
  function farbenVon(bild) {
    const daten = punkte(bild, 32, 18), feld = i => [...daten.subarray(4 * i, 4 * i + 3)];
    const mittel = liste => [0, 1, 2].map(k => liste.reduce((summe, f) => summe + f[k], 0) / liste.length);
    const alle = Array.from({ length: 32 * 18 }, (_, i) => feld(i));
    const kraft = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b);
    const [r, g, b] = mittel(alle.slice(5 * 32, 12 * 32)); // hier steht die Schrift
    return {
      oben: mittel(alle.slice(0, 64)),
      hell: (0.3 * r + 0.59 * g + 0.11 * b) / 255,
      bunt: mittel(alle.sort((a, b) => kraft(b) - kraft(a)).slice(0, 40)),
    };
  }
  beiEingabe($("datei"), "change", e => {
    ladeBild(e.target.files[0]);
    e.target.value = "";
  });
  // Ist „Anpassen“ offen, kann man ein Bild auch hineinziehen oder mit Strg+V einfügen
  document.addEventListener("dragover", e => {
    if (tafel.classList.contains("auf") && e.dataTransfer.types.includes("Files")) e.preventDefault();
  });
  for (const art of ["paste", "drop"]) {
    document.addEventListener(art, e => {
      const bild = [...(e.clipboardData ?? e.dataTransfer).files].find(d => d.type.startsWith("image/"));
      if (!bild || !tafel.classList.contains("auf")) return;
      e.preventDefault();
      ladeBild(bild);
    });
  }

  const oeffneTafel = auf => {
    if (auf) tafel.scrollTop = 0;
    klappe(tafel, auf);
    document.body.classList.toggle("offen", auf);
    anpassen.setAttribute("aria-expanded", String(auf));
  };
  anpassen.addEventListener("click", () => oeffneTafel(!tafel.classList.contains("auf")));
  $("zu").addEventListener("click", () => {
    oeffneTafel(false);
    anpassen.focus({ focusVisible: false });
  });
  document.addEventListener("mousedown", e => {
    if (!tafel.contains(e.target) && !anpassen.contains(e.target)) oeffneTafel(false);
  });
  document.addEventListener("keydown", e => {
    if (e.key == "Escape") oeffneTafel(false);
  });
  // Mit den Pfeiltasten durch Bilder, Farben und Lichter
  tafel.addEventListener("keydown", e => {
    const gruppe = e.target.closest("[role=radio]")?.parentNode, spalten = { bilder: 3, gruende: 4 }[gruppe?.id] ?? 1;
    const schritt = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: spalten, ArrowUp: -spalten }[e.key];
    if (!gruppe || !schritt) return;
    e.preventDefault();
    gruppe.children[[...gruppe.children].indexOf(e.target) + schritt]?.focus();
  });
  beiEingabe($("taeglich"), "change", e => setze("taeglich", e.target.checked));
  beiEingabe($("maschine"), "change", e => setze("maschine", e.target.value));
  beiEingabe($("fegen"), "change", e => setze("fegen", e.target.checked));
  for (const feld of document.querySelectorAll("[data-zeigt]")) {
    beiEingabe(feld, "change", () => setze("zeigt", { ...stand.zeigt, [feld.dataset.zeigt]: feld.checked }));
  }
  const weiter = (id, was, daten) =>
    $(id).addEventListener("click", () => {
      oeffneTafel(false);
      frage(was, daten);
    });
  weiter("pwholen", "tresor", { seite: "quellen" });
  weiter("pwschutz", "tresor", { seite: "schutz" });
  weiter("umzug", "umzug");
  weiter("alles", "einstellungen");
  $("pwsperre").addEventListener("click", async () => {
    await frage("sperren");
    $("pwsperre").textContent = "Gesperrt";
    setTimeout(() => ($("pwsperre").textContent = "Jetzt sperren"), 1800);
  });

  /* Vorschläge */
  const adresse = t => /^(https?:\/\/|about:)\S+$/i.test(t) || /^(localhost|\d{1,3}(\.\d{1,3}){3}|[\p{L}\d-]+(\.[\p{L}\d-]+)*\.\p{L}{2,}|\p{L}[\p{L}\d-]*(?=:\d\d))(:\d+)?([/?#]\S*)?$/u.test(t);

  /** „you“ wird zu „youtube.com“. Der Rest steht blass hinter dem Getippten, Enter nimmt ihn mit. */
  function ergaenze(host = "") {
    const text = eingabe.value, passt = host.length > text.length && host.startsWith(text.toLowerCase());
    vorn.replaceChildren(passt ? text : "", rest);
    rest.textContent = passt ? host.slice(text.length) : "";
    return passt;
  }
  const amEnde = () => eingabe.selectionStart == eingabe.value.length;

  async function suche(e) {
    const text = eingabe.value.trim();
    if (!text) return leeren();
    // Nur beim Tippen ergänzen, nicht beim Löschen. Passt die Ergänzung von eben noch, bleibt sie stehen, sonst flackert es
    const tippt = !!e?.inputType?.startsWith("insert") && eingabe.value == text && amEnde();
    const [erste] = zeilen;
    const bleibt = ergaenze(tippt && erste?.fuer ? erste.titel : "") ? [{ ...erste, fuer: text }] : [];
    zeilen = [...bleibt, zeile(text), ...zeilen.slice(erste?.fuer ? 2 : 1)].slice(0, 6);
    wahl = 0;
    male();
    const { treffer: gefunden, ergaenzung, adresse: echt } = await frage("suche", { text });
    if (eingabe.value.trim() != text) return;
    const eigene = zeile(text, echt);
    if (ergaenze(tippt && amEnde() && ergaenzung ? ergaenzung.host : "")) {
      zeilen = [{ titel: ergaenzung.host, ort: "öffnen", url: ergaenzung.url, fuer: text }, eigene, ...gefunden.slice(0, 4)];
    } else {
      zeilen = [eigene, ...gefunden];
    }
    wahl = 0;
    male();
  }
  const zeile = (text, echt = true) =>
    echt && adresse(text) ? { titel: text, ort: "öffnen", text } : { titel: text, ort: `mit ${stand.maschine} suchen`, text };

  function male() {
    treffer.replaceChildren(
      ...zeilen.map((z, i) => {
        const li = document.createElement("li");
        li.setAttribute("role", "option");
        const titel = document.createElement("span"), ort = document.createElement("span");
        titel.className = "titel";
        titel.textContent = z.titel;
        ort.className = "ort";
        ort.textContent = z.ort;
        li.append(titel, ort);
        if (z.verlauf) {
          const weg = macheKnopf("×", e => {
            e.stopPropagation();
            vergiss(z);
          });
          weg.tabIndex = -1;
          weg.title = "Aus dem Verlauf löschen (Umschalt+Entf)";
          weg.setAttribute("aria-label", "Aus dem Verlauf löschen");
          li.append(weg);
        }
        li.addEventListener("mousedown", e => e.preventDefault());
        li.addEventListener("click", e => gehe(z, e.ctrlKey));
        li.addEventListener("auxclick", e => e.button == 1 && gehe(z, true, true)); // Mausrad: im Hintergrund, wie bei Links
        li.addEventListener("mousemove", () => {
          if (wahl != i) {
            wahl = i;
            markiere();
          }
        });
        return li;
      })
    );
    markiere();
    treffer.hidden = false;
    ziele.hidden = true;
  }
  function markiere() {
    treffer.style.setProperty("--wahl", wahl);
    [...treffer.children].forEach((li, i) => li.setAttribute("aria-selected", String(i == wahl)));
    treffer.children[wahl]?.scrollIntoView({ block: "nearest" }); // passt in einem kleinen Fenster nicht alles hinein
  }

  async function vergiss(z) {
    await frage("vergiss", { url: z.url });
    const alt = wahl;
    await suche();
    wahl = Math.min(alt, zeilen.length - 1);
    markiere();
  }

  function leeren() {
    ergaenze();
    zeilen = [];
    wahl = 0;
    treffer.hidden = true;
    ziele.hidden = false;
  }

  function gehe(z, neu, hinten) {
    const text = z.url || z.text;
    frage("oeffne", { text, direkt: !!z.url, adresse: adresse(text), neu: !!neu, hinten: !!hinten });
  }

  // Schnell getippt und Enter gedrückt, bevor die Vorschläge da sind: dann zählt der Text
  function los(neu) {
    const text = eingabe.value.trim();
    if (!text) return;
    const z = zeilen[wahl];
    gehe(wahl > 0 || z?.fuer == text ? z : { text }, neu);
  }

  eingabe.addEventListener("input", suche);
  eingabe.addEventListener("keydown", e => {
    if ((e.key == "ArrowDown" || e.key == "ArrowUp") && zeilen.length) {
      e.preventDefault();
      wahl = (wahl + (e.key == "ArrowDown" ? 1 : -1) + zeilen.length) % zeilen.length;
      markiere();
    } else if (e.key == "Delete" && e.shiftKey && zeilen[wahl]?.verlauf) {
      e.preventDefault();
      vergiss(zeilen[wahl]);
    } else if (rest.textContent && /^(Tab|ArrowRight|End)$/.test(e.key) && !e.shiftKey && !e.ctrlKey && amEnde()) {
      e.preventDefault();
      eingabe.value += rest.textContent;
      suche();
    } else if (rest.textContent && /^(Backspace|Delete)$/.test(e.key) && amEnde() && eingabe.selectionStart == eingabe.selectionEnd) {
      // Wie überall: Erst geht nur die Ergänzung weg, dann das, was man selbst getippt hat
      e.preventDefault();
      ergaenze();
      zeilen = zeilen.slice(1);
      wahl = 0;
      male();
    } else if (e.key == "Escape") {
      eingabe.value = "";
      leeren();
    }
  });
  leiste.addEventListener("submit", e => {
    e.preventDefault();
    los(false);
  });
  eingabe.addEventListener("keypress", e => {
    if (e.key == "Enter" && (e.altKey || e.ctrlKey)) {
      e.preventDefault();
      los(true);
    }
  });

  /* Das Licht läuft von da los, wo man klickt, sonst von der Mitte */
  let geklickt = false;
  leiste.addEventListener("mousedown", e => {
    if (document.activeElement != eingabe) {
      const linie = leiste.querySelector(".linie").getBoundingClientRect();
      leiste.style.setProperty("--von", `${Math.min(linie.width, Math.max(0, e.clientX - linie.left))}px`);
      geklickt = true;
    }
    if (e.target != eingabe) {
      e.preventDefault();
      eingabe.focus();
    }
  });
  eingabe.addEventListener("focus", () => {
    if (!geklickt) leiste.style.removeProperty("--von");
    geklickt = false;
  });
  // Einfach lostippen geht auch, ohne vorher zu klicken
  document.addEventListener("keydown", e => {
    if (document.activeElement == document.body && !document.querySelector("dialog[open], #tafel.auf") && e.key.length == 1 && !e.ctrlKey && !e.altKey && !e.metaKey) eingabe.focus();
  });

  /* Feedback: geht in den Discord-Kanal, der in Drazyx eingetragen ist. Ohne Kanal landet der Text in der Zwischenablage. */
  const brief = $("feedbackfenster"), ftext = $("ftext"), fok = $("fok"), fvorschau = $("fvorschau");
  let anhang = null;
  const fart = () => brief.querySelector("[name=fart]:checked").value;
  const ganzerText = () => `${fart() == "idee" ? "Idee" : "Fehler"}: ${ftext.value.trim()}\n\n${stand.angaben}`;

  const KLEMMT = {
    netz: "Discord ist gerade nicht erreichbar. Dein Text bleibt hier stehen, versuch es gleich noch mal.",
    kanal: "Den Discord-Kanal von Drazyx gibt es nicht mehr. Kopier deinen Text und schick ihn der Person, von der du Drazyx hast.",
    pause: "Das war ziemlich viel auf einmal. Warte zehn Minuten, dein Text bleibt so lange hier stehen.",
    voll: "Heute kam schon sehr viel Feedback an. Versuch es morgen noch mal oder kopier deinen Text.",
  };

  /** Das Fenster hat vier Gesichter: schreiben, schickt, klemmt und fertig. */
  function zeigeBrief(wie, satz) {
    const discord = stand.feedback.wohin == "discord", schreibt = wie != "fertig";
    brief.classList.toggle("schickt", wie == "schickt");
    $("ftitel").textContent = schreibt ? "Feedback" : discord ? "Danke!" : "Ist kopiert";
    $("fschreiben").hidden = !schreibt;
    $("fschreiben").inert = wie == "schickt";
    $("fdazu").hidden = !discord;
    fvorschau.hidden = !discord || !anhang;
    const zeile = `Dazu kommt nur: ${stand.angaben.replace(/(?<!,) /g, "\u00a0")}`;
    $("fangaben").textContent = satz ?? (discord ? `Geht direkt in den Discord-Kanal von Drazyx. ${zeile}` : zeile);
    $("fkopie").hidden = wie != "klemmt";
    $("fabbruch").textContent = wie == "schickt" ? "Schließen" : schreibt ? "Abbrechen" : "Fertig";
    fok.hidden = !schreibt;
    fok.disabled = wie == "schickt";
    fok.textContent = wie == "schickt" ? "Schickt …" : wie == "klemmt" ? "Noch mal" : discord ? "Abschicken" : stand.feedback.wohin ? "Weiter" : "Kopieren";
  }
  const frageText = () =>
    (ftext.placeholder = fart() == "idee" ? "Was soll Drazyx können? Was soll besser werden?" : "Was ging schief? Und was hast du davor gemacht?");

  $("feedback").addEventListener("click", () => {
    $("fname").value ||= stand.feedback.name;
    if (!brief.classList.contains("schickt")) zeigeBrief("schreiben");
    frageText();
    brief.showModal();
    ftext.focus();
  });
  $("fart").addEventListener("change", () => {
    frageText();
    ftext.focus();
  });
  $("fabbruch").addEventListener("click", () => brief.close());

  /** Bilder werden neu gezeichnet. So bleibt draußen, was Kameras heimlich hineinschreiben, zum Beispiel den Ort. */
  async function zeichneNeu(datei) {
    const bild = await createImageBitmap(datei);
    for (const kante of [5120, 2560]) {
      const mass = Math.min(1, kante / Math.max(bild.width, bild.height));
      const flaeche = new OffscreenCanvas(Math.ceil(bild.width * mass), Math.ceil(bild.height * mass));
      const stift = flaeche.getContext("2d");
      stift.imageSmoothingQuality = "high";
      stift.drawImage(bild, 0, 0, flaeche.width, flaeche.height);
      for (const type of datei.type == "image/jpeg" ? ["image/jpeg"] : ["image/png", "image/jpeg"]) {
        const blob = await flaeche.convertToBlob({ type, quality: 0.88 });
        if (blob.size < 8e6) return blob; // mehr als 10 MB nimmt Discord nicht
      }
    }
    throw new Error("zu groß");
  }
  async function haengeAn(datei) {
    if (!datei) return;
    try {
      const blob = await zeichneNeu(datei);
      const leser = new FileReader();
      leser.readAsDataURL(blob);
      await new Promise(fertig => leser.addEventListener("load", fertig));
      anhang = { art: blob.type, daten: leser.result.split(",")[1] };
      fvorschau.firstChild.src = leser.result;
      zeigeBrief("schreiben");
    } catch {
      zeigeBrief("schreiben", "Dieses Bild kann Drazyx nicht lesen. Nimm am besten ein PNG oder JPG.");
    }
  }
  $("fbild").addEventListener("click", () => $("fdatei").click());
  $("fdatei").addEventListener("change", e => {
    if (brief.open) haengeAn(e.target.files[0]);
    e.target.value = "";
  });
  // Ein Screenshot kommt auch mit Strg+V herein oder mit der Maus hineingezogen
  brief.addEventListener("dragover", e => e.dataTransfer.types.includes("Files") && e.preventDefault());
  for (const art of ["paste", "drop"]) {
    brief.addEventListener(art, e => {
      const { files } = e.clipboardData ?? e.dataTransfer;
      if (!files.length) return;
      e.preventDefault(); // sonst ginge die Datei statt der Startseite auf, und der Text wäre weg
      if (stand.feedback.wohin == "discord") haengeAn([...files].find(d => d.type.startsWith("image/")));
    });
  }
  const ohneAnhang = () => {
    anhang = null;
    fvorschau.firstChild.removeAttribute("src");
  };
  fvorschau.lastChild.addEventListener("click", () => {
    ohneAnhang();
    zeigeBrief("schreiben");
    ftext.focus();
  });
  $("fkopie").addEventListener("click", async () => {
    await frage("kopiere", { text: ganzerText() });
    $("fangaben").textContent = "Ist kopiert. Mit Strg+V kannst du es überall einfügen.";
  });

  brief.querySelector("form").addEventListener("submit", async e => {
    e.preventDefault();
    if (!ftext.value.trim()) return;
    const { wohin } = stand.feedback;
    if (wohin == "discord") {
      zeigeBrief("schickt");
      const { ok, grund } = await frage("feedback", { art: fart(), text: ftext.value, name: $("fname").value, bild: anhang });
      if (!ok) {
        zeigeBrief("klemmt", KLEMMT[grund]);
        return;
      }
      stand.feedback.name = $("fname").value;
      ohneAnhang();
      zeigeBrief("fertig", "Dein Feedback ist angekommen.");
    } else if (wohin) {
      brief.close();
      frage("feedbackSeite", { text: ganzerText() });
    } else {
      await frage("kopiere", { text: ganzerText() });
      zeigeBrief("fertig", "Schick es jetzt mit Strg+V an die Person, von der du Drazyx hast, zum Beispiel über Discord.");
    }
    ftext.value = "";
    $("fabbruch").focus({ focusVisible: false });
  });

  /* Schnellzugriff bearbeiten */
  const fenster = $("zielfenster");
  function zielBearbeiten(i) {
    zielNr = i;
    $("zname").value = i < 0 ? "" : stand.ziele[i].name;
    $("zadresse").value = i < 0 ? "" : stand.ziele[i].url.replace(/^https:\/\//, "").replace(/\/$/, "");
    $("zweg").hidden = i < 0;
    fenster.showModal();
    $("zname").focus();
  }
  // Ziehen sortiert um. Der Link rückt schon dabei an seinen neuen Platz, gespeichert wird beim Loslassen
  let gezogen = null, stelle = "";
  ziele.addEventListener("dragstart", e => {
    gezogen = e.target.closest?.("a") ?? null;
    gezogen?.classList.add("zieht");
  });
  ziele.addEventListener("dragover", e => {
    if (!gezogen) return;
    e.preventDefault();
    // Steht die Maus still, bleibt alles stehen. Sonst könnten zwei verschieden breite Links hin und her springen
    const ueber = e.target.closest("a"), hier = `${e.clientX} ${e.clientY}`;
    if (!ueber || ueber == gezogen || hier == stelle) return;
    stelle = hier;
    const { left, width } = ueber.getBoundingClientRect();
    if (e.clientX < left + width / 2) ueber.before(gezogen);
    else ueber.after(gezogen);
  });
  ziele.addEventListener("drop", e => gezogen && e.preventDefault());
  ziele.addEventListener("dragend", () => {
    gezogen?.classList.remove("zieht");
    const neu = [...ziele.querySelectorAll("a")].map(a => stand.ziele[a.dataset.nr]);
    if (gezogen && neu.some((z, i) => z != stand.ziele[i])) speichere(neu);
    gezogen = null;
  });
  const speichere = liste => setze("ziele", liste.map(({ name, url }) => ({ name, url })));
  $("zabbruch").addEventListener("click", () => fenster.close());
  $("zweg").addEventListener("click", () => {
    speichere(stand.ziele.filter((_, i) => i != zielNr));
    fenster.close();
  });
  fenster.querySelector("form").addEventListener("submit", () => {
    let url = $("zadresse").value.trim();
    if (!/^[a-z][a-z\d+.-]*:/i.test(url) || /^[\w.-]+:\d/.test(url)) url = "https://" + url;
    const neu = { name: $("zname").value.trim(), url };
    const liste = [...stand.ziele];
    if (zielNr < 0) liste.push(neu);
    else liste[zielNr] = neu;
    speichere(liste);
  });

  /* Los */
  document.addEventListener("visibilitychange", async () => {
    if (!document.hidden && stand) zeige(await frage("bereit", { wieder: true, sichtbar: true }));
  });
  frage("bereit", { sichtbar: !document.hidden }).then(daten => {
    if (daten.gruss) document.body.classList.add("gruss");
    zeige(daten);
    if (daten.tafel) oeffneTafel(true);
  });
}
