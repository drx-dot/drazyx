// Erkennt nachgemachte Adressen: „steamcommunlty.com“, „discord-nitro.gift“, „paypal.com.konto-pruefen.ru“.
// Rechnet nur mit dem Namen der Adresse, ganz ohne Internet. Deshalb läuft es bei jeder Seite mit und verrät niemandem etwas.

// Name | echte Adressen | Wörter, an denen man die Marke in einer fremden Adresse erkennt
//   „+“ trennt zusammengesetzte Namen: Jeder Teil muss für sich passen, sonst wäre „simscommunity“ fast schon „steamcommunity“.
//   „*“ heißt: auch ein normales Wort oder sehr kurz. Zählt nur zusammen mit einem Köder („steam-gift“), nicht bei Tippfehlern.
//   „!“ vor dem Namen heißt: wird ständig nachgemacht. Name und Köder zusammen reichen dann für eine Warnung.
const MARKEN = `
!Steam|steampowered.com steamcommunity.com steamgames.com steamusercontent.com steamstatic.com steamcontent.com steam-chat.com steamserver.net steamchina.com steamdeck.com valvesoftware.com counter-strike.net dota2.com s.team steam.tv|steam+community steam+powered steam*
!Discord|discord.com discord.gg discordapp.com discordapp.net discord.gift discord.gifts discord.new discord.media discord.co discord.dev discord.design discord.store discord.tools discordmerch.com discordstatus.com discordsays.com discord-activities.com discordactivities.com discordpartygames.com discordquests.com dis.gd|discord discord+app hype+squad
!Twitch|twitch.tv twitch.com twitchcdn.net twitchsvc.net twitchapps.com ttvnw.net jtvnw.net ext-twitch.tv|twitch
!Epic Games|epicgames.com epicgames.dev fortnite.com unrealengine.com easy.ac fab.com epicgames.help|epic+games fortnite
!Roblox|roblox.com rbxcdn.com rblx.com rbx.com roblox.cn robloxlabs.com|roblox
!Minecraft|minecraft.net minecraftservices.com mojang.com minecraft-services.net|minecraft* mojang
!Riot Games|riotgames.com leagueoflegends.com playvalorant.com valorant.com pvp.net riotcdn.net lolesports.com valorantesports.com|riot+games leagueof+legends valorant*
!Rockstar Games|rockstargames.com rsg.sc|rockstar+games
Ubisoft|ubisoft.com ubi.com ubisoftconnect.com|ubisoft
Battle.net|battle.net blizzard.com battlenet.com.cn|battlenet blizzard*
PlayStation|playstation.com playstation.net sonyentertainmentnetwork.com|play+station
Nintendo|nintendo.com nintendo.de nintendo.net nintendo.co.jp nintendo.eu nintendo-europe.com|nintendo
!FACEIT|faceit.com faceit-cdn.net|faceit
YouTube|youtube.com youtu.be youtube-nocookie.com ytimg.com googlevideo.com yt.be youtubekids.com youtubeeducation.com|youtube
Google|google.com google.de gmail.com googlemail.com googleapis.com googleusercontent.com withgoogle.com google.dev gstatic.com goo.gl g.co android.com chrome.com blogger.com|google gmail googlemail
Instagram|instagram.com cdninstagram.com ig.me|instagram
Facebook|facebook.com fb.com fbcdn.net meta.com messenger.com fb.me fb.watch facebook.net metacareers.com|facebook
WhatsApp|whatsapp.com whatsapp.net wa.me|whatsapp
Telegram|telegram.org t.me telegram.me telesco.pe telegram.dog|telegram*
TikTok|tiktok.com tiktokcdn.com tiktokv.com tiktokshop.com|tiktok
Snapchat|snapchat.com snap.com sc-cdn.net|snapchat
Spotify|spotify.com scdn.co spotifycdn.com spotify.link spotify.net|spotify
Netflix|netflix.com nflxext.com nflximg.net nflxvideo.net nflxso.net|netflix
Disney+|disneyplus.com disney.com disney.de bamgrid.com|disneyplus
Microsoft|microsoft.com live.com outlook.com office.com office365.com microsoftonline.com hotmail.com onedrive.com sharepoint.com windows.com xbox.com skype.com msn.com azure.com microsoft365.com bing.com windows.net msauth.net msftauth.net cloud.microsoft|microsoft office365 onedrive outlook* xbox* microsoft+online
Apple|apple.com icloud.com me.com itunes.com apple.de cdn-apple.com mzstatic.com apple.news|icloud* itunes apple*
GitHub|github.com githubusercontent.com github.dev githubassets.com github.blog githubapp.com ghcr.io githubstatus.com|github
PayPal|paypal.com paypal.me paypal.de paypalobjects.com paypal-corp.com paypal-community.com|paypal
Klarna|klarna.com klarna.de klarnacdn.net klarnaservices.com|klarna
Amazon|amazon.de amazon.com amazonaws.com amazon-adsystem.com media-amazon.com ssl-images-amazon.com primevideo.com amazon.work amazon.jobs aboutamazon.com aboutamazon.de amzn.to amzn.eu a2z.com amazonpay.com amazon.dev aws.dev|amazon primevideo
eBay|ebay.de ebay.com ebayimg.com ebaystatic.com ebayinc.com ebay.us|ebay*
Kleinanzeigen|kleinanzeigen.de ebay-kleinanzeigen.de|kleinanzeigen
Vinted|vinted.de vinted.com vinted.net|vinted
Zalando|zalando.de zalando.com ztat.net zalando-lounge.de zalando-prive.fr zalando-payments.com|zalando
MediaMarkt|mediamarkt.de mediamarkt.com mediamarktsaturn.com|mediamarkt
Booking.com|booking.com bstatic.com booking.de|bookingcom
Sparkasse|sparkasse.de sparkassen.de s-finanzgruppe.de berliner-sparkasse.de s-sparkasse.de dsgv.de starmoney.de sparkasse-online.de sparkasse-banking.de|sparkasse sparkassen
Volksbank|vr.de volksbank.de bvr.de volksbanken-raiffeisenbanken.de volksbank.at atruvia.de|volksbank volksbanken raiffeisenbank
DKB|dkb.de|dkb*
Commerzbank|commerzbank.de commerzbank.com|commerzbank
comdirect|comdirect.de|comdirect
Postbank|postbank.de|postbank
Deutsche Bank|deutsche-bank.de db.com deutschebank.com deutsche-bank.com|deutsche+bank
Targobank|targobank.de|targobank
ING|ing.de ing.com ing-diba.de|ingdiba ing*
N26|n26.com|n26*
Consorsbank|consorsbank.de|consorsbank
Santander|santander.de santander.com|santander
Revolut|revolut.com revolut.me|revolut
Trade Republic|traderepublic.com|trade+republic
Coinbase|coinbase.com|coinbase
Binance|binance.com binance.us binance.org bnbstatic.com binance.vision|binance
Bitpanda|bitpanda.com|bitpanda
MetaMask|metamask.io|metamask
Ledger|ledger.com|ledgerlive ledger*
Trezor|trezor.io|trezor
OpenSea|opensea.io|opensea
DHL|dhl.de dhl.com deutschepost.de deutschepost.com dpdhl.com dhl-news.com dhlecommerce.com|dhl* deutsche+post
Hermes|myhermes.de hermesworld.com hermes-germany.de|myhermes hermes*
DPD|dpd.de dpd.com dpdgroup.com|dpd*
GLS|gls-pakete.de gls-group.com gls-group.eu gls.de gls-parcelshop.eu|gls*
Telekom|telekom.de t-online.de telekom.com magenta.de telekom-dienste.de|telekom*
Vodafone|vodafone.de vodafone.com|vodafone
GMX|gmx.net gmx.de gmx.com|gmx*
WEB.DE|web.de|webde*
ELSTER|elster.de|elster*
Dropbox|dropbox.com dropboxusercontent.com dropbox.tech getdropbox.com|dropbox
Skinport|skinport.com|skinport
DMarket|dmarket.com|dmarket
`;

