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
  /\bcmd(\.exe)?\s+(\/[a-z:]+\s+)+.{0,300}(\b(curl|certutil|mshta|powershell|bitsadmin|finger|ftp)\b|https?:|start\s+\/min|\\\\[\w.-]{3,})/i,
  /\bfinger(\.exe)?\b.{0,120}@.{0,120}\|\s*cmd/i,
  /\bcurl(\.exe)?\b.{0,300}\s(-o|--output)\s*["']?(%|\$env:).{0,250}[&;]\s*(start|call|%|\$env:)/i,
  /\b(curl|wget|fetch)\b[^|]{0,400}\|\s*(sudo\s+(-\S+\s+)*)?(env\s+\S+\s+)?(ba|z|da|k|fi)?sh\b/i,
  /\b(ba|z)?sh\b\s+(-\w+\s+)*["'`]?(\$\(|<\()\s*(curl|wget)\b/i,
  /\bbase64\b\s+(-d|-D|--decode)\b.{0,80}\|\s*(sudo\s+)?((ba|z)?sh|python3?|perl)\b/i,
  /\bosascript\b\s+-e\b.{0,400}(do shell script|https?:|curl)/i,
  /\bpython3?\b\s+-c\s+["'].{0,400}(urlopen|requests\.get|b64decode|exec\()/i,
];

/** Sieht nur nach einer Kommandozeile aus. Verschleierte Befehle erkennt man nicht am Text, nur daran, was die Seite dazu sagt. */
const KOMMANDO =
  /\b(cmd|powershell|pwsh|mshta|[wc]script|rundll32|regsvr32|msiexec|conhost|forfiles|explorer|schtasks|wmic|curl|wget|bash|zsh|osascript|python3?)\b|%(comspec|temp|tmp|appdata|localappdata|public|windir|systemroot)%|\$env:|\w\^\w|^\\\\[\w.-]+\\|[a-z\d+/=]{80,}/i;

/** Was so eine Seite dazuschreibt, und was echte Anleitungen fast nie zusammen haben. */
const AUSFUEHREN = /\bwin(dows)?\b.{0,40}\+\s*\W{0,3}[rx]\b|\b(run|ausführen)[\s-]*(dialog|box|fenster|window)|\b(terminal|powershell|spotlight)\b/i;
const EINFUEGEN = /\b(strg|ctrl|control|cmd|command)\b\W{0,6}\+?\W{0,6}v\b|⌘\W{0,6}v\b/i;
const KOEDER = /captcha|robot|mensch|human|verif|cloudflare|bestätig|überprüf/i;

const LAENGE = 8000;
const glatt = text => text.slice(0, 200_000).replace(/\s+/g, " ").trim();

/** Holt dieser Text ein Programm und startet es? */
export const istBefehl = text => {
  const kurz = glatt(text.slice(0, LAENGE));
  return kurz.length > 12 && BEFEHLE.some(b => b.test(kurz));
};

/** Lohnt es sich, den Text von der ganzen Seite dagegenzuhalten? Bei fast allem, was man kopiert, nicht. */
export const siehtSoAus = text => istBefehl(text) || (text.length > 12 && KOMMANDO.test(glatt(text.slice(0, LAENGE))));

/**
 * Anleitungen für Entwickler haben auch solche Befehle, mit einem Knopf zum Kopieren daneben. Dort steht aber genau das auf
 * der Seite, was man kopiert. Wer reinlegen will, zeigt den Befehl nicht, oder schreibt „Ich bin kein Roboter“ dazu.
 */
export function istFalle(text, seite) {
  const was = glatt(text), da = glatt(seite);
  // Zeile für Zeile, und ohne das Zeichen vor einem Befehl ($, >, PS C:\>). Das kopieren manche Knöpfe mit und manche nicht
  const zeilen = text.slice(0, LAENGE).split("\n").map(z => glatt(z).replace(/^([$#>%]|PS [^>]{0,60}>)\s*/, ""));
  const heimlich = !zeilen.every(z => da.includes(z));
  // Der Köder steht oft im Befehl selbst: „… # Ich bin kein Roboter, Prüfnummer 4711“
  const koeder = (KOEDER.test(da) || KOEDER.test(was)) && AUSFUEHREN.test(da) && EINFUEGEN.test(da);
  return istBefehl(text) ? heimlich || koeder : heimlich && koeder && siehtSoAus(text);
}
