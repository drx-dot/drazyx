#!/bin/bash
# Drazyx unter Linux installieren
#   bash install.sh
set -uo pipefail
cd "$(dirname "$(readlink -f "$0")")" || exit 1

# Wer den Browser schon hatte, als er noch DRX hieß, behält seine Ordner und Kennungen (siehe namen.py).
# So bleiben Lesezeichen, Passwörter und angeheftete Symbole, wie sie sind.
KONFIG="${XDG_CONFIG_HOME:-$HOME/.config}"
KURZ=drazyx
if [ ! -d "$HOME/.local/lib/drazyx" ] && { [ -d "$HOME/.local/lib/drx-browser" ] || [ -e "$KONFIG/drx/firefox/profiles.ini" ]; }; then
  KURZ=drx-browser
fi
ORT="$HOME/.local/lib/$KURZ"
BIN="$HOME/.local/bin"
MENUE="$HOME/.local/share/applications"
SYMBOLE="$HOME/.local/share/icons/hicolor"

sage() { printf '\n\033[1;36m==>\033[0m %s\n' "$*"; }
warne() { printf '\033[1;33m  !\033[0m %s\n' "$*"; }
raus() { printf '\033[1;31m  ✗\033[0m %s\n' "$*"; exit 1; }
frage() { # Text; Enter heißt ja
  local a
  { : </dev/tty; } 2>/dev/null || return 1
  printf '%s [J/n] ' "$1"
  read -r a </dev/tty || return 1
  [[ $a != [nN]* ]]
}

[ "$(id -u)" -ne 0 ] || raus "Bitte ohne sudo starten: bash install.sh"
if pgrep -u "$UID" -f "^$ORT/programm/$KURZ" >/dev/null; then
  grep -q '"drx": "[12]\.[0-4]"' "$ORT/programm/drx.json" 2>/dev/null && raus "DRX läuft gerade. Bitte schließen und noch mal starten."
  raus "Drazyx läuft gerade. Bitte schließen und noch mal starten."
fi

sage "Voraussetzungen prüfen"
if command -v pacman >/dev/null; then
  quelle=system
  fehlt=$(pacman -T firefox firefox-i18n-de python libnotify xdg-utils desktop-file-utils)
  if [ -n "$fehlt" ]; then
    echo "Es fehlt: ${fehlt//$'\n'/ }"
    echo "(Firefox liefert die Technik unter der Haube, genau wie bei Waterfox.)"
    # shellcheck disable=SC2086
    sudo pacman -S --needed $fehlt || raus "Das hat nicht geklappt. Mach erst ein Update mit  sudo pacman -Syu  und versuch es dann noch mal."
  fi
else
  quelle=mozilla
  case "$(uname -m)" in x86_64 | aarch64) ;; *) raus "Drazyx gibt es nur für Rechner mit 64 Bit." ;; esac
  python3 -c 'import lzma, ssl, sqlite3, sys; sys.exit(sys.version_info < (3, 10))' 2>/dev/null ||
    raus "Es fehlt Python 3.10 oder neuer. Installier es mit der Paketverwaltung (Paket python3) und versuch es noch mal."
fi
echo "Alles da."

sage "Drazyx bauen und testen"
pkill -u "$UID" -f "^[^ ]*python3? $ORT/technik/aktualisieren.py" 2>/dev/null
mkdir -p "$ORT" "$BIN" "$MENUE"
rm -rf "$ORT/technik.neu"
if ! { mkdir "$ORT/technik.neu" && cp -a teile briefkasten webseite ./*.py adressen.json VERSION LICENSE "$ORT/technik.neu/" && install -m 755 drazyx drx "$ORT/technik.neu/" &&
  rm -rf "$ORT/technik" && mv "$ORT/technik.neu" "$ORT/technik" && echo "$quelle" >"$ORT/quelle" && ln -sfn "$ORT/technik/drazyx" "$BIN/drazyx"; }; then
  raus "Kopieren ging nicht."
fi
[ $KURZ = drazyx ] || ln -sfn "$ORT/technik/drx" "$BIN/drx" # der alte Befehl geht weiter
python3 "$ORT/technik/aktualisieren.py" --einrichten || raus "Das hat nicht geklappt. Was los war, steht auch in $ORT/protokoll.txt"
rm -rf "$ORT"/{teile,neu,alt,bauen.py,uebernehmen.py,VERSION,pruefung.log} # Reste von 1.0

standard=$(xdg-settings get default-web-browser 2>/dev/null)

sage "Ins Startmenü eintragen"
for bild in teile/marke/icon*.png; do
  g=${bild##*/icon}; g=${g%.png}
  install -Dm 644 "$bild" "$SYMBOLE/${g}x${g}/apps/$KURZ.png"
done
install -Dm 644 teile/marke/symbol.svg "$SYMBOLE/scalable/apps/$KURZ.svg"
sed "s|@START@|$BIN/drazyx|g; s|@KURZ@|$KURZ|g" teile/drazyx.desktop >"$MENUE/$KURZ.desktop"
update-desktop-database "$MENUE" 2>/dev/null
touch "$SYMBOLE"
command -v kbuildsycoca6 >/dev/null && kbuildsycoca6 >/dev/null 2>&1
echo "Fertig."

if [ ! -e "$KONFIG/${KURZ%-browser}/firefox/profiles.ini" ]; then
  { : </dev/tty; } 2>/dev/null && { python3 "$ORT/technik/uebernehmen.py" </dev/tty || warne "Die Übernahme ging nicht. Drazyx startet dann einfach leer."; }
fi

if [ "$standard" != "$KURZ.desktop" ]; then
  echo
  if frage "Drazyx als Standardbrowser nehmen?"; then
    if xdg-settings set default-web-browser "$KURZ.desktop" 2>/dev/null; then echo "Links öffnen sich jetzt in Drazyx."; else warne "Ging nicht automatisch. Stell es in den Systemeinstellungen unter Standard-Programme um."; fi
  elif [ -n "$standard" ] && [ "$(xdg-settings get default-web-browser 2>/dev/null)" = "$KURZ.desktop" ]; then
    # Ohne feste Wahl nimmt das System den zuletzt installierten Browser, also die alte Wahl festhalten
    xdg-settings set default-web-browser "$standard" 2>/dev/null
  fi
fi

sage "Drazyx $(cat VERSION) ist installiert"
echo "Du findest ihn im Startmenü, im Terminal reicht  drazyx"
case ":$PATH:" in *":$BIN:"*) ;; *) warne "Der Befehl  drazyx  geht im Terminal erst, wenn $BIN im PATH ist. Das Startmenü klappt sofort." ;; esac
if frage "Jetzt starten?"; then setsid -f "$BIN/drazyx" >/dev/null 2>&1 </dev/null; fi
exit 0
