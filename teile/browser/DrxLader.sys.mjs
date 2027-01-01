// Fragt bei Programmen nach, bevor du sie startest. „Teste mal mein Spiel“ ist die häufigste Masche, mit der auf Discord Konten
// geklaut werden: In Wirklichkeit ist es ein Programm, das deine Passwörter kopiert. Drazyx schaut nur auf Namen, Herkunft und
// Inhaltsverzeichnis, und das auf deinem PC. Erst wenn du es willst, fragt es VirusTotal, und auch da nur mit der Prüfsumme.

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import { setTimeout } from "resource://gre/modules/Timer.sys.mjs";
import { GRATIS } from "chrome://drx/content/DrxMarken.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  Downloads: "resource://gre/modules/Downloads.sys.mjs",
  DrxWache: "chrome://drx/content/DrxWache.sys.mjs",
});

const AN = "drx.lader";
const BEKANNT = "drx.lader.bekannt"; // hier hast du „nicht mehr fragen“ angekreuzt
const WINDOWS = AppConstants.platform == "win";
const FLUT = 30; // mehr Downloads pro Minute aus einem Tab sind keine Absicht mehr
const { prefs } = Services;

const worte = text => new Set(text.trim().split(/\s+/));

/** Dateien, die etwas ausführen, sobald man sie öffnet. Auf Linux gehören Windows-Programme dazu: Die laufen mit Wine. */
const PROGRAMM = worte(
  "exe msi scr pif bat cmd jar " +
    (WINDOWS
      ? "com msix msixbundle appx appxbundle appinstaller application appref-ms msp mst ps1 psm1 psc1 ps1xml vb vbs vbe js jse ws wsf wsh wsc sct shb hta cpl reg lnk xll xbap msc chm hlp inf ins isp job gadget diagcab " +
        "settingcontent-ms library-ms search-ms searchconnector-ms rdp mde ade accde pyw pyz iso img vhd vhdx wim"
      : "sh run bin appimage x86_64 deb rpm flatpak flatpakref snap desktop py pyz")
);
/** In Archiven steckt so etwas auch bei harmlosen Sachen. */
const ALLTAG = worte("bin py pyw pyz desktop js reg com inf chm hlp");
const ARCHIV = /\.(zip|rar|7z|tar|t?gz|t?bz2?|t?xz|zst|cab|ace|arj|lzh|z)[\s.]*$/i;
/** Harmlose Endungen, hinter denen sich Programme gern verstecken: „rechnung.pdf.exe“. */
const VERKLEIDUNG = /\.(pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|gif|webp|avif|bmp|svg|mp[34]|mkv|avi|mov|webm|wav|ogg|zip|rar|7z|html?)[\s._-]*\.\w+$/i;

/** Hierüber kann dir jeder alles schicken: Chats, Mails und Seiten zum Hochladen. */
const JEDER = `
  cdn.discordapp.com media.discordapp.net web.whatsapp.com web.telegram.org mail.google.com mail-attachment.googleusercontent.com googleusercontent.com drive.google.com drive.usercontent.google.com
  docs.google.com firebasestorage.googleapis.com storage.googleapis.com attachments.office.net outlook.live.com outlook.office.com onedrive.live.com 1drv.com 1drv.ms sharepoint.com blob.core.windows.net gmx.net web.de
  dropbox.com dropboxusercontent.com mega.nz mega.io mega.co.nz mediafire.com gofile.io pixeldrain.com wetransfer.com wetransfer.net we.tl file.io catbox.moe workupload.com krakenfiles.com
  uploadhaven.com upload.ee sendspace.com 4shared.com files.fm filebin.net transfer.sh temp.sh tmpfiles.org uguu.se qu.ax zippyshare.com anonfiles.com bayfiles.com send.now send.cm bowfile.com
  rapidgator.net nitroflare.com turbobit.net 1fichier.com ddownload.com filefactory.com katfile.com hitfile.net sendgb.com transfernow.net swisstransfer.com smash.gg fromsmash.com box.com
  icedrive.net pcloud.com pcloud.link koofr.net disk.yandex.ru disk.yandex.net yandex.ru cloud.mail.ru terabox.com 1024tera.com jumpshare.com pastebin.com hastebin.com
  amazonaws.com digitaloceanspaces.com backblazeb2.com wasabisys.com supabase.co cloudinary.com ipfs.io steamusercontent.com vk.com userapi.com`.trim().split(/\s+/);

