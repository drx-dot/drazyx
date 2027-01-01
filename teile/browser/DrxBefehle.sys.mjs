// Woran Drazyx einen untergeschobenen Befehl erkennt. Die Masche: Eine Seite tut so, als müsstest du beweisen, dass du ein Mensch
// bist. „Drück Windows+R, dann Strg+V, dann Enter.“ In der Zwischenablage liegt längst ein Befehl, der ein Programm lädt.

/** Befehle, die etwas aus dem Netz holen und gleich ausführen oder verstecken, was sie tun. */
const BEFEHLE = [
  /\b(powershell|pwsh)(\.exe)?\b.{0,400}(\s-e(nc?|ncodedcommand)?\s|\s-w(in|indowstyle)?\s+(h|1)|iex|invoke-|downloadstring|downloadfile|\b(irm|iwr)\b|start-bitstransfer|frombase64|https?:|\\\\)/i,
  /\b(irm|iwr|curl|wget|invoke-(restmethod|webrequest))\b.{0,400}\|\s*["'({\s&]*(iex|invoke-expression|powershell|pwsh|cmd)\b/i,
  /\b(iex|invoke-expression)\b.{0,60}(irm|iwr|invoke-(restmethod|webrequest)|new-object|downloadstring|frombase64)/i,
  /\bmshta(\.exe)?\b.{0,60}(https?:|vbscript:|javascript:|\\\\)/i,
  /\b(msiexec|regsvr32|rundll32|certutil|bitsadmin|wscript|cscript|wmic|installutil|hh|scp|ftp|sftp|pushd)(\.exe)?\b.{0,250}(https?:|\\\\[\w.-]{3,})/i,
  /\b(conhost|forfiles|ssh)(\.exe)?\b.{0,120}(--headless|proxycommand|powershell|mshta|cmd(\.exe)?\s*\/)/i,
  /\bcmd(\.exe)?\s+(\/[a-z:]+\s+)+.{0,300}(\b(curl|certutil|mshta|powershell|bitsadmin|finger|ftp|nslookup)\b|https?:|start\s+\/min|\\\\[\w.-]{3,})/i,
  /\bnet\s+use\b.{0,120}(https?:|\\\\[\w.-]+@)/i,
  /\bfinger(\.exe)?\b.{0,120}@.{0,120}\|\s*cmd/i,
  /\b(syncappvpublishingserver|nslookup)\b.{0,300}(;|\|)\s*["'({\s&]*(\$|iex|invoke-|new-object|cmd|powershell|pwsh|for\s+\/f)/i,
  /(^|["'\s])(\\\\|search(-ms)?:.{0,200}(\\\\|%5c%5c))[\w.-]+(@(ssl|\d+))*\\.{0,250}(\.(exe|com|scr|pif|cmd|bat|lnk|url|hta|js|vbs|wsf|ps1|msi|cpl|dll)\b|crumb|displayname)/i,
  /\bsearch(-ms)?:\S{0,200}(crumb|location)\S{0,60}(\\\\|%5c%5c)/i,
  /\bcurl(\.exe)?\b.{0,300}\s(-o|--output)\s*["']?(%|\$env:).{0,250}[&;]\s*(start|call|%|\$env:)/i,
  /\b(curl|wget|fetch)\b[^|]{0,400}\|\s*(sudo\s+(-\S+\s+)*)?(env\s+\S+\s+)?(ba|z|da|k|fi)?sh\b/i,
  /(\b((ba|z)?sh|eval|exec|source|python3?|perl|ruby|node|php)|(^|[\s;&|])\.)\s+(-\w+\s+)*["'`]?(\$\(|<\(|`)\s*(curl|wget)\b/i,
  /\b(curl|wget)\b.{0,400}(&&|\|\||[;&])\s*(sudo\s+)?(chmod\s+(\S+\s+)?([ugoa]*\+\w*x|0?[1-7][0-7]{2})|(ba|z)?sh\s+(-\w+\s+)*[\w./~$"'{]|python3?\s+[\w./~$"'{]|\.?\/[\w./-]+)/i,
  /\bbase64\b\s+(-d|-D|--decode)\b.{0,80}\|\s*(sudo\s+)?((ba|z)?sh|python3?|perl)\b/i,
  /\bosascript\b\s+-e\b.{0,400}(do shell script|https?:|curl)/i,
  /\bpython3?\b\s+-c\s+["'].{0,400}(urlopen|requests\.get|b64decode|exec\(|os\.system|subprocess)/i,
];

/** Sieht nur nach einer Kommandozeile aus. Verschleierte Befehle erkennt man nicht am Text, nur daran, was die Seite dazu sagt. */
const KOMMANDO =
  /\b(cmd|powershell|pwsh|mshta|[wc]script|rundll32|regsvr32|msiexec|conhost|forfiles|explorer|schtasks|wmic|curl|wget|bash|zsh|osascript|python3?)\b|%(comspec|temp|tmp|appdata|localappdata|public|windir|systemroot)%|\$env:|\w\^\w|^\\\\[\w.@-]+\\|[a-z\d+/=]{80,}/i;

/** Eins davon steht in jedem Befehl, den die beiden Listen oben erkennen. Danach zu suchen geht schnell, auch in sehr langen Texten. */
const SIGNAL =
  /\b(cmd|powershell|pwsh|mshta|[wc]script|rundll32|regsvr32|msiexec|conhost|forfiles|explorer|schtasks|wmic|certutil|bitsadmin|installutil|syncappvpublishingserver|nslookup|net\s+use|finger|pushd|scp|s?ftp|ssh|hh|irm|iwr|iex|invoke-\w+|search-ms|curl|wget|fetch|base64|bash|zsh|osascript|python3?)\b|\bsearch:|%(comspec|temp|tmp|appdata|localappdata|public|windir|systemroot)%|\$env:|\w\^\w|\\\\[\w.@-]+\\|[a-z\d+/=]{80,}/gi;

/** Was so eine Seite dazuschreibt, und was echte Anleitungen fast nie zusammen haben. */
const AUSFUEHREN = /\bwin(dows)?\b.{0,40}\+\s*\W{0,3}[rx]\b|\b(run|ausführen)[\s-]*(dialog|box|fenster|window)|\b(terminal|powershell|spotlight)\b/i;
const EINFUEGEN = /\b(strg|ctrl|control|cmd|command)\b\W{0,6}\+?\W{0,6}v\b|⌘\W{0,6}v\b/i;
const KOEDER = /captcha|robot|mensch|human|verif|cloudflare|bestätig|überprüf/i;

const LAENGE = 8000, ENDE = 100_000;
const glatt = text => text.replace(/\s+/g, " ").trim();
/** Von riesigen Texten nur Anfang und Ende. */
const enden = text => (text.length > 2 * ENDE ? `${text.slice(0, ENDE)}\n${text.slice(-ENDE)}` : text);
/** Eine neue Zeile ist ein neuer Befehl, außer das Zeichen davor sagt, dass er dort weitergeht. */
const eineZeile = text => glatt(text.replace(/([|&\\^`({])?[^\S\n]*\n\s*/g, (_, davor) => (!davor ? " ; " : /[\\^`]/.test(davor) ? " " : davor + " ")));

/** Die Stellen mit Signalwörtern und was dahinter steht. */
function stellen(text) {
  const liste = [];
  let von = -1, bis = -1;
  for (const { index } of text.matchAll(SIGNAL)) {
    if (index > bis) {
      if (von >= 0) liste.push(text.slice(von, bis));
      von = Math.max(0, index - 20);
    }
    bis = index + 700;
  }
  return von >= 0 ? [...liste, text.slice(von, bis)] : liste;
}

/**
 * Von langen Texten nur diese Stellen. Sonst schiebt eine Seite einfach ein paar tausend Leerzeichen oder Kommentare vor ihren
 * Befehl. Alles zu prüfen würde zu lange dauern: Die Seite könnte Drazyx damit ausbremsen.
 */
function kern(text) {
  const ganz = eineZeile(enden(text));
  if (ganz.length <= LAENGE) return ganz;
  const kurz = stellen(ganz).join(" ");
  return kurz.length > 2 * LAENGE ? `${kurz.slice(0, LAENGE)} ${kurz.slice(-LAENGE)}` : kurz;
}

/** Könnte das ein Befehl sein? Schnell, für jeden kopierten Text. */
export const vielleicht = text => text.length > 12 && enden(text).search(SIGNAL) >= 0;

/** Holt dieser Text ein Programm und startet es? */
export function istBefehl(text) {
  if (!vielleicht(text)) return false;
  const kurz = kern(text);
  return BEFEHLE.some(b => b.test(kurz));
}

/**
 * „Ganze Seite kopieren“, zum Beispiel für eine KI: Dann stehen auch die meisten langen Sätze auf der Seite, nur ohne die Sternchen
 * und Adressen dazwischen. Befehle für andere Systeme sind dort oft gerade eingeklappt.
 */
function istSeite(zeilen, seite) {
  const buchstaben = text => text.replace(/\]\([^)\s]*\)/g, "").replace(/[^\p{L}\p{N}]+/gu, "");
  const saetze = [...new Set(zeilen.map(buchstaben).filter(z => z.length > 40))].slice(0, 200), alles = buchstaben(seite);
  return saetze.length >= 8 && saetze.filter(z => alles.includes(z)).length > 0.4 * saetze.length;
}

/**
 * Anleitungen für Entwickler haben auch solche Befehle, mit einem Knopf zum Kopieren daneben. Dort steht aber genau das auf
 * der Seite, was man kopiert. Wer reinlegen will, zeigt den Befehl nicht, oder schreibt „Ich bin kein Roboter“ dazu.
 *
 * „seite“ hat zwei Funktionen: text() ist alles, was auf ihr steht, und zeigt(zeile) sagt, ob man diese Zeile dort lesen kann.
 */
export function istFalle(text, seite) {
  const befehl = istBefehl(text);
  if (!befehl && !(text.length > 12 && KOMMANDO.test(kern(text)))) return false;
  const da = glatt(seite.text().slice(0, 2 * ENDE));
  // Der Köder steht oft im Befehl selbst: „… # Ich bin kein Roboter, Prüfnummer 4711“
  const koeder = (KOEDER.test(da) || KOEDER.test(kern(text))) && AUSFUEHREN.test(da) && EINFUEGEN.test(da);
  if (koeder ? befehl : !befehl) return befehl;
  // Zeile für Zeile, und ohne das Zeichen vor einem Befehl ($, >, PS C:\>). Das kopieren manche Knöpfe mit und manche nicht
  const zeilen = enden(text).split("\n").map(z => glatt(z).replace(/^([$#>%]|PS [^>]{0,60}>)\s*/, "")).filter(Boolean);
  const viel = zeilen.length > 40 || text.length > 5000; // dann zählt nur, wo Befehle stehen
  if (viel && !koeder && istSeite(zeilen, da)) return false;
  return !(viel ? zeilen.flatMap(z => (z.length > 1000 ? stellen(z) : z.search(SIGNAL) < 0 ? [] : z)) : zeilen).slice(0, 300).every(seite.zeigt);
}