const woerter = text => new Set(text.trim().split(/\s+/));

/** Wörter, mit denen Betrüger locken oder Druck machen. */
const KOEDER = woerter(`
  free gratis give giver gives gift gifts gifted gifter gifters gifting gifte gifties giftcard giftcode nitro boost boosts booster login logon signin signup anmelden anmeldung einloggen verify verification verif verified
  verifizierung verifizieren auth authorize authenticate authentication oauth support supports helpdesk helpcenter secure secured security sicherheit sicher schutz account accounts
  konto konten kunde kunden kundenservice kundendienst kundencenter kundenkonto update updates aktualisierung aktualisieren confirm confirmation bestaetigung bestaetigen bestatigung
  promo promos promotion promotions reward rewards bonus prize prizes winner gewinn gewinnspiel giveaway giveaways airdrop airdrops drop drops claim claims trade trades trading
  tradeoffer tradeoffers tradelink offer offers store workshop moderator moderators moderation mod mods staff application apply form exam academy guard redeem activate activation activated tan pushtan push
  photo phototan banking onlinebanking zoll zustellung sendung sendungen lieferung delivery paket pakete parcel package tracking verfolgung sendungsverfolgung verfolgen pruefen pruefung ueberpruefen payment payments pay
  zahlung zahlungen rechnung rechnungen billing invoice refund refunds erstattung recovery recover restore unlock unlocked entsperren freischalten freigabe suspended locked limited gesperrt
  alert alerts warning appeal appeals report reports copyright violation wallet wallets walletconnect connect sync validate validation resolve presale mint minting
  vote votes voting event events season case cases skins skin inventory profile profiles redirect session tickets ticket partner partners premium subscription subscribe
  ident identity identitaet legitimation sepa ueberweisung umstellung formular termin frist lucky spin spins wheel raffle raffles fix captcha captchas playtest beta test testing
  csgo cs2 cs go2 dota dota2 rust pubg valorant facepunch esport esports majors major pgl blast rival rivals tournament tournaments camp campaign campaigns loot supply supplies exclusive exclusives
  premiere premieres earn earns summer christmas halloween winter hype mail hypemail hypesquad windows10 windows11`);