/** Hersteller und Verzeichnisse, die selbst prüfen. Da fragt Drazyx nicht. */
const HERSTELLER = `
  drazyx.de steampowered.com steamstatic.com steamcontent.com valvesoftware.com discord.com discordapp.net epicgames.com unrealengine.com riotgames.com leagueoflegends.com playvalorant.com riotcdn.net
  rockstargames.com ubisoft.com ubi.com battle.net blizzard.com ea.com gog.com gog-statics.com cdprojektred.com roblox.com rbxcdn.com minecraft.net mojang.com hoyoverse.com playstation.net xbox.com
  microsoft.com visualstudio.com windowsupdate.com aka.ms dl.google.com apple.com cdn-apple.com mozilla.org mozilla.net waterfox.com waterfox.net brave.com opera.com vivaldi.com torproject.org
  nvidia.com amd.com intel.com logitech.com logi.com corsair.com razer.com razerzone.com steelseries.com hyperx.com roccat.com elgato.com asus.com msi.com gigabyte.com asrock.com lenovo.com dell.com
  hp.com acer.com samsung.com lg.com sony.com epson.com canon.de canon-europe.com brother.com brother.de avm.de fritz.com
  modrinth.com curseforge.com forgecdn.net fabricmc.net minecraftforge.net neoforged.net papermc.io purpurmc.org quiltmc.org prismlauncher.org lunarclient.com lunarclientprod.com badlion.net labymod.net
  replaymod.com optifine.net geysermc.org obsproject.com videolan.org 7-zip.org win-rar.com rarlab.com notepad-plus-plus.org python.org pypi.org pythonhosted.org nodejs.org java.com oracle.com adoptium.net
  azul.com jetbrains.com git-scm.com docker.com unity.com unity3d.com godotengine.org blender.org freecad.org prusa3d.com bambulab.com bblmw.com ultimaker.com autodesk.com onshape.com
  libreoffice.org documentfoundation.org gimp.org inkscape.org krita.org audacityteam.org kde.org gnome.org teamspeak.com spotify.com scdn.co whatsapp.com telegram.org signal.org zoom.us
  bitwarden.com proton.me protonvpn.com mullvad.net claude.ai anthropic.com claudeusercontent.com openai.com chatgpt.com oaiusercontent.com
  archlinux.org cachyos.org manjaro.org endeavouros.com debian.org ubuntu.com canonical.com fedoraproject.org linuxmint.com opensuse.org nixos.org flathub.org winehq.org lutris.net heroicgameslauncher.com
  raspberrypi.com raspberrypi.org home-assistant.io balena.io rufus.ie ventoy.net elster.de`.trim().split(/\s+/);

/** Freie Programme liegen oft auf fremden Rechnern. Kommt man von ihrer eigenen Seite, ist das in Ordnung. */
const MIT_SPIEGELN = `
  videolan.org libreoffice.org documentfoundation.org gimp.org blender.org inkscape.org krita.org audacityteam.org freecad.org obsproject.com 7-zip.org notepad-plus-plus.org winehq.org rufus.ie ventoy.net
  archlinux.org cachyos.org debian.org ubuntu.com linuxmint.com fedoraproject.org opensuse.org`.trim().split(/\s+/);

/** Hier kann auch jeder etwas hochladen, aber es ist der normale Weg für viele Programme. */
const OFFEN = ["github.com", "gitlab.com", "codeberg.org", "sourceforge.net", "itch.io"];
/** Ihre Dateien liegen zum Teil auf eigenen Rechnern. Gemeint ist die Seite davor. */
const GEMEINT = { "githubusercontent.com": "github.com", "sourceforge.net": "sourceforge.net", "itch.zone": "itch.io" };

