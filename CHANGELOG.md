# Was neu ist

## 2.6.5

Bei einer zweiten Prüfung sind noch Lücken aufgefallen. Sie sind zu, installier diese Version am besten gleich.

- Webseiten konnten merken, dass du Drazyx benutzt und nicht Firefox. Bei einem kleinen Browser ist das fast so gut wie ein Name. Jetzt sieht Drazyx für sie aus wie ein Firefox mit strengem Schutz
- Der Schutz vor untergeschobenen Befehlen ließ sich austricksen, zum Beispiel mit tausenden Leerzeichen vor dem Befehl oder mit unsichtbarem Text auf der Seite. Das geht nicht mehr, und er kennt jetzt auch neuere Maschen. „Ganze Seite kopieren“ auf Seiten mit Anleitungen hält er dafür nicht mehr für eine Falle
- Bei Downloads fallen jetzt auch Archive auf, die nur harmlos tun, und mehr Dateiarten, die beim Öffnen etwas ausführen
- Würde eine Einstellungsdatei Schutz ausschalten oder deine Startseite umbiegen, zeigt Drazyx dir das und fragt vorher

## 2.6.4

- Der Quellcode liegt jetzt auf GitHub, und GitHub baut die Pakete daraus selbst. Jede Version wird dort auf Windows und Linux installiert, gestartet und ausprobiert, bevor sie jemand bekommt
- `drazyx --webseite` sagt jetzt auf Deutsch, was zu tun ist, wenn bei Cloudflare noch ein alter Eintrag für die Domain im Weg steht

## 2.6.3

- Die Webseite läuft flüssiger

## 2.6.2

- `drazyx --webseite` lädt die Webseite hoch, und `drazyx --verteilen` hält sie danach aktuell
- Wechselt eine Webseite ihr gezeichnetes Symbol, zieht das Licht jetzt immer mit

## 2.6.1

- Feedback und Updates funktionieren jetzt mit jedem Paket. Bis 2.6 fehlten die Adressen dafür, wenn jemand das Setup nicht aus dem Ordner „Drazyx für Freunde“ bekommen hat, und statt „Abschicken“ stand dort „Kopieren“

## 2.6

Diese Version macht Drazyx sicherer. Installier sie am besten gleich.

- Eine böse Webseite konnte Drazyx ausbremsen, indem sie ohne Pause etwas kopierte oder in ein Passwortfeld sprang. Jetzt läuft alles andere normal weiter
- Eine Webseite konnte Passwörter durchprobieren und an der Warnung merken, welches du woanders benutzt. Jetzt zählt nur noch, was du selbst tippst oder einfügst
- Hört eine Seite nicht auf, Dateien herunterzuladen, stoppt Drazyx sie nach 30 in einer Minute und fragt dich. Kommen mehrere Programme auf einmal, gibt es ein Fenster statt vieler
- Falsche Captchas hatten Wege, ihren Befehl an Drazyx vorbei in die Zwischenablage zu legen. Die sind zu
- Updates: Eine kaputte oder gefälschte Antwort kann den Rechner nicht mehr volllaufen lassen und auch keine Firefox-Updates mehr aufhalten
- Der Briefkasten für das Feedback lässt sich schwerer mit Müll füllen, und das Werkzeug von Cloudflare kommt nur noch in einer geprüften Fassung auf den Rechner

## 2.5

- Der Browser heißt jetzt Drazyx. Bis Version 2.4 hieß er DRX. Wer ihn schon hat, bekommt den neuen Namen mit dem Update. Lesezeichen, Passwörter und Einstellungen bleiben, wie sie sind
- „Über Drazyx“ im Hilfe-Menü zeigt die eigene Version und die eigenen Updates statt des Fensters von Firefox

## 2.4

- Wegwerf-Tab: teilt mit den anderen Tabs nichts und vergisst beim Schließen alles
- Falsche Captchas: Drazyx löscht untergeschobene Befehle aus der Zwischenablage und warnt
- Das Licht nimmt die Farbe der Webseite an und läuft mit, während sie lädt
- Randlos: Strg+F11, und die Webseite füllt das ganze Fenster
- Links auf andere Webseiten gehen schneller auf: Drazyx baut die Verbindung schon auf, während du die Maustaste noch drückst. Im Test war die Seite ein Sechstel früher zu sehen und ein Drittel früher fertig. Seiten mit vielen Bildern laden bis zu 14 % schneller
- Fingerabdruck stark verwischen geht jetzt auch nur für private Fenster
- NVIDIA-Karten unter Linux können Videos selbst abspielen (zum Ausprobieren, unter „Leistung“)