/** Füllwörter: machen aus einer Marke noch keinen Betrug, dürfen aber daneben stehen. */
const FUELLUNG = woerter(`
  www wwww ww com net org de eu us uk at ch ru io app apps web online official offiziell team teams group center centre portal mobile mail email meine mein my the get go new now
  today info home page pages site sites client user users member members public service services server servers bot bots shop market game games gaming play player join invite invites community
  comunity code codes key keys card cards pro plus deutschland germany german europe international global world media social hub id link links url one direct live tv chat https http guild squad
  dev developer developers program programm for your you with and in on to by from x s a e gg main general broadcast details manage content access form forms`);

/** Hier bekommt jeder kostenlos eine Adresse. Steht davor eine Marke, ist das fast nie die Marke selbst. */
export const GRATIS = woerter(`
  vercel.app netlify.app pages.dev workers.dev web.app firebaseapp.com herokuapp.com github.io gitlab.io glitch.me repl.co replit.app replit.dev onrender.com surge.sh render.com
  weebly.com weeblysite.com wixsite.com wixstudio.com wordpress.com blogspot.com webflow.io framer.app framer.website carrd.co godaddysites.com myshopify.com square.site strikingly.com
  canva.site my.canva.site start.page r2.dev duckdns.org ngrok.io ngrok.app ngrok-free.app ngrok-free.dev trycloudflare.com loca.lt serveo.net fly.dev deno.dev up.railway.app 000webhostapp.com 000.pe
  rf.gd epizy.com infinityfreeapp.com great-site.net byethost.com altervista.org azurewebsites.net azurestaticapps.net cloudfront.net amplifyapp.com ipfs.io dweb.link
  mystrikingly.com jimdofree.com jimdosite.com webador.de webador.com webnode.page yolasite.com ucoz.ru ucoz.com tilda.ws bubbleapps.io softr.app typedream.app gitbook.io notion.site
  tripod.com angelfire.com zapier.app lovable.app bolt.host base44.app hostinger.site hostingersite.com wpenginepowered.com wpcomstaging.com ddns.net hopto.org zapto.org sytes.net
  serveuser.com swtest.ru webservis.ru cu.ma serveirc.com servehttp.com myftp.org no-ip.org dynv6.net mybluehost.me kit.com`);

// Übersetzer und Archive zeigen fremde Seiten unter eigenem Namen
const DURCHREICHER = woerter(`translate.goog archive.org archive.ph archive.is archive.today cdn.ampproject.org`);
/** Hier haben Marken, Spiele und Firmen ganz normal ihre eigene Ecke: discord.fandom.com, epicgames.zendesk.com. */
const HAEUSER = woerter(`
  fandom.com wikia.com wiki.gg zendesk.com freshdesk.com atlassian.net statuspage.io slack.com sharepoint.com okta.com auth0.com onelogin.com myworkdayjobs.com greenhouse.io lever.co workable.com
  personio.de softgarden.io tumblr.com medium.com substack.com itch.io uptodown.com softonic.com softonic-ar.com apkpure.com informer.com lo4d.com filehippo.com en-us.com hypixel.net gamepedia.com
  stackexchange.com uservoice.com canny.io discourse.group readthedocs.io bandcamp.com eventbrite.com ticketmaster.com shop.app akamaihd.net akamaized.net edgekey.net`);
/** Ämter und Hochschulen: Diese Endungen bekommt nicht jeder. */
const AMTLICH = /(^|\.)(gov|edu|mil|gv|ac)(\.[a-z]{2})?$/;

