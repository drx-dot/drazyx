// Passwörter aus einer Datei übernehmen, so wie Chrome, Edge, Opera und viele Passwort-Manager sie herausgeben.
//
// In der Datei stehen nur Seite, Name und Passwort. Haben alte und neue Passwörter dasselbe Konto, weiß man damit nicht,
// welches gilt. Chrome und Co. schreiben das aber unverschlüsselt in ihre eigene Datenbank: wann ein Konto zuletzt benutzt
// und wann sein Passwort geändert wurde. Dort sieht Drazyx nach. An den Browsern ändert sich dabei nichts.

import { ZWEITES } from "chrome://drx/content/DrxKonten.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  CSV: "resource://gre/modules/CSV.sys.mjs",
  LoginHelper: "resource://gre/modules/LoginHelper.sys.mjs",
  MigrationUtils: "moz-src:///browser/components/migration/MigrationUtils.sys.mjs",
});

const SPALTEN = {
  url: ["url", "login_uri", "website", "web site"],
  name: ["username", "login_username", "user name"],
  passwort: ["password", "login_password"],
  bereich: ["httprealm"],
  erstellt: ["timecreated"],
  benutzt: ["timelastused"],
  geaendert: ["timepasswordchanged"],
};

/** Für welche Webseite ein Passwort aus einer Handy-App gilt, falls Chrome es nicht selbst weiß. */
const APPS = {
  "com.amazon.mShop.android.shopping": "www.amazon.de",
  "com.discord": "discord.com",
  "com.disney.disneyplus": "www.disneyplus.com",
  "com.dropbox.android": "www.dropbox.com",
  "com.duolingo": "www.duolingo.com",
  "com.ebay.kleinanzeigen": "www.kleinanzeigen.de",
  "com.ebay.mobile": "www.ebay.de",
  "com.epicgames.fortnite": "www.epicgames.com",
  "com.epicgames.portal": "www.epicgames.com",
  "com.facebook.katana": "www.facebook.com",
  "com.facebook.lite": "www.facebook.com",
  "com.facebook.orca": "www.facebook.com",
  "com.github.android": "github.com",
  "com.google.android.gm": "accounts.google.com",
  "com.google.android.youtube": "accounts.google.com",
  "com.instagram.android": "www.instagram.com",
  "com.linkedin.android": "www.linkedin.com",
  "com.microsoft.office.outlook": "login.live.com",
  "com.microsoft.xboxone.smartglass": "login.live.com",
  "com.mojang.minecraftpe": "login.live.com",
  "com.netflix.mediaclient": "www.netflix.com",
  "com.nintendo.znca": "accounts.nintendo.com",
  "com.paypal.android.p2pmobile": "www.paypal.com",
  "com.pinterest": "www.pinterest.com",
  "com.reddit.frontpage": "www.reddit.com",
  "com.roblox.client": "www.roblox.com",
  "com.snapchat.android": "accounts.snapchat.com",
  "com.spotify.music": "accounts.spotify.com",
  "com.twitter.android": "x.com",
  "com.valvesoftware.android.steam.community": "steamcommunity.com",
  "com.vinted": "www.vinted.de",
  "com.zhiliaoapp.musically": "www.tiktok.com",
  "de.zalando.mobile": "www.zalando.de",
  "tv.twitch.android.app": "www.twitch.tv",
};

/** Chrome zählt Mikrosekunden seit 1601. */
const zeitVon = chrome => (chrome > 0 ? Math.round(chrome / 1000) - 11_644_473_600_000 : 0);

const zuletzt = login => Math.max(login.timeLastUsed || 0, login.timePasswordChanged || 0);