const passtZu = (host, liste) => liste.some(a => host == a || host.endsWith("." + a));
const basisVon = host => {
  try {
    return Services.eTLD.getBaseDomainFromHost(host);
  } catch {
    return host;
  }
};
/** Auch aus „blob:https://mega.nz/…“: So heißen Dateien, die eine Seite erst im Browser zusammensetzt. */
const hostVon = adresse => {
  try {
    const url = new URL(adresse.replace(/^blob:/, ""));
    return /^https?:$/.test(url.protocol) ? url.hostname : "";
  } catch {
    return "";
  }
};
const endungVon = name => /\.([^.\s]+)[\s.]*$/.exec(name)?.[1].toLowerCase() ?? "";
/** Unter Arch heißen Programmpakete „spiel.pkg.tar.zst“. */
const istProgramm = name => PROGRAMM.has(endungVon(name)) || (!WINDOWS && /\.pkg\.tar(\.\w+)?$/i.test(name));

/* ── Inhaltsverzeichnis von Archiven ── */

const zahl = (b, ort, bytes) => {
  let wert = 0;
  for (let i = bytes - 1; i >= 0; i--) wert = wert * 256 + (b[ort + i] ?? 0);
  return wert;
};
const alsText = bytes => new TextDecoder().decode(bytes);

/**
 * Bei ZIP steht das Verzeichnis am Ende, dahinter kommt höchstens noch ein Kommentar. Betrüger hängen gern zwei Archive
 * aneinander: Das eine Programm zeigt dann das harmlose, das andere packt das gefährliche aus. Bleibt vorne oder dazwischen
 * etwas übrig, was im Verzeichnis nicht vorkommt, sagt Drazyx deshalb lieber, dass es nicht hineinsehen kann.
 */
async function zipNamen(pfad, groesse) {
  const hinten = await IOUtils.read(pfad, { offset: Math.max(0, groesse - 65_557) });
  let ende = hinten.length - 22;
  while (ende >= 0 && (zahl(hinten, ende, 4) != 0x06054b50 || ende + 22 + zahl(hinten, ende + 20, 2) != hinten.length)) ende--;
  const laenge = zahl(hinten, ende + 12, 4), ort = zahl(hinten, ende + 16, 4), schluss = groesse - hinten.length + ende;
  if (ende < 0 || laenge > 30_000_000 || ort == 0xffffffff) return {};
  if (ort + laenge > schluss) return { seltsam: true };
  const b = await IOUtils.read(pfad, { offset: ort, maxBytes: laenge + 4 }), namen = [];
  if (ort + laenge != schluss && zahl(b, laenge, 4) != 0x06064b50) return { seltsam: true }; // dazwischen darf nur der Zusatz für große Archive stehen
  let gesperrt = false, vorne = groesse;
  for (let i = 0; namen.length < 50_000 && i + 46 <= laenge && zahl(b, i, 4) == 0x02014b50; ) {
    const n = zahl(b, i + 28, 2), bis = i + 46 + n + zahl(b, i + 30, 2);
    gesperrt ||= (b[i + 8] & 1) == 1;
    vorne = Math.min(vorne, zahl(b, i + 42, 4));
    namen.push(alsText(b.subarray(i + 46, i + 46 + n)));
    // Hier kann noch ein zweiter Name stehen, und den nehmen viele Programme lieber
    for (let k = i + 46 + n; k + 9 < bis; k += 4 + zahl(b, k + 2, 2)) if (zahl(b, k, 2) == 0x7075) namen.push(alsText(b.subarray(k + 9, k + 4 + zahl(b, k + 2, 2))));
    i = bis + zahl(b, i + 32, 2);
  }
  return vorne && namen.length ? { seltsam: true } : { namen, gesperrt };
}