/** Andere Namen und Wörter, die einer Marke zufällig ähneln. Durchgesehen an der Million meistbesuchter Webseiten. */
const HARMLOS = woerter(`
  steamlocomotive mofang switch stitch kwitch witch streaming streamingcommunity stampcommunity stremio-community-subtitles saitama-criterium lestriconautes stitchfix riftgame paypay
  klara klasna klarta vinteo vinced revolt amaron facet facettes openseo openspa skinsort skisport spinport dgmarket dp-market mediamart mediapart mediapark medi-market mediasmart
  medismart medimart medi-mart postrank bigpanda betpanda betpanda-casino leaderlive lenderlive tresor treezor tregor lannion-tregor instarem instacam microport microhost microspot
  microset microbot michsoft mirsoft macosoft milkosoft nestflix netclix batelnet battlenest battlebet battleint battleye tik-tak tiktak tiktop cosydirect cudirect cendirect cabdirect
  cbtdirect camdirect ctdirect coindirect cosmodirect cdedirect cw-direct com-redirect taikobank grithub sportify robloh robox rolbox rdblox fortnine travelrepublic treatrepublic
  trendpublic true-public volksbund commercebank santanet infoblox gmall whatwapp primeview consolebang sparkbase fackit ledgertide ledgervibe ledgerwire ledgerlane bookingpam bookingor
  bookingcore indiba santoandre microsafi googl instagr telekom-mail dischord`);
/** Von dort auch: echte Seiten mit einer Marke im Namen. Manche gehören ihr, andere sind Fanseiten oder Statistiken. */
const GEPRUEFT = woerter(`
  3dmarket.mx 3dmarket.rs 9to5google.com admarket.co amazon.science amazonas.am.gov.br amazonbot.amazon amazone.de amazone.net amazongames.com amazonservices.com amazonses.com
  amazonwebservices.com amazonwebservices.com.cn amazonwebservices.eu atspotify.com betterdiscord.app betterroblox.com betterroblox.net binance.cloud binance.info byspotify.com
  chong-mail.net d-markets.net deutsche-bank.mobi devolksbank.nl discord-avatar.com discord.band discord.center discord.com.de discord.do discord.io discord.me discord.net discord.org
  discord.st discordbotlist.com discordcdn.com discordhome.com discordinvites.net discordlist.space discordpfp.gg discords.com discordserver.info discordservers.com discordtemplates.me
  disney-plus.net dropbox.jobs dropboxcaptcha.com dropboxmail.com dropboxpartners.com dropboxpayments.com dropboxteam.com e-postbank.bg epicgames.net epicgamescdn.com epicgamesjapan.com
  epicgameskorea.com epostbank.go.kr eslfaceitgroup.com facebook.design facebook.org facebookemail.com facebookgames.com facebookgroups.com facebookhome.com
  facebooklive.com facebookmail.com facebookmobile.com facebooknews.com facebookportal.com faceit-stats.me faceitanalyser.com faceitanalytics.com
  faceitfinder.com faceitlens.com faceitstats.co faceitsync.com faceittracker.net faceitvision.net foerde-sparkasse.de fortnite-api.com fortnite.bot fortnite.com fortnite.gg
  fortnitedb.com fortniteinsider.com fortnitetracker.com fromspotify.com github.careers github.community github.day github.net github.org gonintendo.com google.cat google.net google.org
  google.play googleapps.com googlebot.com googlegroups.com googlemail.com googlemail.net googlemaps.com googlepages.com googleplay.com googleplus.com insidefacebook.com instagram.net
  instagrampartners.com klarna.app klarna.net klarnapayments.com kleinanzeigen.at kleinanzeigen.com leagueoflegends.asia leagueoflegends.ca leagueoflegends.cn leagueoflegends.co
  leagueoflegends.co.kr leagueoflegends.com leagueoflegends.info leagueoflegends.mx leagueoflegends.net leagueoflegends.us loginwithamazon.com metamask.com microsoft.cloud
  microsoft.design microsoft.net microsoft.us microsoftapp.net microsoftemail.com microsoftevents.com microsofthk.com microsoftidentity.com microsoftonline-p.cn microsoftonline-p.com
  microsoftonline-p.net microsoftonline-p.net.cn microsoftonline.cn microsoftonline.com microsoftonline.de microsoftonline.us microsoftpartnercommunity.com microsoftrewards.com
  microsoftstore.com microsoftstore.com.cn microsoftstoreemail.com microsoftusercontent.com multitwitch.tv mynintendonews.com mypostbank.de netflix.net netflix.shop netflixtest.net
  nintendo-europe-media.com nintendo-media.com nintendo-online.de nintendoblast.com.br nintendoeurope.com nintendoworldreport.com office365-net.cn office365-net.de office365-net.us
  office365.cn office365.com office365.de office365.net office365.us onmicrosoft.cn onmicrosoft.co onmicrosoft.com onmicrosoft.de onmicrosoft.us
  patriotgames.uk payments-amazon.com playstation.org playstationemail.com postbank.bg postbank.co.za postbank.com postbank.de postbank.ir principiadiscordia.com revolut.codes
  riot-games.com riotgames.asia riotgames.biz riotgames.com riotgames.in riotgames.net riotgames.org riotgames.us roblox.com.br roblox.com.tr roblox.net roblox.us robloxcdn.com
  robloxdatabase.com robloxden.com robloxsong.com s-microsoft.com santanderglobalcards.com santandergroup.net santandermedia.com santandertrade.com santanderusa.com santanderx.com
  satcomdirect.com slowtwitch.com sparkasse.at sparkasse.it sparkasse.mk sparkassen-direkt.de sparkassen-finanzportal.de sparkassen-kreditkarten.de sparkassen-mediacenter.de
  spotify.design spotify.dev spotifycodes.com sssinstagram.com ssstiktok.gold ssstiktok.me ssyoutube.com ssyoutube.me thefacebook.com thefacebook.net thehub-amazon.com tiktok.shop
  tiktokacademy.com tiktokglobalshop.com tiktokglobalshop.us tiktokio.app tiktokio.com tiktokio.net tiktokio.tools tiktokio.world tiktokshops.eu tiktokshops.us tiktokv.com tiktokv.eu
  tiktokv.us tiktokw.eu tiktokw.us togithub.com tospotify.com twitch-extension-backend.com twitchalerts.com twitchapp.net twitchcon.com twitchdrops.app twitchemotes.com twitchfilm.com
  twitchfilm.net twitchmetrics.net twitchnosub.com twitchoverlay.tv twitchstats.net twitchtracker.com twitchvods.app twitchy.com ubisoft.org ubisoftgroup.com vinted.shop vintedapp.com
  vintedgo.com vodafone.ind.in vodafone.ne.jp vodafoneidea.com vodafoneidea.in vodafonemail.de vodafonenet.ro vodafoneplay.in volksbank.it volksbanking.de whatsapp-plus.info
  whatsapp-plus.me whatsapp-plus.net whatsapp.biz whatsapp.info whatsapp.org withspotify.com wow-forever-twitch-extension-cdn.com youtubegaming.com youtubego.co.id youtubego.co.in
  youtubego.com youtubego.com.br youtubego.id youtubego.in zalando.net zalando.org`);