export const DrxUmzug = {
  /** Die Zeilen der Datei, oder null, wenn es keine Passwort-Datei ist. */
  async lies(pfad) {
    let spalten, zeilen;
    try {
      [spalten, zeilen] = lazy.CSV.parse(await IOUtils.readUTF8(pfad), ",");
    } catch {
      return null;
    }
    const wo = Object.fromEntries(
      Object.entries(SPALTEN).map(([was, namen]) => [was, spalten.find(s => namen.includes(s.trim().toLowerCase()))])
    );
    if (!wo.url || !wo.name || !wo.passwort) return null;
    return zeilen.map(z => Object.fromEntries(Object.entries(wo).map(([was, spalte]) => [was, (spalte && z[spalte]) || ""])));
  },

  /** Was die Browser auf Chrome-Basis über ihre Konten wissen, ohne die Passwörter: Die kann nur Chrome selbst lesen. */
  async frageBrowser(ordner) {
    const konten = new Map(), apps = new Map();
    const hole = async (datei, abfrage, je) => {
      if (!(await IOUtils.exists(datei))) return;
      const zeilen = await lazy.MigrationUtils.getRowsFromDBWithoutLocks(datei, "Drazyx", abfrage);
      for (const z of zeilen ?? []) je(name => z.getResultByName(name));
    };
    for (const wurzel of ordner) {
      const profile = [wurzel, ...(await IOUtils.getChildren(wurzel).catch(() => []))];
      for (const profil of profile) {
        for (const name of ["Login Data", "Login Data For Account"]) {
          await hole(
            PathUtils.join(profil, name),
            `SELECT origin_url, username_value, signon_realm, scheme, date_created, date_last_used, date_password_modified, times_used
             FROM logins WHERE blacklisted_by_user = 0`,
            feld => {
              const url = feld("origin_url"), schluessel = `${url}\n${feld("username_value")}`;
              const erstellt = zeitVon(feld("date_created"));
              const neu = { erstellt, benutzt: zeitVon(feld("date_last_used")), geaendert: zeitVon(feld("date_password_modified")) || erstellt, mal: feld("times_used") };
              // Anmeldefenster vom Browser statt von der Seite, zum Beispiel bei manchen Routern
              if (feld("scheme")) neu.bereich = feld("signon_realm").replace(/^\w+:\/\/[^/]*\//, "");
              const alt = konten.get(schluessel);
              if (!alt || Math.max(neu.benutzt, neu.geaendert) > Math.max(alt.benutzt, alt.geaendert)) konten.set(schluessel, neu);
            }
          ).catch(e => console.error("Drazyx: Zeiten der Passwörter", e));
        }
        await hole(
          PathUtils.join(profil, "Affiliation Database"),
          `SELECT a.facet_uri AS app, w.facet_uri AS seite FROM eq_class_members a JOIN eq_class_members w USING (set_id)
           WHERE substr(a.facet_uri, 1, 10) = 'android://' AND substr(w.facet_uri, 1, 8) = 'https://'
           ORDER BY length(w.facet_uri) DESC`,
          feld => apps.set(feld("app"), feld("seite"))
        ).catch(e => console.error("Drazyx: Webseiten zu Apps", e));
      }
    }
    return { konten, apps };
  },

  /** Aus den Zeilen werden Logins, mit allem, was sich dazu herausfinden ließ. */
  ordneZu(zeilen, { konten, apps }) {
    const logins = [];
    let ohneSeite = 0;
    for (const { url, name, passwort, bereich, ...zeiten } of zeilen) {
      let seite = url;
      if (/^android:/i.test(url)) {
        const app = url.replace(/\/$/, ""), paket = app.slice(app.lastIndexOf("@") + 1);
        seite = apps.get(app) ?? (APPS[paket] && `https://${APPS[paket]}`);
        if (!seite) {
          ohneSeite++;
          continue;
        }
      }
      const zahl = wert => Number(wert) || 0, bekannt = konten.get(`${url}\n${name}`);
      const z = bekannt ?? { erstellt: zahl(zeiten.erstellt), benutzt: zahl(zeiten.benutzt), geaendert: zahl(zeiten.geaendert), mal: 0 };
      const realm = bekannt?.bereich ?? (bereich || null);
      logins.push({
        origin: /^\w+:\/\//.test(seite) || !seite ? seite : `https://${seite}`,
        username: name,
        password: passwort,
        httpRealm: realm,
        formActionOrigin: realm === null ? "" : null,
        timeCreated: z.erstellt || undefined,
        timeLastUsed: z.benutzt || z.geaendert || z.erstellt || undefined,
        timePasswordChanged: z.geaendert || z.erstellt || undefined,
        timesUsed: z.mal || 1,
      });
    }
    return { logins, ohneSeite };
  },

  /**
   * Legt Logins ab. Gibt es das Konto schon mit einem anderen Passwort, gilt das, das zuletzt benutzt oder geändert wurde.
   * Das andere geht nicht verloren: Es steht als zweites dabei, bis man es löscht.
   */
  async nimmAuf(logins) {
    const n = { neu: 0, geaendert: 0, da: 0, zweite: 0, fehler: 0 }, gruppen = new Map();
    for (const l of logins) {
      l.origin = lazy.LoginHelper.getLoginOrigin(l.origin) ?? "";
      if (!l.origin || !l.password) {
        n.fehler++;
        continue;
      }
      const schluessel = JSON.stringify([l.origin, l.httpRealm, l.username]);
      gruppen.set(schluessel, [...(gruppen.get(schluessel) ?? []), l]);
    }

    const dazu = [];
    for (const gruppe of gruppen.values()) {
      // Pro Passwort eins, das jüngste zuerst
      const verschieden = [];
      for (const l of gruppe.sort((a, b) => zuletzt(b) - zuletzt(a))) if (!verschieden.some(v => v.password == l.password)) verschieden.push(l);
      n.da += gruppe.length - verschieden.length;
      const { origin, httpRealm, username } = gruppe[0];
      const schon = (await Services.logins.searchLoginsAsync({ origin }))
        .filter(l => l.httpRealm == httpRealm && l.username == username)
        .map(l => l.QueryInterface(Ci.nsILoginMetaInfo));
      const haupt = schon.find(l => l.formActionOrigin != ZWEITES);

      for (const l of verschieden) {
        const gleich = schon.find(s => s.password == l.password);
        if (gleich) {
          n.da++;
          if (zuletzt(l) > zuletzt(gleich)) await this.aendere(gleich, { timeLastUsed: l.timeLastUsed });
        } else if (!haupt && l == verschieden[0]) {
          dazu.push(l);
        } else if (haupt && l == verschieden[0] && zuletzt(l) > zuletzt(haupt)) {
          const altes = lazy.LoginHelper.loginToVanillaObject(haupt);
          await this.aendere(haupt, { password: l.password, timePasswordChanged: l.timePasswordChanged, timeLastUsed: l.timeLastUsed });
          n.geaendert++;
          dazu.push({ ...altes, guid: null, zweites: true });
        } else {
          dazu.push({ ...l, zweites: true });
        }
      }
    }

    // Zweite Passwörter kennt nur, wer eine Webseite dazu hat. Bei Anmeldefenstern vom Browser gibt es kein Ziel zum Ausweichen
    const erste = dazu.filter(l => !l.zweites), zweite = dazu.filter(l => l.zweites && l.httpRealm === null);
    for (const zeile of await lazy.LoginHelper.maybeImportLogins(erste)) zeile.result == "added" ? n.neu++ : zeile.result == "no_change" ? n.da++ : n.fehler++;
    for (const l of zweite) {
      if (await this.legeDaneben(l).catch(e => console.error("Drazyx: Zweites Passwort", e))) n.zweite++;
    }
    return n;
  },

  aendere(login, werte) {
    const tasche = Cc["@mozilla.org/hash-property-bag;1"].createInstance(Ci.nsIWritablePropertyBag);
    for (const [name, wert] of Object.entries(werte)) if (wert !== undefined) tasche.setProperty(name, wert);
    return Services.logins.modifyLoginAsync(login, tasche);
  },

  /** Höchstens ein zweites pro Konto. Mehr alte Passwörter helfen niemandem. */
  async legeDaneben({ origin, username, password, timeCreated, timeLastUsed, timePasswordChanged, timesUsed }) {
    const da = (await Services.logins.searchLoginsAsync({ origin }))
      .filter(l => l.httpRealm === null && l.username == username)
      .map(l => l.QueryInterface(Ci.nsILoginMetaInfo));
    if (da.some(l => l.formActionOrigin == ZWEITES || l.password == password)) return false;
    for (const l of da) if (!l.formActionOrigin) await this.aendere(l, { formActionOrigin: origin });
    const vorhin = Math.min(Date.now(), ...da.map(zuletzt)) - 1000; // Weiß niemand, wie alt es ist, kommt es nach dem ersten
    await Services.logins.addLoginAsync(
      lazy.LoginHelper.vanillaObjectToLogin({
        origin,
        formActionOrigin: ZWEITES,
        httpRealm: null,
        username,
        password,
        usernameField: "",
        passwordField: "",
        guid: null,
        timeCreated: timeCreated || vorhin,
        timeLastUsed: timeLastUsed || vorhin,
        timePasswordChanged: timePasswordChanged || vorhin,
        timesUsed: timesUsed || 1,
        timeLastBreachAlertDismissed: 0,
      })
    );
    return true;
  },

  async ausDatei(pfad, ordner) {
    const zeilen = await this.lies(pfad);
    const { logins, ohneSeite } = this.ordneZu(zeilen, await this.frageBrowser(ordner));
    return { ...(await this.nimmAuf(logins)), ohneSeite };
  },
};
