// Der Briefkasten zwischen Drazyx und Discord. Er läuft bei Cloudflare, der kostenlose Tarif reicht.
//
// Nur er kennt die Webhook-Adresse, in Drazyx steht bloß die Adresse vom Briefkasten. Er nimmt Feedback an, prüft es,
// baut daraus selbst die Nachricht für Discord und bremst alle, die zu viel schicken.
// Unter /updates/ liegen außerdem neue Drazyx-Versionen. Die gibt Cloudflare direkt heraus, dieses Skript hat damit nichts zu tun.
// Aufgestellt wird er mit  drazyx --feedback
import { DurableObject } from "cloudflare:workers";

const WEBHOOK = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/webhooks\/\d+\/[\w-]+$/;
const ARTEN = {
  idee: { titel: "Idee", farbe: 0x5fe3a1 },
  fehler: { titel: "Fehler", farbe: 0xff5252 },
  // Die Testnachricht beim Einrichten hat immer denselben Text. So kann sich niemand damit als Drazyx ausgeben
  test: { titel: "Verbunden", farbe: 0xdfeeff, text: "Ab jetzt landet hier, was jemand in Drazyx unter „Feedback“ schreibt." },
};
const HOECHSTENS = 9_000_000; // Bytes, mehr als 10 MB nimmt Discord nicht
const JE_PERSON = { anzahl: 5, minuten: 10, amTag: 20 };
const ALLE_AM_TAG = 300;

const antwort = (status, daten) => Response.json(daten, { status, headers: { "cache-control": "no-store" } });

/** Kürzt und nimmt Tricks heraus: Aus „[drazyx.de](andere Adresse)“ macht Discord einen Link, dem man nicht ansieht, wohin er führt.
    Und unsichtbare Zeichen können Text umdrehen oder verstecken. */