/* ── Vergleichen ── */

// Kyrillisch und Griechisch, was wie lateinische Buchstaben aussieht. Akzente fallen schon vorher weg
const DOPPELGAENGER = {
  а: "a", в: "b", с: "c", ԁ: "d", е: "e", һ: "h", н: "h", і: "i", ӏ: "l", ј: "j", к: "k", м: "m", о: "o", р: "p", ԛ: "q", г: "r", ѕ: "s", т: "t", у: "y", ѵ: "v", ԝ: "w", х: "x",
  α: "a", β: "b", ε: "e", η: "n", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t", υ: "u", χ: "x", ω: "w", ı: "i", ł: "l", ø: "o", đ: "d", ɡ: "g", ß: "ss", æ: "ae", œ: "oe",
};
const ZIFFERN = { 0: "o", 1: "l", 3: "e", 4: "a", 5: "s", 6: "b", 7: "t", 8: "b", 9: "g" };

/** Adressen mit besonderen Zeichen reisen als „xn--dscord-p9a“ durchs Netz. Zurück kommt „dıscord“. */
export function entfalte(host) {
  return host
    .split(".")
    .map(teil => {
      if (!teil.startsWith("xn--")) return teil;
      const rein = teil.slice(4), strich = rein.lastIndexOf("-");
      const zeichen = strich > 0 ? [...rein.slice(0, strich)] : [];
      let nummer = 128, ort = 0, neigung = 72, i = strich > 0 ? strich + 1 : 0;
      while (i < rein.length) {
        const vorher = ort;
        for (let gewicht = 1, k = 36; ; k += 36) {
          if (i >= rein.length) return teil;
          const c = rein.charCodeAt(i++), ziffer = c < 58 ? c - 22 : c - 97;
          ort += ziffer * gewicht;
          const grenze = k <= neigung ? 1 : k >= neigung + 26 ? 26 : k - neigung;
          if (ziffer < grenze) break;
          gewicht *= 36 - grenze;
        }
        const laenge = zeichen.length + 1;
        let schritt = vorher ? (ort - vorher) >> 1 : Math.floor(ort / 700), k = 0;
        schritt += Math.floor(schritt / laenge);
        for (; schritt > 455; k += 36) schritt = Math.floor(schritt / 35);
        neigung = k + Math.floor((36 * schritt) / (schritt + 38));
        nummer += Math.floor(ort / laenge);
        ort %= laenge;
        if (nummer > 0x10ffff) return teil;
        zeichen.splice(ort++, 0, String.fromCodePoint(nummer));
      }
      return zeichen.join("");
    })
    .join(".");
}