/** Bei RAR steht vor jeder gepackten Datei ein Kopf mit ihrem Namen. Drazyx springt von Kopf zu Kopf. */
async function rarNamen(pfad, groesse) {
  const namen = [], anfang = await IOUtils.read(pfad, { maxBytes: 8 });
  if (zahl(anfang, 0, 4) != 0x21726152) return {};
  const neu = anfang[6] == 1; // seit RAR 5 ist alles anders
  let ort = neu ? 8 : 7, gesperrt = false;
  for (let i = 0; i < 3000 && ort < groesse; i++) {
    const b = await IOUtils.read(pfad, { offset: ort, maxBytes: 4096 });
    let p = 0;
    if (neu) {
      p = 4;
      const naechste = () => {
        let wert = 0;
        for (let k = 0; k < 10; k++) {
          wert += (b[p] & 127) * 128 ** k;
          if (b[p++] < 128) break;
        }
        return wert;
      };
      const kopf = naechste(), ab = p, art = naechste(), flaggen = naechste(), dazu = flaggen & 1 ? naechste() : 0, daten = flaggen & 2 ? naechste() : 0;
      if (art == 4) return { namen, gesperrt: true }; // auch die Namen sind verschlüsselt
      if (art == 2) {
        const f = naechste();
        naechste();
        naechste();
        p += (f & 2 ? 4 : 0) + (f & 4 ? 4 : 0);
        naechste();
        naechste();
        const n = naechste();
        namen.push(alsText(b.subarray(p, p + n)));
        p = ab + kopf - dazu;
        if (dazu) naechste();
        gesperrt ||= dazu > 0 && naechste() == 1;
      }
      if (art == 5 || !kopf) break;
      ort += ab + kopf + daten;
    } else {
      const art = b[2], flaggen = zahl(b, 3, 2), kopf = zahl(b, 5, 2);
      if (art == 0x73 && flaggen & 0x80) return { namen, gesperrt: true };
      let daten = art == 0x74 || flaggen & 0x8000 ? zahl(b, 7, 4) : 0;
      if (art == 0x74) {
        const gross = flaggen & 0x100, n = zahl(b, 26, 2);
        if (gross) daten += zahl(b, 32, 4) * 2 ** 32;
        const name = b.subarray(gross ? 40 : 32, (gross ? 40 : 32) + n), schluss = name.indexOf(0);
        namen.push(alsText(schluss < 0 ? name : name.subarray(0, schluss)));
        gesperrt ||= (flaggen & 4) > 0;
      }
      if (art == 0x7b || kopf < 7) break;
      ort += kopf + daten;
    }
  }
  return { namen, gesperrt };
}

const bekannte = () => prefs.getStringPref(BEKANNT, "").split(/[\s,]+/).filter(Boolean);
const nurHeute = new Set();
const fertig = new WeakSet();
const offen = new WeakMap(); // Tab → Downloads, um die es in seinem Fenster gerade geht
const zuletzt = new WeakMap(); // Tab → seine letzten Downloads und wann sie kamen
const darfViel = new Set(); // Seiten, bei denen auch viele auf einmal in Ordnung sind, bis Drazyx zugeht
const tabVon = d => BrowsingContext.get(d.source.browsingContextId)?.top.embedderElement;

