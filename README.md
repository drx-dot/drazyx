# Drazyx

Ein Browser, der dich in Ruhe lässt: viel Privatsphäre, schnell, schlicht. Die Technik darunter ist Firefox.

[![Drazyx, der Browser, der dich in Ruhe lässt](webseite/bilder/vorschau.jpg)](https://drazyx.de)

*In English: Drazyx is a private, fast and minimal browser for Windows and Linux. It does not ship Firefox. Every computer downloads the original from Mozilla, checks its signature and builds Drazyx from it. The interface is German only for now.*

## Installieren

Alles zum Herunterladen gibt es auf [drazyx.de](https://drazyx.de) und unter [Releases](https://github.com/drx-dot/drazyx/releases/latest).

**Windows 10 und 11:** `Drazyx-Setup.exe` starten. Windows kennt das Programm noch nicht und zeigt vielleicht „Der Computer wurde durch Windows geschützt“. Dann auf „Weitere Informationen“ und „Trotzdem ausführen“ klicken. Ist in Windows 11 die „Intelligente App-Steuerung“ eingeschaltet, lässt sie Drazyx nicht zu, weil es noch keine Signatur hat.

**Linux:** `Drazyx-Linux.zip` entpacken und im Ordner starten:

```bash
bash install.sh
```

Drazyx landet nur in deinem Benutzerordner, Admin-Rechte braucht es nicht. (Auf Arch und CachyOS kommt Firefox von pacman, dafür fragt der Installer einmal nach dem Passwort, wenn es fehlt.)

**Entfernen:** Unter Windows über „Installierte Apps“, unter Linux mit `drazyx --entfernen`.

## Was Drazyx anders macht

- Werbung, Tracker und Cookie-Banner sind blockiert (uBlock Origin mit passenden Listen).
- Kein Bericht an Mozilla, keine Werbung auf der Startseite, keine KI-Funktionen.
- Suche mit DuckDuckGo, verschlüsseltes DNS über Quad9, strenger Schutz vor Tracking.
- Startseite und Fenster lassen sich frei gestalten: 14 Bilder oder dein eigenes, jede Farbe, dazu das passende Licht.
- Eine eigene Einstellungsseite, auf der sich fast alles umstellen lässt.
- Tabs, die du eine Weile nicht anschaust, schlafen ein und geben ihren Speicher frei.
- Drazyx warnt vor nachgemachten Seiten und vor untergeschobenen Befehlen und fragt nach, wenn du ein Programm herunterlädst.
- Wegwerf-Tabs: ein Klick, und ein Tab hinterlässt nichts, mitten im normalen Fenster.
- Das Licht nimmt die Farbe der Webseite an, und im randlosen Modus gehört ihr das ganze Fenster.

Drei Verbindungen bleiben mit Absicht: Die Liste gefährlicher Seiten kommt von Google, eine zweite mit Betrugsseiten für Discord und Steam einmal am Tag von fishfish.gg, und Mozilla liefert Sicherheitslisten und Add-on-Updates. Drazyx holt die Listen am Stück und vergleicht auf deinem Rechner. Welche Seiten du besuchst, erfährt dabei niemand.

## Startseite

Unten rechts auf „Anpassen“ klicken. Ein Klick auf ein Bild wechselt Hintergrund, Licht und Fensterrahmen auf einmal. Dein eigenes Bild kommt mit „Eigenes“ dazu, du kannst es auch hineinziehen oder mit Strg+V einfügen. Es bleibt auf deinem Rechner. Auf Wunsch gibt es jeden Tag ein anderes Bild.

Im Suchfeld suchst du oder tippst eine Adresse. Was Drazyx ergänzt, steht blass hinter deinem Text: Enter öffnet es, Tab übernimmt es, die Rücktaste nimmt es weg. Die Links darunter sortierst du mit der Maus, bearbeiten geht mit Rechtsklick.

## Einstellungen

Menü oben rechts, „Einstellungen“, oder `about:drazyx` in die Adressleiste tippen. Oben links lässt sich alles durchsuchen. Hast du etwas verstellt, steht daneben ein Pfeil, der es zurücksetzt.

- **Aussehen:** Bild, Farben, Schrift, Leuchten, Tabs oben oder an der Seite, Breite von Tabs und Adressleiste, Größe von allem
- **Privatsphäre:** Werbeblocker, Trackingschutz, DNS-Anbieter, was Webseiten dürfen, Aufräumen beim Schließen. Trotzdem angemeldet bleiben geht auch, für Seiten, die du aufschreibst
- **Sicherheit:** drei Stufen (Normal, Streng, Festung), ein Check, ob alles richtig eingestellt ist, und einer für schwache, doppelte und geklaute Passwörter
- **Leistung:** Schlafende Tabs, Spielmodus, Scrollen, Grafikkarte
- **Bedienung:** Tastenkürzel, Maus, Downloads, Bild im Bild
- **Sichern und teilen:** alle Einstellungen als Datei, dein Design als kurzer Code für Freunde

**Schlafende Tabs:** Nach einer halben Stunde ohne Klick schläft ein Tab ein, bei knappem Arbeitsspeicher früher. Er bleibt in der Leiste und lädt beim Anklicken neu, da wo du warst. Wach bleibt, was Ton abspielt, angeheftet ist, telefoniert, Mitteilungen schicken darf oder etwas Ungespeichertes hat. Im Test mit zehn großen Webseiten brauchte Drazyx danach 0,6 GB, Firefox 2,2 GB.

**Spielmodus:** Im Menü eingeschaltet schlafen alle Tabs im Hintergrund, Drazyx zeichnet nur 30 Bilder pro Sekunde und lässt dem Spiel den Vortritt am Prozessor. Läuft ein Spiel (Linux: Steam, Minecraft, Lutris, Heroic; Windows: Spiele im Vollbild), schaltet er sich von allein ein und ist dann sanfter: Tabs schlafen nach zehn Minuten, Updates warten, und ein Stream nebenbei läuft normal weiter.

**Randlos:** Strg+F11, und die Webseite füllt das ganze Fenster. Oben bleibt nur eine Lichtlinie, da, wo der aktive Tab ist. Gehst du mit der Maus an den oberen Rand, kommen die Leisten. Von allein kommen sie, wenn du in die Adresszeile springst, den Tab wechselst oder auf einer anderen Webseite landest, damit du immer siehst, wo du bist.

**YouTube:** Bis 1080p kommt am liebsten das Format AV1. Ältere Grafikkarten können das nicht, dann rechnet der Prozessor. Drazyx merkt das und lässt YouTube VP9 schicken.

## Wegwerf-Tab

Strg+Umschalt+X, das Menü oben rechts oder Rechtsklick auf einen Link. So ein Tab teilt mit den anderen nichts: Er hat eigene Cookies, kennt deine Anmeldungen nicht und schreibt keinen Verlauf. Was du von dort aus öffnest, gehört dazu. Schließt du den letzten Tab davon, löscht Drazyx alles, was Webseiten darin abgelegt haben. Stürzt Drazyx vorher ab, holt es das beim nächsten Start nach. Praktisch für ein zweites Konto, zum Vergleichen von Preisen oder für eine Seite, der du nicht traust. Du erkennst ihn an der gestrichelten Linie.

## Schutz vor Betrug

**Nachgemachte Seiten:** `steamcommunlty.com` sieht aus wie Steam, gehört aber Betrügern. Drazyx vergleicht jede Adresse mit rund 70 Marken, die ständig nachgemacht werden, von Steam und Discord bis zu Sparkasse und DHL, und mit einer Liste von zehntausenden gemeldeten Seiten. Ist der Fall klar, kommt die Warnung sofort. Bei einem bloßen Verdacht kommt sie erst, wenn du in ein Passwortfeld klickst. Dabei zeigt Drazyx beide Adressen untereinander und hebt hervor, was nicht stimmt. „Ich kenne die Seite“ merkt es sich.

Wie gut das klappt: Von gemeldeten Betrugsseiten, die ähnlich heißen wie Steam, Discord, Roblox oder Twitch, erkennt Drazyx fast neun von zehn allein am Namen, auch wenn sie noch auf keiner Liste stehen (gemessen an zwei Listen, mit denen die Regeln nicht geübt wurden). Unter der Million meistbesuchter Webseiten schlägt es bei rund 35 sofort an, und das sind fast alles Vertipper-Adressen wie `facebok.com`. Trotzdem rutscht mal eine durch: Schau beim Anmelden immer selbst auf die Adresse.

**Dein Passwort am falschen Ort:** Tippst du ein gespeichertes Passwort, das nur zu Steam gehört, auf einer anderen Seite ein, warnt Drazyx noch vor dem Abschicken. Das geht, solange die Passwörter entsperrt sind. Ein Passwort, das du überall benutzt, zählt nicht: Da käme die Warnung auf jeder Seite.

**Untergeschobene Befehle:** „Beweise, dass du ein Mensch bist: Drück Windows+R, dann Strg+V, dann Enter.“ Das ist gerade eine der häufigsten Maschen. Die Seite hat dir vorher heimlich einen Befehl in die Zwischenablage gelegt, der ein Programm lädt. Drazyx erkennt solche Befehle, löscht sie aus der Zwischenablage und sagt dir, was los ist. Anleitungen für Entwickler, bei denen der Befehl sichtbar auf der Seite steht, gehen weiter ganz normal. Geprüft wird nur auf deinem Rechner.

**Downloads:** „Teste mal mein Spiel“ ist die häufigste Masche, mit der auf Discord Konten geklaut werden. Lädst du ein Programm herunter, sagt Drazyx klar, was es ist und woher es kommt, auch wenn es in einem Archiv steckt oder sich als Bild oder PDF verkleidet. „Virenscanner fragen“ öffnet VirusTotal mit der Prüfsumme der Datei. Die Datei selbst bleibt bei dir. Bei bekannten Herstellern fragt Drazyx nicht. Lädt eine Seite ohne Ende Dateien herunter, ist nach 30 in einer Minute Schluss, bis du entschieden hast.

Alles davon lässt sich unter „Sicherheit“ abschalten.

## Passwörter

Drazyx speichert Passwörter nur auf deinem Rechner. Leg am besten gleich ein Hauptpasswort fest (neuer Tab, „Anpassen“): Dann sind sie verschlüsselt, und nach 15 Minuten Pause sperrt Drazyx sie wieder, im Standby sofort. Wie lange, kannst du einstellen. Vergiss es nicht, zurückholen kann es niemand.

Wer deinen Rechner klaut, kann das Hauptpasswort durchprobieren. Damit das lange dauert, rechnet Drazyx für jeden Versuch 600 000 Runden, Firefox nur 10 000. Ein Hauptpasswort von früher verstärkt Drazyx von allein, sobald du es das nächste Mal eintippst.

Nach dem Anmelden fragt Drazyx, ob es das Passwort speichern soll, und wenn du es änderst, ob es das alte ersetzen soll. Hast du auf einer Seite mehrere Konten, steht oben, womit du dich zuletzt angemeldet hast. Ein überholtes Passwort steht ganz unten und wird nie von allein ausgefüllt. Fragt eine Seite erst nach dem Namen und dann nach dem Passwort, nimmt Drazyx das Passwort zu diesem Namen.

„Passwörter übernehmen“ holt sie aus deinem alten Browser. Bei Firefox, Waterfox, LibreWolf, Zen und Floorp reicht ein Klick. Chrome, Edge, Opera, Brave und Vivaldi geben sie nur als Datei heraus. Drazyx zeigt, wie das geht, liest die Datei ein und löscht sie danach. Gibt es zu einem Konto zwei verschiedene Passwörter, kommt das zuletzt benutzte nach oben und das andere darunter.

Entsperren mit dem Handy und Face ID kann Drazyx nicht selbst. Das geht mit der Erweiterung Bitwarden.

## Updates

Drazyx sieht alle vier Stunden nach und holt Firefox-Updates direkt bei Mozilla. Ist eins fertig, steht es unten auf der Startseite. Eingesetzt wird es, sobald du Drazyx schließt. Drazyx prüft vorher die Prüfsumme und Mozillas Unterschrift, genau wie das normale Firefox. Unter Arch und CachyOS kommen die Updates mit pacman, das prüft selbst. Neue Versionen von Drazyx selbst kommen aus dem Briefkasten von Drazyx, unterschrieben (siehe unten).

## Ideen und Fehler

Auf der Startseite unten links auf „Feedback“: Idee oder Fehler aufschreiben, wenn du magst mit Name und Screenshot, und abschicken. Das landet in einem Kanal auf Discord. Mit geht nur, was im Fenster steht, und aus Bildern fliegen versteckte Angaben wie der Aufnahmeort vorher raus. Der Kanal ist in jedem Paket schon eingetragen.

## Drazyx weitergeben

Du kannst die Pakete verschicken, wie sie sind. In `adressen.json` steht schon, wohin das Feedback geht, woher neue Versionen kommen und mit welchem Schlüssel sie unterschrieben sein müssen.

Willst du einen eigenen Kanal nehmen, verbindet ihn `drazyx --feedback` (unter Linux). Danach liegen im Download-Ordner unter „Drazyx für Freunde“ Pakete, in denen deiner eingetragen ist. Es gibt zwei Wege:

1. **Über einen Briefkasten.** Das ist ein kleines Programm, das bei Cloudflare läuft (kostenlos, braucht ein Konto). Nur er kennt die Webhook-Adresse vom Kanal, in Drazyx steht bloß die Adresse vom Briefkasten. Er lässt nur echtes Feedback durch, höchstens fünf in zehn Minuten pro Person und 300 am Tag, und zeigt Bilder von Fremden erst nach einem Klick. So kannst du Drazyx auch veröffentlichen.
2. **Direkt.** Geht ohne Konto, aber die Webhook-Adresse steckt dann in jedem Drazyx, und wer sie herausholt, kann in den Kanal schreiben. Nur für Freunde.

Mit dem Briefkasten bekommen auch alle neue Versionen: Installier die neue Version selbst, leg `Drazyx-Linux.zip` und `Drazyx-Windows.zip` in den Download-Ordner und starte `drazyx --verteilen`. Jedes Drazyx holt sie sich dann innerhalb von einem Tag. Die Updates sind unterschrieben. Der Schlüssel dafür liegt nur bei dir, in `~/.config/drazyx/updates.schluessel` (stammt deine Installation noch von DRX, dann in `~/.config/drx`), und geht nur mit deinem Passwort auf. Heb beides gut auf und gib es niemandem: Ohne den Schlüssel kannst du keine Updates mehr verteilen, und wer ihn hat, könnte falsche unterschreiben. `drazyx --schluessel` ändert das Passwort und legt eine Kopie auf einen Stick.

`drazyx --feedback weg` trennt die Verbindung wieder.

## Die Webseite

`drazyx --webseite` lädt drazyx.de hoch, mit dem Windows-Setup und dem Linux-Paket zum Herunterladen. Beide Zip-Dateien müssen dafür im Download-Ordner liegen. Beim ersten Mal fragt Drazyx nach Name und Anschrift für das Impressum, die stehen dann nur auf deinem Rechner und auf der Seite. Zeigt die Domain noch nicht zu Cloudflare, bekommt die Seite erst eine Adresse von dort, und Drazyx sagt dir, was fehlt.

Danach bringt `drazyx --verteilen` jede neue Version auch auf die Webseite. Die Texte und das Aussehen liegen in `webseite/`. Sie besteht nur aus Dateien, setzt keine Cookies und lädt nichts von fremden Servern.

## Für alle, die mitbauen wollen

Was sich mit jeder Version geändert hat, steht in [CHANGELOG.md](CHANGELOG.md).

`python3 veroeffentlichen.py` baut alle Pakete in den Ordner `fertig`. Es braucht dafür nur Python und das Programm `makensis` (Paket `nsis`). Aus demselben Stand kommt überall genau dasselbe Setup heraus, Bit für Bit. Auch in den Zip-Dateien steckt immer dasselbe, nur gepackt sind sie je nach Rechner etwas anders. So lässt sich nachprüfen, dass die Downloads nichts anderes enthalten als diesen Quellcode.

Nach jeder Änderung macht GitHub das von allein (`.github/workflows/bauen.yml`): Es baut die Pakete, installiert sie auf einem echten Windows und einem echten Linux, startet Drazyx, sieht nach, ob alles geht, und entfernt es wieder. Fertige Versionen landen danach unter [Releases](https://github.com/drx-dot/drazyx/releases). Dass eine Datei wirklich von dort kommt, zeigt `gh attestation verify Drazyx-Setup.exe --repo drx-dot/drazyx`.

| Datei | Aufgabe |
| --- | --- |
| `bauen.py` | macht aus einem unveränderten Firefox den Browser Drazyx |
| `teile/` | alles, was Drazyx dazutut: Aussehen, Startseite, Bilder, Einstellungen, Symbole |
| `mozilla.py` | lädt Firefox bei Mozilla und prüft Prüfsumme und Unterschrift |
| `aktualisieren.py` | Updates im Hintergrund |
| `feedback.py` | verbindet den Feedback-Knopf mit Discord, verteilt neue Versionen und lädt die Webseite hoch |
| `webseite.py`, `webseite/` | die Webseite drazyx.de |
| `unterschrift.py` | unterschreibt und prüft neue Versionen von Drazyx |
| `schluessel.py` | der Schlüssel dafür, mit Passwort geschützt |
| `briefkasten/` | das Programm, das bei Cloudflare Feedback annimmt |
| `namen.py` | wie Ordner und Kennungen heißen, bei neuen Installationen und bei denen aus der Zeit als DRX |
| `programm_win.py` | eigener Name und eigenes Symbol für das Windows-Programm |
| `windows/` | der Installer für Windows |
| `veroeffentlichen.py` | baut alle Dateien zum Verteilen |
| `pruefen.py` | installiert die fertigen Pakete, probiert Drazyx aus und entfernt es wieder |
| `zeichnen/` | rechnet die Bilder der Startseite aus, komplett in Python (`LIESMICH.txt`) |
| `adressen.json` | Adressen für Updates und Feedback und der Schlüssel dazu, alles darf leer sein |

Drazyx verteilt kein Firefox. Jeder Rechner lädt das Original bei Mozilla und baut sich Drazyx selbst daraus. So bleibt es aktuell, und niemand muss ein verändertes Firefox von einem fremden Server laden.

## Code signing policy

Das Windows-Setup ist noch nicht unterschrieben, deshalb warnt Windows beim Start. Drazyx will sich dafür bei der SignPath Foundation bewerben, die Programme mit offenem Quellcode kostenlos unterschreibt. Sobald das klappt, gilt: Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- Committers, reviewers and approvers: [drx-dot](https://github.com/drx-dot)
- Unterschrieben wird nur, was GitHub aus diesem Quellcode gebaut hat, und jede Version einzeln von Hand freigegeben.
- Privacy policy: Welche Verbindungen Drazyx aufbaut und warum, steht auf [drazyx.de/datenschutz](https://drazyx.de/datenschutz). Berichte darüber, was du tust, verschickt es nicht.

## Lizenz

Drazyx steht unter der [Mozilla Public License 2.0](LICENSE). Die Schrift ist [Saira](https://github.com/Omnibus-Type/Saira) unter der SIL Open Font License (`teile/schrift/OFL.txt`). Die Bilder sind für Drazyx gezeichnet und stehen unter derselben Lizenz wie der Rest. Im Windows-Setup steckt außerdem Python (`python/LICENSE.txt`).

Firefox ist eine Marke der Mozilla Foundation. Drazyx ist kein Produkt von Mozilla und wird von Mozilla nicht unterstützt.