const latein = text =>
  [...text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")].map(z => DOPPELGAENGER[z] ?? z).join("");

/** Was für das Auge gleich aussieht, wird gleich: „rn“ und „m“, „cl“ und „d“, „l“, „i“ und „1“, „0“ und „o“. */
const gerippe = text =>
  text
    .replace(/[013-9]/g, z => ZIFFERN[z])
    .replace(/rn|nn/g, "m")
    .replace(/vv/g, "w")
    .replace(/cl/g, "d")
    .replace(/[ij]/g, "l")
    .replace(/(.)\1+/g, "$1");

/** Wie viele Tippfehler liegen zwischen zwei Wörtern? Ein Dreher zählt als einer. Hört auf, sobald es mehr als „hoechstens“ sind. */
function abstand(a, b, hoechstens) {
  if (Math.abs(a.length - b.length) > hoechstens) return hoechstens + 1;
  let vorvor = [], vor = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const zeile = [i];
    let beste = i;
    for (let j = 1; j <= b.length; j++) {
      let w = Math.min(vor[j] + 1, zeile[j - 1] + 1, vor[j - 1] + (a[i - 1] != b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1]) w = Math.min(w, vorvor[j - 2] + 1);
      zeile[j] = w;
      if (w < beste) beste = w;
    }
    if (beste > hoechstens) return hoechstens + 1;
    [vorvor, vor] = [vor, zeile];
  }
  return vor[b.length];
}

const liste = [];
const echte = new Map(); // echte Adresse → Marke
for (const zeile of MARKEN.trim().split("\n")) {
  const [name, adressen, namen] = zeile.split("|");
  const marke = { name: name.replace("!", ""), beliebt: name[0] == "!", adressen: adressen.split(" "), woerter: [] };
  for (const w of namen.split(" ")) {
    const wort = w.replace(/[+*]/g, "");
    marke.woerter.push({ wort, teile: w.includes("+") ? w.split("+") : null, gerippe: gerippe(wort), schwach: w.endsWith("*") });
  }
  marke.muster = new RegExp(`(^|[.-])(${marke.adressen.filter(a => a.length > 6).map(a => a.replaceAll(".", "[.-]")).join("|") || "$^"})[.-]`);
  for (const a of marke.adressen) echte.set(a, marke);
  liste.push(marke);
}

/** Welcher Marke gehört diese Adresse wirklich? */
export const gehoertZu = basis => echte.get(basis)?.name ?? "";

// „glft“ und „nltro“ locken genauso
const KOEDER_G = new Set([...KOEDER].filter(w => w.length > 3).map(gerippe));
/** Tut so, als käme gleich „www“ oder „https“: „wvvw-“, „wwvv-“, „httpss-www-“ */
const WWW = /^[a-z]?(h[it]*t+p*s*)?[a-z]?[wv]{2,}[a-z]?$|^[a-z]?hi?t+p+s*[a-z]?$/;

/** Köder 1, Füllwort 0, sonst null. */
function wortart(wort) {
  if (KOEDER.has(wort) || (wort.length > 3 && KOEDER_G.has(gerippe(wort)))) return 1;
  return FUELLUNG.has(wort) || /^\d+$/.test(wort) ? 0 : null;
}

/**
 * Zerlegt, was rund um die Marke steht, in bekannte Wörter: „free“ und „nitro“. Zurück kommt, wie viele Köder dabei sind, oder
 * null, wenn etwas Fremdes übrig bleibt. Rechnet von hinten nach vorn. So kann auch eine Adresse, die sich auf tausend Arten
 * zerlegen lässt, den Browser nicht aufhalten.
 */
function rest(text) {
  if (text.length > 4 && WWW.test(text) && !/^w{3}$|^https?w{3}$/.test(text)) return 1;
  const ab = new Array(text.length).fill(null).concat(0);
  for (let i = text.length - 1; i >= 0; i--) {
    for (let n = Math.min(text.length - i, 18); n > 0; n--) {
      if (ab[i + n] === null) continue;
      const art = wortart(text.slice(i, i + n));
      if (art !== null) ab[i] = Math.max(ab[i] ?? 0, ab[i + n] + art);
    }
  }
  return ab[0];
}

