// Feedback landet in einem Kanal auf Discord. Raus geht nur, was im Fenster zu sehen ist, und erst nach einem
// Klick auf „Abschicken“.
//
// Wohin, steht in adressen.json. Das ist entweder ein Briefkasten (siehe briefkasten/): Er läuft im Internet und kennt
// als Einziger die Webhook-Adresse, deshalb kann ihn jedes Drazyx kennen. Oder direkt ein Webhook von Discord. Der ist wie
// ein Schlüssel für den Kanal und deshalb nur etwas unter Freunden.

import { clearTimeout, setTimeout } from "resource://gre/modules/Timer.sys.mjs";

const WEBHOOK = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/webhooks\/\d+\/[\w-]+$/;
const istBriefkasten = adresse => /^https:\/\/[^{}\s]+$/.test(adresse) && !WEBHOOK.test(adresse);
const NAME = "drx.feedback.name";
const ARTEN = {
  idee: { titel: "Idee", farbe: 0x5fe3a1 },
  fehler: { titel: "Fehler", farbe: 0xff5252 },
};

/** Text und Bild zusammen verpacken, so wie ein Formular im Browser es tut. */
function packe(feld, inhalt, bildfeld, bild) {
  const grenze = "drx-" + Services.uuid.generateUUID().toString().slice(1, -1);
  const kopf = (name, art) => `--${grenze}\r\nContent-Disposition: form-data; name="${name}"\r\nContent-Type: ${art}\r\n\r\n`;
  const text = new TextEncoder();
  const stuecke = [text.encode(`${kopf(feld, "application/json")}${JSON.stringify(inhalt)}\r\n`)];
  if (bild) stuecke.push(text.encode(kopf(`${bildfeld}"; filename="${bild.name}`, bild.art)), Uint8Array.fromBase64(bild.daten), text.encode("\r\n"));
  stuecke.push(text.encode(`--${grenze}--\r\n`));
  const daten = new Uint8Array(stuecke.reduce((n, s) => n + s.length, 0));
  let ab = 0;
  for (const s of stuecke) {
    daten.set(s, ab);
    ab += s.length;
  }
  return { art: `multipart/form-data; boundary=${grenze}`, daten };
}

/** Abschicken und die Antwort lesen. Kommt nach einer halben Minute nichts, gilt es als nicht erreichbar. */
async function poste(adresse, { art, daten }) {
  const stopp = new AbortController(), uhr = setTimeout(() => stopp.abort(), 30_000);
  try {
    const antwort = await fetch(adresse, {
      method: "POST",
      headers: { "Content-Type": art },
      body: daten,
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: stopp.signal,
    });
    return { ok: antwort.ok, status: antwort.status, inhalt: await antwort.json().catch(() => ({})) };
  } catch (e) {
    console.error("Drazyx: Feedback", e);
    return { ok: false, status: 0, inhalt: {} };
  } finally {
    clearTimeout(uhr);
  }
}

export const DrxFeedback = {
  /** Die Adresse steht neben dem Programm. „drazyx --feedback“ trägt sie ein, im Setup für andere steckt sie schon. */
  async adresse(zuhause) {
    for (const ort of [["adressen.json"], ["technik", "adressen.json"]]) {
      try {
        const { feedback, getrennt } = await IOUtils.readJSON(PathUtils.join(zuhause, ...ort));
        if (feedback || getrennt) return feedback;
      } catch {}
    }
    return "";
  },

  /** Für die Startseite: wohin es geht, aber nicht die Adresse selbst. */
  async kurz(zuhause) {
    const adresse = await this.adresse(zuhause);
    const discord = WEBHOOK.test(adresse) || istBriefkasten(adresse);
    return { wohin: discord ? "discord" : adresse ? "seite" : "", name: Services.prefs.getStringPref(NAME, "") };
  },

  /** „grund“ sagt, woran es lag: netz, kanal (gibt es nicht mehr), pause (zu viel auf einmal) oder voll (für heute). */
  async schicke(zuhause, angaben, { art, text, name, bild }) {
    const adresse = await this.adresse(zuhause);
    const wer = String(name ?? "").trim().slice(0, 40), was = String(text).trim().slice(0, 3500);
    const datei = bild && { name: bild.art == "image/jpeg" ? "bild.jpg" : "bild.png", art: bild.art, daten: bild.daten };
    let grund = "kanal";
    if (istBriefkasten(adresse)) grund = await this.wirfEin(adresse, { art, text: was, name: wer, angaben }, datei);
    else if (WEBHOOK.test(adresse)) grund = await this.anDiscord(adresse, { art, text: was, name: wer, angaben }, datei);
    if (!grund) Services.prefs.setStringPref(NAME, wer);
    return { ok: !grund, grund };
  },

  async wirfEin(adresse, daten, bild) {
    const { ok, inhalt } = await poste(adresse, packe("daten", daten, "bild", bild));
    if (ok) return "";
    return ["kanal", "pause", "voll"].includes(inhalt.grund) ? inhalt.grund : "netz";
  },

  async anDiscord(adresse, { art, text, name, angaben }, bild) {
    const { titel, farbe } = ARTEN[art] ?? ARTEN.idee;
    const nachricht = {
      username: "Drazyx Feedback",
      allowed_mentions: { parse: [] }, // niemand soll über das Feedback den ganzen Server anpingen können
      embeds: [
        {
          title: name ? `${titel} von ${name}` : titel,
          description: text,
          color: farbe,
          footer: { text: angaben },
          ...(bild && { image: { url: `attachment://${bild.name}` } }),
        },
      ],
      ...(bild && { attachments: [{ id: 0, filename: bild.name }] }),
    };
    for (let versuch = 1; ; versuch++) {
      const { ok, status, inhalt } = await poste(adresse + "?wait=true", packe("payload_json", nachricht, "files[0]", bild));
      if (ok) return "";
      if (versuch < 3 && inhalt.code == 220001) {
        // In einem Forum-Kanal wird jedes Feedback ein eigener Beitrag, und der braucht eine Überschrift
        nachricht.thread_name = [...`${nachricht.embeds[0].title}: ${text}`.replace(/\s+/g, " ")].slice(0, 90).join("");
      } else if (versuch < 3 && status == 429) {
        await new Promise(weiter => setTimeout(weiter, Math.min(10, inhalt.retry_after || 2) * 1000));
      } else {
        return status == 401 || status == 404 ? "kanal" : "netz";
      }
    }
  },
};