## 2.3

- Warnt vor nachgemachten Seiten, bevor du dein Passwort eintippst, und wenn ein Passwort auf der falschen Seite landet
- Fragt bei heruntergeladenen Programmen nach und zeigt mit einem Klick, was Virenscanner darüber wissen
- Das Hauptpasswort zu knacken dauert 60-mal so lange, und im Standby sperrt Drazyx die Passwörter sofort
- Firefox-Updates kommen nur noch mit Mozillas Unterschrift durch
- Der Schlüssel, mit dem du neue Drazyx-Versionen unterschreibst, bekommt ein Passwort

## 2.2

- Drazyx fragt wieder, ob es ein Passwort speichern oder ein geändertes ersetzen soll. In 2.0 und 2.1 ging das wegen einer falschen Voreinstellung nicht
- Das zuletzt benutzte Konto steht oben und wird ausgefüllt, überholte Passwörter nicht mehr
- Die Liste mit den Konten war auf hellen Seiten schwarz auf schwarz
- Umzug aus Chrome: Drazyx erkennt, welches von zwei Passwörtern das neuere ist, und ordnet Passwörter aus Handy-Apps der Webseite zu
- Der Passwort-Check findet Konten mit zwei verschiedenen Passwörtern. Und er erkennt jetzt wirklich Seiten, bei denen Daten geklaut wurden, das hat vorher nie funktioniert
- Weniger Arbeitsspeicher und weniger Prozesse. Drazyx räumt auf, wenn niemand hinsieht, und Tabs schlafen früher ein, wenn der Speicher knapp wird
- YouTube schickt kein AV1 mehr, wenn die Grafikkarte es nicht kann
- Der Spielmodus schaltet sich von allein ein und stört dabei weniger
- Ohne deutsches Wörterbuch unterstreicht Drazyx nicht mehr jedes deutsche Wort

## 2.1

- 14 Bilder für die Startseite, jedes mit passendem Licht und Fensterrahmen, auf Wunsch jeden Tag ein anderes
- Eigene Bilder suchen sich ihr Licht selbst aus, und Drazyx dunkelt sie so weit ab, dass man alles lesen kann
- Fehler behoben: Ein langer Titel in den Vorschlägen schob die Startseite nach rechts, und beim Ergänzen sprang der Text
- In kleinen Fenstern rutscht unten nichts mehr aus dem Bild
- Schnellzugriff mit der Maus sortieren, Vorschläge mit dem × aus dem Verlauf löschen
- Zwei neue Lichter: Glut und Neon. Der Design-Code nimmt das Bild mit
- `drazyx --feedback` wartet, bis die Mail von Cloudflare bestätigt ist, statt von vorn anzufangen, und `drazyx --verteilen` merkt, wenn es das falsche Konto ist

## 2.0

- Eigene Einstellungsseite mit Suche: Aussehen, Startseite, Privatsphäre, Sicherheit, Leistung, Bedienung
- Schlafende Tabs und Spielmodus
- Sicherheitsstufen, Sicherheits-Check und Passwort-Check
- Beim Schließen aufräumen und auf ausgewählten Seiten trotzdem angemeldet bleiben
- Uhr auf der Startseite, andere Schriften, Tabs an der Seite, Design-Code zum Weitergeben
- Feedback läuft über einen Briefkasten, der die Discord-Adresse geheim hält, und neue Versionen kommen auf demselben Weg zu allen
- Der strenge Trackingschutz hatte aus Versehen die Ausnahmen für kaputte Seiten ausgeschaltet. Jetzt gehen mehr Seiten auf Anhieb
- Klappt der Werbeblocker beim ersten Start nicht, holt Drazyx ihn von allein nach

## 1.4

- Feedback geht mit einem Klick direkt in einen Kanal auf Discord, auch mit Screenshot

## 1.3

- Hintergrund in jeder Farbe oder mit eigenem Bild, das ganze Fenster färbt sich mit
- Die echten Symbole von YouTube, Twitch und Co. im Schnellzugriff, sobald du einmal dort warst
- Adressleiste oben immer sichtbar
- Das Licht gleitet: unter den Tabs, in der Adressleiste, auf der Startseite und im Windows-Setup
- Hauptpasswort mit automatischer Sperre, Passwörter aus anderen Browsern übernehmen