/**
 * „steamcommunity“ ist die meistgefälschte Adresse überhaupt, oft mit vielen Fehlern auf einmal: „stleamcommunlmnulity“.
 * Ohne Vokale und mit „m“ statt „n“, „r“ und „rn“ bleibt trotzdem immer „stmcmt“ übrig.
 */
function wieSteam(flach) {
  const k = gerippe(flach).replace(/[aeiouyl]/g, "").replace(/[mnr]+/g, "m").replace(/(.)\1+/g, "$1");
  return flach.length >= 11 && k.startsWith("stmcmt") && /c.*[uv]/.test(flach) && !/communit(y|ies)|count|cent|cont|cret|cart|curt|creat|comet|current/.test(flach);
}

/** Ist „teil“ ein verschriebenes „wort“? Zurück kommt, wie weit es daneben liegt, oder -1. */
function verschrieben(teil, w) {
  const { wort } = w;
  if (teil[0] != wort[0] && gerippe(teil)[0] != w.gerippe[0]) return -1;
  if (!w.teile) {
    const erlaubt = wort.length >= 9 ? 2 : wort.length >= 6 ? 1 : 0;
    const d = erlaubt ? abstand(teil, wort, erlaubt) : 1;
    return d <= erlaubt ? d : -1;
  }
  // zusammengesetzt: Es gibt eine Stelle, an der beide Hälften passen. Je länger das Wort, desto wilder wird es verschrieben
  const [a, b] = w.teile, grenze = b.length >= 9 ? 4 : b.length >= 7 ? 2 : b.length >= 5 ? 1 : 0;
  let beste = -1;
  for (let i = Math.max(1, a.length - 2); i <= Math.min(teil.length - 1, a.length + 2); i++) {
    // Dort, wo die Hälften zusammenstoßen, muss es stimmen. Sonst fände sich „steam“ auch in „streaming-community“
    if (gerippe(teil.slice(0, i)).at(-1).replace("n", "m") != gerippe(a).at(-1).replace("n", "m")) continue;
    const da = abstand(teil.slice(0, i), a, 2);
    if (da > (a.length >= 5 ? 2 : 1) || (teil[i] != b[0] && teil[i] != b[1] && teil[i + 1] != b[0])) continue;
    const db = abstand(teil.slice(i), b, grenze);
    // Die zweite Hälfte ist ein normales Wort („community“, „games“). Stimmt sie genau, muss die erste fast genau stimmen
    if (db > grenze || da + db > 4 || (!db && da > (a.length >= 5 ? 1 : 0))) continue;
    if (beste < 0 || da + db < beste) beste = da + db;
  }
  return beste;
}

/** Welche echte Adresse ist hier nachgemacht? Steam hat zum Beispiel zwei: steampowered.com und steamcommunity.com. */
function vorbild({ adressen }, wie, vorne, basis) {
  if (wie == "steckt") return adressen.find(a => vorne.includes(a)) ?? adressen[0];
  if (wie != "aehnlich") return adressen.find(a => vorne.includes(a.split(".")[0])) ?? adressen[0];
  const weit = a => abstand(a, latein(basis), 12);
  return adressen.reduce((beste, a) => (weit(a) < weit(beste) ? a : beste));
}

/**
 * Prüft den Namen einer Adresse. host ist zum Beispiel „login.steamcommunlty.com“, basis davon „steamcommunlty.com“,
 * endung „com“, alle drei schon entfaltet. Gibt null zurück oder { marke, echt, wie, sicher }. „sicher“ heißt: sofort warnen.
 * Sonst erst, wenn die Seite nach einem Passwort fragt.
 */