const kuerze = (text, laenge) =>
  [...String(text ?? "").replace(/[\0-\x08\x0b-\x1f\x7f-\x9f\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, "").replace(/\]\s*\(/g, "] (").trim()].slice(0, laenge).join("");

/** Nur echte PNG- und JPG-Dateien, erkannt am Anfang der Datei und nicht am Namen. */
async function bildart(datei) {
  const anfang = [...new Uint8Array(await datei.slice(0, 4).arrayBuffer())].map(b => b.toString(16).padStart(2, "0")).join("");
  return anfang == "89504e47" ? "png" : anfang.startsWith("ffd8ff") ? "jpg" : "";
}

/** Bei IPv6 hat jeder Anschluss Milliarden Adressen, mancher sogar tausende Blöcke davon. Gezählt wird deshalb nur der vordere Teil. */
function absender(ip) {
  if (!ip.includes(":")) return ip;
  const [vorne, hinten = ""] = ip.split("::");
  const teile = vorne.split(":").filter(Boolean), rest = hinten.split(":").filter(Boolean);
  while (ip.includes("::") && teile.length + rest.length < 8) teile.push("0");
  return [...teile, ...rest].slice(0, 3).map(t => t.toLowerCase().replace(/^0+(?=.)/, "")).join(":");
}

async function anDiscord(webhook, nachricht, bild, art, versuch = 1) {
  const brief = new FormData();
  brief.set("payload_json", JSON.stringify(nachricht));
  // Bilder von Fremden kommen verdeckt an, man sieht sie erst nach einem Klick
  if (bild) brief.set("files[0]", bild.slice(0, bild.size, art == "png" ? "image/png" : "image/jpeg"), `SPOILER_bild.${art}`);
  const r = await fetch(webhook + "?wait=true", { method: "POST", body: brief, headers: { "user-agent": "Drazyx-Briefkasten/1" }, signal: AbortSignal.timeout(20_000) });
  if (r.ok) return "";
  const fehler = await r.json().catch(() => ({}));
  if (versuch < 3) {
    if (fehler.code == 220001) {
      const { title, description } = nachricht.embeds[0]; // Forum-Kanal: Jeder Beitrag braucht eine Überschrift
      return anDiscord(webhook, { ...nachricht, thread_name: kuerze(`${title}: ${description}`.replace(/\s+/g, " "), 90) }, bild, art, versuch + 1);
    }
    if (r.status == 429) {
      await new Promise(weiter => setTimeout(weiter, Math.min(8, fehler.retry_after || 2) * 1000));
      return anDiscord(webhook, nachricht, bild, art, versuch + 1);
    }
  }
  return r.status == 401 || r.status == 404 ? "kanal" : "netz";
}

export default {
  async fetch(anfrage, env) {
    if (new URL(anfrage.url).pathname != "/") return antwort(404, { grund: "kaputt" });
    if (anfrage.method == "GET") return antwort(200, { briefkasten: "Drazyx", bereit: WEBHOOK.test(env.WEBHOOK ?? "") });
    if (anfrage.method != "POST") return antwort(405, { grund: "kaputt" });
    // Drazyx schickt nie einen Origin mit. Steht einer da, will eine Webseite über fremde Browser etwas einwerfen
    if (anfrage.headers.has("origin")) return antwort(403, { grund: "kaputt" });
    // Ohne Größenangabe geht nichts: Sonst könnte jemand unbegrenzt viel schicken
    const groesse = anfrage.headers.get("content-length");
    if (!/^\d{1,9}$/.test(groesse ?? "") || Number(groesse) > HOECHSTENS) return antwort(413, { grund: "kaputt" });
    if (!WEBHOOK.test(env.WEBHOOK ?? "")) return antwort(503, { grund: "kanal" });

    // Erst zählen, dann lesen. Wer flutet, kommt so gar nicht bis zu der Stelle, die Arbeit macht
    const zaehler = env.ZAEHLER.get(env.ZAEHLER.idFromName("alle"));
    const darf = await zaehler.darf(absender(anfrage.headers.get("cf-connecting-ip") ?? ""));
    if (darf != "ja") return antwort(429, { grund: darf });

    let daten, bild;
    try {
      const formular = await anfrage.formData(), roh = formular.get("daten");
      if (typeof roh != "string" || roh.length > 50_000) throw new Error("zu lang");
      daten = JSON.parse(roh);
      bild = formular.get("bild");
    } catch {
      return antwort(400, { grund: "kaputt" });
    }
    const { titel, farbe, text = kuerze(daten?.text, 3500) } = (Object.hasOwn(ARTEN, daten?.art) && ARTEN[daten.art]) || {};
    const name = kuerze(daten?.name, 40).replace(/\s+/g, " ");
    const angaben = /^(?:Drazyx|DRX) [\d.]+(, [\w .()äöüß+-]{1,60}){0,3}$/i.test(daten?.angaben ?? "") ? daten.angaben : "Drazyx";
    const art = bild instanceof Blob ? await bildart(bild) : null;
    if (!titel || !text || art === "") return antwort(400, { grund: "kaputt" });
    if (!(await zaehler.zaehle())) return antwort(429, { grund: "voll" });

    const nachricht = {
      username: "Drazyx Feedback",
      allowed_mentions: { parse: [] }, // niemand soll den ganzen Server anpingen können
      embeds: [{ title: name ? `${titel} von ${name}` : titel, description: text, color: farbe, footer: { text: angaben } }],
    };
    const grund = await anDiscord(env.WEBHOOK, nachricht, art ? bild : null, art).catch(() => "netz");
    return grund ? antwort(502, { grund }) : antwort(200, { ok: true });
  },
};

/** Zählt mit, damit niemand den Kanal flutet. Adressen speichert er nicht, nur ein Kürzel, das jeden Tag ein anderes ist. */
export class Zaehler extends DurableObject {
  async heute() {
    const tag = new Date().toISOString().slice(0, 10), heute = await this.ctx.storage.get("heute");
    return heute?.tag == tag ? heute : { tag, salz: crypto.randomUUID(), alle: 0, wer: {} };
  }
  async merke(heute) {
    await this.ctx.storage.put("heute", heute);
    await this.ctx.storage.setAlarm(Date.parse(heute.tag) + 86_400_000);
  }

  /** Darf diese Person gerade noch etwas einwerfen? Jeder Versuch zählt, auch ein kaputter. */
  async darf(wer) {
    const jetzt = Date.now(), heute = await this.heute();
    if (heute.alle >= ALLE_AM_TAG) return "voll";
    const summe = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(heute.salz + wer));
    const kuerzel = [...new Uint8Array(summe).slice(0, 8)].map(b => b.toString(16).padStart(2, "0")).join("");
    const zeiten = heute.wer[kuerzel] ?? [];
    if (zeiten.length >= JE_PERSON.amTag || zeiten.filter(z => z > jetzt - JE_PERSON.minuten * 60_000).length >= JE_PERSON.anzahl) return "pause";
    if (Object.keys(heute.wer).length >= 5000) heute.wer = {}; // so viele auf einmal ist ein Angriff, da reicht die Grenze für alle
    heute.wer[kuerzel] = [...zeiten, jetzt];
    await this.merke(heute);
    return "ja";
  }

  /** Eine Nachricht für den Kanal. false heißt: Für heute sind es genug. */
  async zaehle() {
    const heute = await this.heute();
    if (heute.alle >= ALLE_AM_TAG) return false;
    heute.alle++;
    await this.merke(heute);
    return true;
  }

  /** Um Mitternacht ist alles vergessen. */
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