export const DrxLader = {
  async starte() {
    const beginn = Services.startup.getStartupInfo().process;
    const sieh = d => this.sieh(d).catch(e => console.error("Drazyx: Download prüfen", e));
    const liste = await lazy.Downloads.getList(lazy.Downloads.ALL);
    await liste.addView({
      onDownloadAdded: d => {
        if (d.succeeded && d.startTime < beginn) fertig.add(d); // von früher
        else if (this.istFlut(d)) fertig.add(d) && this.loesche(d).catch(console.error);
        else sieh(d);
      },
      onDownloadChanged: sieh,
    });
  },

  /**
   * Eine Seite kann nach einem einzigen Klick tausende Dateien herunterladen, bis die Festplatte voll ist. Ab der 31. in einer
   * Minute kommt aus diesem Tab keine mehr an, bis du entschieden hast.
   */
  istFlut(d) {
    const browser = tabVon(d), wer = browser?.contentPrincipal;
    if (!wer || wer.isSystemPrincipal) return false;
    const seite = hostVon(browser.currentURI?.spec ?? "") || hostVon(wer.originNoSuffix); // leere Fenster gehören der Seite, die sie öffnet
    if (darfViel.has(seite)) return false;
    const jetzt = Date.now(), alt = zuletzt.get(browser), stand = alt?.seite == seite ? alt : { seite, liste: [], voll: false };
    zuletzt.set(browser, stand);
    if (!stand.voll) {
      stand.liste = stand.liste.filter(x => jetzt - x.zeit < 60_000);
      if (stand.liste.length < FLUT) return !stand.liste.push({ d, zeit: jetzt });
      stand.voll = true;
    }
    // Die Frage nach den Programmen unter ihnen kommt erst danach
    stand.programme = [...(stand.programme ?? []), ...(offen.get(browser)?.lege() ?? [])];
    lazy.DrxWache.flut(browser, seite, stand.liste.length, {
      erlaube: () => darfViel.add(seite) && zuletzt.delete(browser),
      loesche: () => Promise.all(stand.liste.map(x => this.loesche(x.d).catch(console.error))),
      danach: async () => {
        await new Promise(weiter => setTimeout(weiter, 700));
        for (const x of stand.programme.splice(0)) if (await IOUtils.exists(x.d.target.path)) this.frage(x.d, x.fund);
      },
    });
    return true;
  },

  async sieh(d) {
    if (!d.succeeded || fertig.has(d)) return;
    fertig.add(d);
    if (!prefs.getBoolPref(AN, true) || d.hasBlockedData) return;
    const fund = await this.pruefe(d.target.path, d.source.url, d.source.referrerInfo?.originalReferrer?.spec);
    if (fund) this.frage(d, fund);
  },

  /**
   * Woher kommt eine Datei? „jeder“: Dort kann jeder etwas hochladen. „fremd“: Drazyx kennt die Seite nicht. „gut“: Hersteller.
   * Die Seite davor sagt wenig: Auf discord.com stehen auch Links zu fremden Programmen.
   */
  herkunft(datei, davor) {
    const von = hostVon(datei ?? ""), seite = hostVon(davor ?? ""), offen = h => passtZu(h, JEDER) || GRATIS.has(basisVon(h)) || GRATIS.has(h);
    const jeder = h => ({ art: "jeder", von: h.replace(/^www\./, "") });
    if (von && offen(von)) return jeder(von);
    if (von && passtZu(von, HERSTELLER)) return { art: "gut" };
    if (seite && offen(seite)) return jeder(seite);
    if (seite && passtZu(seite, MIT_SPIEGELN)) return { art: "gut" };
    const host = von || seite, haus = Object.keys(GEMEINT).find(a => passtZu(host, [a]));
    return { art: "fremd", von: GEMEINT[haus] ?? basisVon(host) };
  },

  /** null heißt: Da gibt es nichts zu fragen. */
  async pruefe(pfad, datei, davor) {
    const name = PathUtils.filename(pfad), { art, von } = this.herkunft(datei, davor), haus = OFFEN.includes(von);
    if (istProgramm(name)) {
      const verkleidet = VERKLEIDUNG.exec(name)?.[1].toUpperCase();
      if (verkleidet) return { was: "verkleidet", verkleidet, name, von, streng: true };
      return this.nachfragen(art, von) && { was: "programm", name, von, haus, streng: art == "jeder", mod: endungVon(name) == "jar" };
    }
    if (!ARCHIV.test(name) || !this.nachfragen(art, von)) return null;
    const drin = await this.schauHinein(pfad, endungVon(name)).catch(() => ({}));
    if (drin.programm) return { was: "archiv", name, von, haus, drin: drin.programm, streng: art == "jeder" };
    if (drin.seltsam) return { was: "blind", name, von, haus, streng: art == "jeder" };
    if (art != "jeder") return null;
    if (drin.gesperrt) return { was: "gesperrt", name, von, streng: true };
    // Ein Archiv in einem fast leeren Archiv: So verstecken Betrüger ein Programm vor Virenscannern
    const doppelt = drin.namen?.length <= 5 && drin.namen.some(n => ARCHIV.test(n));
    return drin.namen && !doppelt ? null : { was: "blind", name, von, streng: true };
  },
  nachfragen: (art, von) => art == "jeder" || (art == "fremd" && !bekannte().includes(von) && !nurHeute.has(von)),

  /** Liest nur, wie die Dateien im Archiv heißen. Ausgepackt wird nichts. In 7z und den meisten anderen sind auch die Namen mitgepackt. */
  async schauHinein(pfad, endung) {
    const { size } = await IOUtils.stat(pfad);
    const da = endung == "zip" ? await zipNamen(pfad, size) : endung == "rar" ? await rarNamen(pfad, size) : {};
    const programm = da.namen?.find(n => istProgramm(n) && !ALLTAG.has(endungVon(n)))?.split(/[\\/]/).at(-1);
    return { ...da, programm: programm?.replace(/\p{C}/gu, "") }; // unsichtbare Zeichen könnten die Endung verdrehen
  },

  /* ── Fragen ── */

  /**
   * Am liebsten in dem Tab, aus dem der Download kam. Geht der weg, bevor du entschieden hast, kommt die Frage wieder. Kommen
   * mehrere auf einmal, ist es trotzdem nur ein Fenster: Sonst könnte dich eine Seite mit hundert Fenstern aufhalten.
   */
  frage(d, fund, noch = 3) {
    let browser = tabVon(d);
    if (!browser?.isConnected || !browser.ownerDocument.defaultView.gBrowser?.getTabForBrowser?.(browser)) {
      browser = lazy.BrowserWindowTracker.getTopWindow({ private: d.source.isPrivate })?.gBrowser.selectedBrowser;
    }
    if (!browser) return;
    const fenster = browser.ownerDocument.defaultView, schon = offen.get(browser);
    fenster.DownloadsPanel?.hidePanel(); // die Liste mit den Downloads läge sonst darüber
    if (schon) {
      schon.alle.push({ d, fund });
      return void schon.zeige();
    }
    let entschieden = false;
    const alle = [{ d, fund }], frage = {
      alle,
      zeige() {},
      /** Wegräumen, ohne dass etwas entschieden ist. */
      lege() {
        entschieden = true;
        offen.delete(browser);
        dialog?.close();
        return alle;
      },
    };
    offen.set(browser, frage);
    const { closedPromise, dialog } = fenster.gBrowser.getTabDialogBox(browser).open(
      "chrome://drx/content/lader.html",
      { features: "resizable=no", modalType: Ci.nsIPrompt.MODAL_TYPE_CONTENT, keepOpenSameOriginNav: true },
      {
        funde: () => alle.map(x => x.fund),
        beiNeuen: zeige => (frage.zeige = zeige),
        entschieden: () => (entschieden = true),
        loesche: () => Promise.all(alle.map(x => this.loesche(x.d))),
        virustotal: () => this.virustotal(fenster, d),
        merke: () => alle.forEach(x => this.merke(x)),
      }
    );
    closedPromise.then(async () => {
      if (offen.get(browser) == frage) offen.delete(browser);
      if (entschieden || !noch) return;
      // Erst wenn die neue Seite steht, sonst schließt Firefox die Frage gleich wieder
      for (let i = 0; i < 20 && (!i || browser.webProgress?.isLoadingDocument); i++) await new Promise(r => setTimeout(r, 700));
      for (const x of alle) if (await IOUtils.exists(x.d.target.path)) this.frage(x.d, x.fund, noch - 1);
    });
  },

  merke({ d, fund: { von } }) {
    if (d.source.isPrivate) nurHeute.add(von);
    else if (!bekannte().includes(von)) prefs.setStringPref(BEKANNT, [...bekannte(), von].slice(-200).join(", "));
  },

  async loesche(d) {
    const liste = await lazy.Downloads.getList(lazy.Downloads.ALL);
    await liste.remove(d);
    await d.finalize(true);
    await IOUtils.remove(d.target.path, { ignoreAbsent: true });
  },

  /** Fragt nur nach der Prüfsumme. Die Datei selbst bleibt hier. */
  async virustotal(fenster, d) {
    const summe = await IOUtils.computeHexDigest(d.target.path, "sha256");
    fenster.openTrustedLinkIn("https://www.virustotal.com/gui/file/" + summe, "tab", { private: d.source.isPrivate });
  },
};