export function pruefeName(host, basis, endung) {
  const kernRoh = basis.slice(0, -endung.length - 1);
  if (echte.has(basis) || GEPRUEFT.has(basis) || HARMLOS.has(kernRoh) || DURCHREICHER.has(basis) || DURCHREICHER.has(endung) || HAEUSER.has(basis) || AMTLICH.test(endung)) return null;
  for (const a of echte.keys()) if (host.endsWith("." + a)) return null;
  const gratis = GRATIS.has(basis) || GRATIS.has(endung);
  const land = /^((com?|net|org)\.)?[a-z]{2}$/.test(endung);
  const getarnt = /[^\x20-\x7f]/.test(host); // „dıscord.com“ ohne i-Punkt
  const vorne = latein(host.slice(0, -endung.length - 1)), kern = latein(kernRoh);
  const teile = [...new Set([kern, ...vorne.slice(0, Math.max(0, vorne.length - kern.length - 1)).split(".")])].filter(t => t.length > 1);
  const fund = (marke, wie, sicher) => ({ marke: marke.name, echt: vorbild(marke, wie, vorne, basis), wie, sicher });
  let verdacht = null;

  // „discord.com.pruefung.ru“ oder „discord.com-pruefung.ru“: Vorne steht die echte Adresse, zählen tut aber, was hinten steht
  if (vorne.includes("-") || vorne.includes(".")) for (const marke of liste) if (marke.muster.test(vorne)) return fund(marke, "steckt", true);

  for (const teil of teile) {
    if (/steamcommunity./.test(teil) || wieSteam(teil.replace(/[^a-z\d]/g, ""))) return fund(liste[0], "aehnlich", true);
    const flach = teil.replace(/[^a-z\d]/g, ""), knochen = gerippe(flach), stuecke = teil.split(/[^a-z\d]+/), ganz = teil == kern;
    for (const marke of liste) {
      for (const w of marke.woerter) {
        const { wort, schwach } = w;
        if (!schwach) {
          if (flach == wort && getarnt) return fund(marke, "aehnlich", true);
          if (flach == wort) {
            // Gleicher Name, aber andere Endung. „roblox.com.bz“ liest sich wie „roblox.com“, das ist ein beliebter Trick
            if (!ganz || gratis) {
              verdacht ??= fund(marke, "endung", false);
              continue;
            }
            if (marke.beliebt && /^com\./.test(endung)) return fund(marke, "endung", true);
            // Sonst haben große Marken ihren Namen in den meisten Ländern selbst
            if (marke.name == "Steam") return fund(marke, "endung", true);
            if (!land || marke.beliebt) verdacht ??= fund(marke, "endung", false);
            continue;
          }
          const genau = marke.woerter.some(x => stuecke.includes(x.wort)); // „sparkasse-en“ ist kein verschriebenes „sparkassen“
          if (!genau && knochen == w.gerippe) return fund(marke, "aehnlich", wort.length > 5 && ganz);
          const d = genau ? -1 : verschrieben(flach, w);
          if (d >= 0) return fund(marke, "aehnlich", marke.beliebt && d >= 2 && Boolean(w.teile));
        }
        // „dhl.sendung-verfolgen.top“
        if (!ganz && stuecke.includes(wort) && rest(kern.replace(/[^a-z\d]/g, ""))) verdacht ??= fund(marke, "koeder", false);
        // Die Marke zusammen mit Ködern: „steam-gift“, „discordnitro“, „dhl-zustellung“
        const stellen = flach.includes(wort) ? [wort] : [], mitten = new Set();
        if (marke.beliebt && !schwach && !w.teile && !stellen.length) {
          // auch mitten im Wort: „freediscrodnitro“
          for (let i = 0; i + wort.length - 1 <= flach.length; i++) {
            for (let n = wort.length - 1; n <= wort.length + 1; n++) {
              const s = flach.slice(i, i + n);
              if (s.length == n && s != flach && !HARMLOS.has(s) && (s[0] == wort[0] || s[1] == wort[1]) && (abstand(s, wort, 1) <= 1 || gerippe(s) == w.gerippe)) {
                stellen.push(s);
                mitten.add(s);
              }
            }
          }
        }
        if (!schwach) {
          for (const s of stuecke) {
            if (s.length < 5 || HARMLOS.has(s) || marke.woerter.some(x => x.wort == s)) continue;
            if (gerippe(s) == w.gerippe || verschrieben(s, w) >= 0) stellen.push(s);
          }
        }
        for (const stelle of stellen) {
          const i = flach.indexOf(stelle), r1 = rest(flach.slice(0, i)), r2 = rest(flach.slice(i + stelle.length));
          const getrennt = stuecke.includes(stelle);
          if (r1 !== null && r2 !== null) {
            const koeder = r1 + r2 > 0 || KOEDER.has(endung); // auch „discorl.gift“
            if (mitten.has(stelle) && !koeder) continue;
            if (koeder && (!schwach || getrennt)) {
              if (marke.beliebt && !schwach && (ganz || gratis)) return fund(marke, "koeder", true);
              verdacht ??= fund(marke, "koeder", false);
            } else if (stelle != wort && getrennt) return fund(marke, "aehnlich", Boolean(marke.beliebt));
            else if (!schwach) verdacht ??= fund(marke, "name", false);
          } else if (!schwach && !mitten.has(stelle) && ((getrennt && (gratis || stelle != wort)) || (marke.beliebt && stelle == wort))) verdacht ??= fund(marke, "name", false);
        }
      }
    }
  }
  return verdacht;
}
