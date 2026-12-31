; Drazyx: Installer für Windows. Gebaut wird er mit  python3 windows/bauen.py
;
; Er packt die Drazyx-Teile und ein kleines Python aus. Das lädt dann Firefox bei Mozilla und baut daraus Drazyx.
; Alles liegt im Ordner des Nutzers, Admin-Rechte braucht es nicht.
;   Drazyx-Setup.exe /S            ohne Fenster installieren
;   Deinstallieren.exe /S       ohne Fenster entfernen, Lesezeichen und Passwörter bleiben

Unicode true
!pragma warning disable 8000 ; Seiten macht Drazyx selbst, die Sections unten laufen nur bei /S
SetCompressor /SOLID lzma
SetCompressorDictSize 32
SetDateSave off ; sonst käme bei jedem Bau eine andere Datei heraus (siehe veroeffentlichen.py)

!include LogicLib.nsh
!include nsDialogs.nsh
!include WinMessages.nsh
!include WinVer.nsh
!include x64.nsh

!define NAME "Drazyx"
; Wer den Browser schon hatte, als er noch DRX hieß, behält Ordner und Kennungen (siehe namen.py). Diese drei füllt NAMEN
Var Haus
Var Kurz
Var Eintrag
!define KENNUNG "$Haus.Browser"
!define EXE "programm\$Kurz.exe"
!define CLIENT "Software\Clients\StartMenuInternet\$Eintrag"
!define WEG "Software\Microsoft\Windows\CurrentVersion\Uninstall\$Eintrag"
!define MOZILLA "Software\Mozilla\Firefox"

!define HELL E8EDF3
!define GRAU 98A2AD
!define LICHT DFEEFF
!define FUGE 242B33

Name "${NAME}"
Caption "${NAME}"
UninstallCaption "${NAME} entfernen"
OutFile "${ZIEL}"
InstallDir "$LOCALAPPDATA\Programs\${NAME}"
RequestExecutionLevel user
ManifestDPIAware true
ManifestSupportedOS Win10
BrandingText " "
Icon "..\teile\marke\symbol.ico"
UninstallIcon "..\teile\marke\symbol.ico"
XPStyle on
AutoCloseWindow true
ShowInstDetails nevershow
ShowUninstDetails nevershow

VIProductVersion "${VIERTEILIG}" ; Windows will hier genau vier Zahlen
VIFileVersion "${VIERTEILIG}"
VIAddVersionKey "ProductName" "${NAME}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "${NAME} Setup"
VIAddVersionKey "CompanyName" "Drazyx"
VIAddVersionKey "LegalCopyright" "MPL 2.0. Drazyx ist kein Produkt von Mozilla."

LoadLanguageFile "${NSISDIR}\Contrib\Language files\German.nlf"

Var Dpi
Var Breite
Var Seite
Var Vorhanden
Var AndererBrowser
Var Kasten1
Var Kasten2
Var DesktopSymbol
Var Uebernehmen
Var Prozess
Var Linie
Var Rest
Var Text
Var Zahl
Var Meldung
Var Ist ; in Hundertstel Prozent, damit die Linie weich läuft
Var Soll
Var Gemalt
Var Takt
Var Hinweis
Var Klemmt
Var Umbenannt

Page custom Start StartWeiter
Page custom Lauf LaufWeiter
Page custom Fertig FertigWeiter
UninstPage custom un.Frage un.FrageWeiter
UninstPage custom un.Fertig

!macro Px AUS WERT
  IntOp ${AUS} ${WERT} * $Dpi
  IntOp ${AUS} ${AUS} / 96
!macroend
!define Px "!insertmacro Px"

!macro NAMEN HAUS KURZ EINTRAG
  StrCpy $Haus "${HAUS}"
  StrCpy $Kurz "${KURZ}"
  StrCpy $Eintrag "${EINTRAG}"
!macroend

; ── Aussehen (für Installer und Deinstallierer gleich) ──

!macro AUSSEHEN un
Function ${un}Dunkel ; Stapel: Element
  Pop $R0
  System::Call 'uxtheme::#133(p R0, i 1)'
  System::Call 'uxtheme::SetWindowTheme(p R0, w "DarkMode_Explorer", p 0)'
  SetCtlColors $R0 ${HELL} 000000
FunctionEnd

Function ${un}Fenster
  System::Call 'user32::GetDC(p 0)p.r0'
  System::Call 'gdi32::GetDeviceCaps(p r0, i 90)i.r1'
  System::Call 'user32::ReleaseDC(p 0, p r0)'
  StrCpy $Dpi $1

  ; Dunkler Titelbalken und dunkle Knöpfe, wo Windows das kann
  ${If} ${AtLeastBuild} 17763
    System::Call 'uxtheme::#135(i 2)'
    System::Call 'uxtheme::#133(p $HWNDPARENT, i 1)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 19, *i 1, i 4)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
  ${EndIf}
  SetCtlColors $HWNDPARENT "" 000000

  ; Fenstergröße: Rahmen ausmessen, dann mittig auf den Bildschirm
  System::Call '*(i,i,i,i)p.r2'
  System::Call 'user32::GetWindowRect(p $HWNDPARENT, p r2)'
  System::Call '*$2(i.r3,i.r4,i.r5,i.r6)'
  System::Call 'user32::GetClientRect(p $HWNDPARENT, p r2)'
  System::Call '*$2(i,i,i.r7,i.r8)'
  System::Free $2
  IntOp $5 $5 - $3
  IntOp $5 $5 - $7
  IntOp $6 $6 - $4
  IntOp $6 $6 - $8
  ${Px} $Breite 520
  ${Px} $9 340
  IntOp $5 $5 + $Breite
  IntOp $6 $6 + $9
  System::Call 'user32::GetSystemMetrics(i 0)i.r7'
  System::Call 'user32::GetSystemMetrics(i 1)i.r8'
  IntOp $7 $7 - $5
  IntOp $7 $7 / 2
  IntOp $8 $8 - $6
  IntOp $8 $8 / 2
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r7, i r8, i r5, i r6, i 0x14)'

  ; Alles außer den zwei Knöpfen und dem Platz für die Seiten ausblenden
  System::Call 'user32::GetWindow(p $HWNDPARENT, i 5)p.r0'
  ${DoWhile} $0 P<> 0
    System::Call 'user32::GetDlgCtrlID(p r0)i.r1'
    ${If} $1 <> 1
    ${AndIf} $1 <> 2
      ShowWindow $0 ${SW_HIDE}
    ${EndIf}
    System::Call 'user32::GetWindow(p r0, i 2)p.r0'
  ${Loop}
  GetDlgItem $0 $HWNDPARENT 1018
  ${Px} $1 270
  System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i 0, i $Breite, i r1, i 0x14)'

  ; Knöpfe unten rechts
  CreateFont $4 "Segoe UI" 10 400
  ${Px} $1 284
  ${Px} $2 140
  ${Px} $3 34
  ${Px} $5 32
  IntOp $6 $Breite - $5
  IntOp $6 $6 - $2
  GetDlgItem $0 $HWNDPARENT 1
  System::Call 'user32::SetWindowPos(p r0, p 0, i r6, i r1, i r2, i r3, i 0x14)'
  SendMessage $0 ${WM_SETFONT} $4 1
  Push $0
  Call ${un}Dunkel
  ${Px} $5 10
  IntOp $6 $6 - $5
  ${Px} $2 110
  IntOp $6 $6 - $2
  GetDlgItem $0 $HWNDPARENT 2
  System::Call 'user32::SetWindowPos(p r0, p 0, i r6, i r1, i r2, i r3, i 0x14)'
  SendMessage $0 ${WM_SETFONT} $4 1
  Push $0
  Call ${un}Dunkel
FunctionEnd

Function ${un}Knopf ; Stapel: Nummer (1 rechts, 2 links), Text (leer heißt: weg damit)
  Pop $R1
  Pop $R0
  GetDlgItem $R0 $HWNDPARENT $R0
  ${If} $R1 == ""
    ShowWindow $R0 ${SW_HIDE}
  ${Else}
    SendMessage $R0 ${WM_SETTEXT} 0 "STR:$R1"
    ShowWindow $R0 ${SW_SHOW}
    EnableWindow $R0 1
  ${EndIf}
FunctionEnd

Function ${un}Leer ; neue schwarze Seite mit Logo
  GetDlgItem $0 $HWNDPARENT 3 ; „Zurück“ gibt es hier nicht
  ShowWindow $0 ${SW_HIDE}
  nsDialogs::Create 1018
  Pop $Seite
  SetCtlColors $Seite "" 000000

  ; Das Logo gibt es in mehreren Größen, damit es bei jeder Bildschirm-Vergrößerung scharf bleibt
  IntOp $0 $Dpi * 100
  IntOp $0 $0 / 96
  ${If} $0 >= 300
    StrCpy $0 300
  ${ElseIf} $0 >= 250
    StrCpy $0 250
  ${ElseIf} $0 >= 225
    StrCpy $0 225
  ${ElseIf} $0 >= 200
    StrCpy $0 200
  ${ElseIf} $0 >= 175
    StrCpy $0 175
  ${ElseIf} $0 >= 150
    StrCpy $0 150
  ${ElseIf} $0 >= 125
    StrCpy $0 125
  ${Else}
    StrCpy $0 100
  ${EndIf}
  ${Px} $1 32
  ${Px} $2 36
  ${NSD_CreateBitmap} $1 $2 10 10 ""
  Pop $3
  ${NSD_SetBitmap} $3 "$PLUGINSDIR\logo-$0.bmp" $4
FunctionEnd

Function ${un}Satz ; Stapel: y, Höhe, Schriftgröße, hell (1) oder grau (0), Text. Ergebnis: Element auf dem Stapel
  Pop $R5
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  ${Px} $R1 $R1
  ${Px} $R2 $R2
  ${Px} $R0 32
  IntOp $R6 $Breite - $R0
  IntOp $R6 $R6 - $R0
  ${NSD_CreateLabel} $R0 $R1 $R6 $R2 "$R5"
  Pop $R7
  CreateFont $R6 "Segoe UI" $R3 400
  SendMessage $R7 ${WM_SETFONT} $R6 1
  ${If} $R4 = 1
    SetCtlColors $R7 ${HELL} 000000
  ${Else}
    SetCtlColors $R7 ${GRAU} 000000
  ${EndIf}
  Push $R7
FunctionEnd

Function ${un}Kaestchen ; Stapel: y, Text. Ergebnis: Element auf dem Stapel
  Pop $R5
  Pop $R1
  ${Px} $R1 $R1
  ${Px} $R2 32
  ${Px} $R3 15
  ; Der Text steht noch mal daneben: Auf Schwarz malt Windows ihn im Kästchen selbst unlesbar
  ${Px} $R6 2
  IntOp $R6 $R6 + $R1
  ${NSD_CreateCheckbox} $R2 $R6 $R3 $R3 "$R5"
  Pop $R4
  Push $R4
  Call ${un}Dunkel
  ${NSD_Check} $R4
  ${Px} $R3 56
  IntOp $R6 $Breite - $R3
  IntOp $R6 $R6 - $R2
  ${Px} $R2 22
  ${NSD_CreateLabel} $R3 $R1 $R6 $R2 "$R5"
  Pop $R7
  CreateFont $R3 "Segoe UI" 10 400
  SendMessage $R7 ${WM_SETFONT} $R3 1
  SetCtlColors $R7 ${HELL} 000000
  ${NSD_AddStyle} $R7 ${SS_NOTIFY}
  nsDialogs::SetUserData $R7 $R4
  GetFunctionAddress $R3 ${un}Umschalten
  nsDialogs::OnClick $R7 $R3
  Push $R4
FunctionEnd

Function ${un}Umschalten
  Pop $R8
  nsDialogs::GetUserData $R8
  Pop $R8
  ${NSD_GetState} $R8 $R9
  ${If} $R9 = ${BST_CHECKED}
    ${NSD_Uncheck} $R8
  ${Else}
    ${NSD_Check} $R8
  ${EndIf}
FunctionEnd

; Laufende Updates stoppen und warten, bis Drazyx zu ist. Stapel: Ordner mit python/ und technik/.
; Ergebnis auf dem Stapel: 0, oder 3, wenn jemand abbricht, weil Drazyx offen bleiben soll
Function ${un}Beende
  Pop $R0
  StrCpy $R1 0
  StrCpy $R2 "${NAME}"
  ${If} $Umbenannt = 1 ; so steht es noch auf dem Fenster, das zugehen soll
    StrCpy $R2 "DRX"
  ${EndIf}
  ${If} ${FileExists} "$R0\python\python.exe"
    ${Do}
      nsExec::Exec '"$R0\python\python.exe" "$R0\technik\aktualisieren.py" --beenden "$INSTDIR"'
      Pop $R1
      ${If} $R1 != 3
        StrCpy $R1 0
        ${ExitDo}
      ${EndIf}
      MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "$R2 ist noch offen. Schließ es bitte und klick dann auf „Wiederholen“." /SD IDCANCEL IDRETRY +2
      ${ExitDo}
    ${Loop}
  ${EndIf}
  Push $R1
FunctionEnd

Function ${un}Bilder
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "bilder\logo-*.bmp"
  SetOutPath $TEMP ; nie in einem Ordner stehen bleiben, der noch weg soll
FunctionEnd
!macroend

!insertmacro AUSSEHEN ""
!insertmacro AUSSEHEN "un."

!macro Satz un Y HOEHE GROESSE HELL TEXT
  Push "${Y}"
  Push "${HOEHE}"
  Push "${GROESSE}"
  Push "${HELL}"
  Push "${TEXT}"
  Call ${un}Satz
!macroend
!define Satz "!insertmacro Satz"

!macro Knoepfe un RECHTS LINKS
  Push 1
  Push "${RECHTS}"
  Call ${un}Knopf
  Push 2
  Push "${LINKS}"
  Call ${un}Knopf
!macroend
!define Knoepfe "!insertmacro Knoepfe"

; ── Installieren ──

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "Drazyx braucht Windows 10 oder 11 mit 64 Bit." /SD IDOK
    Abort
  ${EndIf}
  System::Call 'kernel32::CreateMutex(p 0, i 0, t "Drazyx-Setup")p.r1 ?e'
  Pop $0
  ${If} $0 = 183
    MessageBox MB_OK|MB_ICONINFORMATION "Das Setup läuft schon." /SD IDOK
    Abort
  ${EndIf}
  Call Bilder
  !insertmacro NAMEN "Drazyx" "drazyx" "Drazyx"
  ${IfNot} ${FileExists} "$INSTDIR\technik\*.*"
    ${If} ${FileExists} "$LOCALAPPDATA\DRX Browser\technik\*.*"
    ${OrIf} ${FileExists} "$APPDATA\DRX\Firefox\profiles.ini"
      !insertmacro NAMEN "DRX" "drx-browser" "DRX Browser"
      StrCpy $INSTDIR "$LOCALAPPDATA\DRX Browser"
    ${EndIf}
  ${EndIf}
  StrCpy $DesktopSymbol 1
  StrCpy $Umbenannt 0
  StrCpy $Vorhanden 0
  ${If} ${FileExists} "$INSTDIR\${EXE}"
    ReadRegStr $0 HKCU "${WEG}" "UninstallString" ; fehlt, wenn ein früheres Setup nicht ganz fertig wurde
    ${If} $0 != ""
      StrCpy $Vorhanden 1
    ${EndIf}
    ReadRegStr $0 HKCU "${WEG}" "DisplayName"
    ${If} $0 == "DRX Browser"
      StrCpy $Umbenannt 1
    ${EndIf}
  ${EndIf}
  ; Aus Chrome, Edge und Co. holt sich Drazyx die Daten später selbst. Aus Firefox kommt hier alles auf einmal
  StrCpy $AndererBrowser ""
  ${IfNot} ${FileExists} "$APPDATA\$Haus\Firefox\profiles.ini"
    ${If} ${FileExists} "$APPDATA\Mozilla\Firefox\profiles.ini"
      StrCpy $AndererBrowser "Firefox"
    ${ElseIf} ${FileExists} "$APPDATA\Waterfox\profiles.ini"
      StrCpy $AndererBrowser "Waterfox"
    ${ElseIf} ${FileExists} "$APPDATA\librewolf\profiles.ini"
      StrCpy $AndererBrowser "LibreWolf"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function .onGUIInit
  Call Fenster
FunctionEnd

Function Start
  Call Leer
  ${If} $Vorhanden = 1
    StrCpy $0 "Drazyx ist schon installiert."
    ${If} $Umbenannt = 1
      StrCpy $0 "DRX heißt jetzt Drazyx."
    ${EndIf}
    ${Satz} "" 104 24 12 1 "$0"
    Pop $0
    ${Satz} "" 134 60 10 0 "Das Setup bringt es auf den neuesten Stand. Deine Lesezeichen, Passwörter und Tabs bleiben, wie sie sind."
    Pop $0
    ${Knoepfe} "" "Aktualisieren" "Abbrechen"
  ${Else}
    ${Satz} "" 104 60 10 0 "Das Setup lädt Firefox direkt von Mozilla (rund 110 MB) und baut daraus Drazyx. Je nach Internet dauert das ein paar Minuten."
    Pop $0
    Push 164
    Push "Symbol auf den Desktop legen"
    Call Kaestchen
    Pop $Kasten1
    ${If} $AndererBrowser != ""
      Push 192
      Push "Lesezeichen, Verlauf und Passwörter aus $AndererBrowser übernehmen"
      Call Kaestchen
      Pop $Kasten2
    ${EndIf}
    ${Knoepfe} "" "Installieren" "Abbrechen"
  ${EndIf}
  ${Satz} "" 244 20 8 0 "Freie Software (MPL 2.0). Drazyx ist kein Produkt von Mozilla."
  Pop $0
  nsDialogs::Show
FunctionEnd

Function StartWeiter
  StrCpy $Uebernehmen ""
  ${If} $Vorhanden = 0
    ${NSD_GetState} $Kasten1 $DesktopSymbol
    ${If} $AndererBrowser != ""
      ${NSD_GetState} $Kasten2 $0
      ${If} $0 = ${BST_CHECKED}
        StrCpy $Uebernehmen $AndererBrowser
      ${EndIf}
    ${EndIf}
  ${EndIf}
FunctionEnd

; Beim Auspacken steht das Fenster still, da rückt die Linie wenigstens nach jedem Schritt ein Stück weiter
!macro Schritt HUNDERTSTEL
  ${If} $Linie != ""
    StrCpy $Ist ${HUNDERTSTEL}
    Call Strich
    System::Call 'user32::UpdateWindow(p $Linie)'
    System::Call 'user32::UpdateWindow(p $Rest)'
  ${EndIf}
!macroend

Function Auspacken ; Ergebnis auf dem Stapel wie bei Beende
  SetOutPath "$PLUGINSDIR\neu"
  File /r "${PAKET}\*"
  !insertmacro Schritt 100
  Push "$PLUGINSDIR\neu"
  Call Beende
  Pop $0
  ${If} $0 = 3
    Push 3
    Return
  ${EndIf}
  ${If} $Uebernehmen != ""
    ${Do}
      nsExec::Exec '"$PLUGINSDIR\neu\python\python.exe" "$PLUGINSDIR\neu\technik\uebernehmen.py" --offen "$Uebernehmen"'
      Pop $0
      ${If} $0 != 3
        ${ExitDo}
      ${EndIf}
      MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "$Uebernehmen ist noch offen. Schließ es bitte kurz, dann kommen deine Daten vollständig mit.$\n$\nMit „Abbrechen“ installiert sich Drazyx ohne die Daten." /SD IDCANCEL IDRETRY +2
      StrCpy $Uebernehmen ""
    ${LoopUntil} $Uebernehmen == ""
  ${EndIf}
  RMDir /r "$INSTDIR\python"
  RMDir /r "$INSTDIR\technik"
  !insertmacro Schritt 200
  ClearErrors
  SetOutPath "$INSTDIR"
  File /r "${PAKET}\*"
  SetOutPath $TEMP
  Call Adressen
  !insertmacro Schritt 300
  Push 0
FunctionEnd

; „drazyx --feedback“ hängt hinten an dieses Setup, wohin der Feedback-Knopf schreibt. Ohne Anhang bleibt es beim Paket
Function Adressen
  FileOpen $R0 "$EXEPATH" r
  FileSeek $R0 -768 END
  ${Do}
    ClearErrors
    FileRead $R0 $R1
    ${If} ${Errors}
      ${ExitDo}
    ${EndIf}
    StrCpy $R2 $R1 13
    ${If} $R2 == "DRX-ADRESSEN="
      StrCpy $R1 $R1 "" 13
      FileOpen $R2 "$INSTDIR\technik\adressen.json" w
      FileWrite $R2 $R1
      FileClose $R2
      ${ExitDo}
    ${EndIf}
  ${Loop}
  FileClose $R0
FunctionEnd

Function Befehl ; Ergebnis in $R0
  StrCpy $R0 '"$INSTDIR\python\pythonw.exe" "$INSTDIR\technik\aktualisieren.py" --einrichten --fortschritt "$PLUGINSDIR\stand.txt"'
  ${If} $Uebernehmen != ""
    StrCpy $R0 '$R0 --aus "$Uebernehmen"'
  ${EndIf}
FunctionEnd

Function Lauf
  Call Leer
  ${NSD_CreateLabel} 0 0 0 0 ""
  Pop $Linie
  SetCtlColors $Linie "" ${LICHT}
  ${NSD_CreateLabel} 0 0 0 0 ""
  Pop $Rest
  SetCtlColors $Rest "" ${FUGE}
  ${Satz} "" 152 44 10 1 ""
  Pop $Text
  ${Satz} "" 198 70 9 0 ""
  Pop $Meldung
  ${Satz} "" 104 22 10 0 ""
  Pop $Zahl
  Call Anfang
  nsDialogs::Show
FunctionEnd

; Die Linie bis $Ist leuchten lassen. Beide Teile liegen nebeneinander, denn übereinander
; malt Windows den dunklen über den hellen
Function Strich
  ${Px} $0 32
  ${Px} $1 136
  ${Px} $2 2
  IntOp $3 $Breite - $0
  IntOp $3 $3 - $0
  IntOp $4 $3 * $Ist
  IntOp $4 $4 / 10000
  ${If} $4 = $Gemalt
    Return
  ${EndIf}
  StrCpy $Gemalt $4
  System::Call 'user32::SetWindowPos(p $Linie, p 0, i r0, i r1, i r4, i r2, i 0x14)'
  IntOp $0 $0 + $4
  IntOp $3 $3 - $4
  System::Call 'user32::SetWindowPos(p $Rest, p 0, i r0, i r1, i r3, i r2, i 0x14)'
FunctionEnd

Function Anfang
  StrCpy $Klemmt 0
  StrCpy $Prozess 0
  StrCpy $Ist 0
  StrCpy $Soll 0
  StrCpy $Gemalt -1
  StrCpy $Takt 0
  Call Strich
  ${NSD_SetText} $Text "Drazyx wird vorbereitet"
  ${NSD_SetText} $Meldung ""
  ${Knoepfe} "" "" "Abbrechen"
  ${NSD_CreateTimer} Los 50
FunctionEnd

Function LaufWeiter
  ${If} $Klemmt = 1 ; „Nochmal“ gedrückt
    Call Anfang
    Abort
  ${EndIf}
  Call Eintragen
FunctionEnd

Function Los
  ${NSD_KillTimer} Los
  Call Auspacken
  Pop $0
  ${If} $0 = 3 ; Quit würde hier hängen, das Fenster muss selbst zugehen
    SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
    Return
  ${EndIf}
  Call Befehl
  Delete "$PLUGINSDIR\stand.txt"
  ; pythonw hat kein Fenster. Den Prozess merken, damit das Setup merkt, wenn er unerwartet endet
  System::Call '*(i 68,p,p,p,i,i,i,i,i,i,i,i,&i2,&i2,p,p,p,p)p.r1'
  System::Call '*(p,p,i,i)p.r2'
  System::Call 'kernel32::CreateProcess(p 0, t R0, p 0, p 0, i 0, i 0x08000000, p 0, p 0, p r1, p r2)i.r3'
  ${If} $3 = 0
    Push "Die Helfer vom Setup starten nicht. Vielleicht hält der Virenscanner sie auf."
    Call Fehlschlag
  ${Else}
    System::Call '*$2(p.r4,p.r5)'
    System::Call 'kernel32::CloseHandle(p r5)'
    StrCpy $Prozess $4
    ${NSD_CreateTimer} Blick 15
  ${EndIf}
  System::Free $1
  System::Free $2
FunctionEnd

Function Blick ; 60-mal in der Sekunde: Die Linie läuft weich hinterher
  IntOp $Takt $Takt + 1
  ${If} $Takt = 8
    StrCpy $Takt 0
    Call Lies
    ${If} $Klemmt = 1
      Return
    ${EndIf}
  ${EndIf}
  ${If} $Ist < $Soll
    IntOp $0 $Soll - $Ist
    IntOp $0 $0 / 14
    IntOp $Ist $Ist + $0
    IntOp $Ist $Ist + 6
    ${If} $Ist > $Soll
      StrCpy $Ist $Soll
    ${EndIf}
    Call Strich
    IntOp $0 $Ist / 100
    ${NSD_GetText} $Zahl $1
    ${If} $1 != "$0 %"
      ${NSD_SetText} $Zahl "$0 %"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function Lies ; nachsehen, wie weit der Helfer ist
  System::Call 'kernel32::WaitForSingleObject(p $Prozess, i 0)i.r3'
  ClearErrors
  FileOpen $0 "$PLUGINSDIR\stand.txt" r
  ${IfNot} ${Errors}
    FileReadUTF16LE $0 $1
    FileReadUTF16LE $0 $2
    FileClose $0
    ${If} $1 != ""
      IntOp $1 $1 + 0
      ${If} $2 != ""
        StrCpy $2 $2 -2
      ${EndIf}
      ${If} $1 < 0
        Push $2
        Call Fehlschlag
        Return
      ${EndIf}
      StrCpy $Soll $1
      ${If} $1 = 10000
        StrCpy $Hinweis $2
      ${Else}
        ${NSD_GetText} $Text $0
        ${If} $0 != $2
          ${NSD_SetText} $Text "$2"
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ${If} $3 = 0
    ${If} $Soll < 10000
      Push "Der Helfer vom Setup ist plötzlich weg. Vielleicht hat ihn der Virenscanner gestoppt."
      Call Fehlschlag
    ${ElseIf} $Ist >= 10000
      ${NSD_KillTimer} Blick
      System::Call 'kernel32::CloseHandle(p $Prozess)'
      StrCpy $Prozess 0
      ; Weiter geht es in LaufWeiter, aber erst nach diesem Aufruf: Stürzt etwas in einem Timer ab,
      ; verschluckt Windows das, und das Fenster bliebe ohne jede Meldung bei 100 % stehen
      System::Call 'user32::PostMessage(p $HWNDPARENT, i 0x408, p 1, p 0)'
    ${EndIf}
  ${EndIf}
FunctionEnd

Function Fehlschlag ; Stapel: was schiefging
  Pop $R0
  ${NSD_KillTimer} Blick
  ${If} $Prozess P<> 0
    System::Call 'kernel32::CloseHandle(p $Prozess)'
    StrCpy $Prozess 0
  ${EndIf}
  StrCpy $Klemmt 1
  ${NSD_SetText} $Zahl ""
  ${NSD_SetText} $Text "Das hat nicht geklappt. Prüf dein Internet und versuch es noch mal, es geht da weiter, wo es war."
  ${NSD_SetText} $Meldung "$R0"
  ${Knoepfe} "" "Nochmal" "Schließen"
FunctionEnd

Function .onUserAbort
  ${If} $Prozess P<> 0
    System::Call 'kernel32::TerminateProcess(p $Prozess, i 1)'
    System::Call 'kernel32::WaitForSingleObject(p $Prozess, i 3000)'
    System::Call 'kernel32::CloseHandle(p $Prozess)'
    StrCpy $Prozess 0
    ; Wer selbst abbricht, will keine Reste
    ${IfNot} ${FileExists} "$INSTDIR\${EXE}"
      SetOutPath $TEMP
      RMDir /r "$INSTDIR"
    ${EndIf}
  ${EndIf}
FunctionEnd

!macro Verknuepfung DATEI
  SetOutPath "$INSTDIR"
  CreateShortCut "${DATEI}" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "Privat, schnell, schlicht"
  SetOutPath $TEMP
!macroend

!macro Dateityp ID TEXT
  WriteRegStr HKCU "Software\Classes\${ID}" "" "${TEXT}"
  WriteRegStr HKCU "Software\Classes\${ID}" "FriendlyTypeName" "${TEXT}"
  WriteRegStr HKCU "Software\Classes\${ID}\DefaultIcon" "" "$INSTDIR\${EXE},1"
  WriteRegStr HKCU "Software\Classes\${ID}\Application" "ApplicationName" "${NAME}"
  WriteRegStr HKCU "Software\Classes\${ID}\Application" "ApplicationIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\${ID}\Application" "ApplicationCompany" "Drazyx"
  WriteRegStr HKCU "Software\Classes\${ID}\Application" "AppUserModelID" "${KENNUNG}"
  WriteRegStr HKCU "Software\Classes\${ID}\shell\open\command" "" '"$INSTDIR\${EXE}" -osint -url "%1"'
!macroend

!macro Endung ENDUNG ID
  WriteRegStr HKCU "${CLIENT}\Capabilities\FileAssociations" "${ENDUNG}" "${ID}"
  WriteRegNone HKCU "Software\Classes\${ENDUNG}\OpenWithProgids" "${ID}"
!macroend

Function Eintragen
  WriteUninstaller "$INSTDIR\Deinstallieren.exe"
  WriteRegStr HKCU "${MOZILLA}\TaskBarIDs" "$INSTDIR\programm" "${KENNUNG}"
  !insertmacro Verknuepfung "$SMPROGRAMS\${NAME}.lnk"
  Delete "$SMPROGRAMS\DRX Browser.lnk" ; so hieß es bis Version 2.4
  ${If} $Vorhanden = 0
  ${AndIf} $DesktopSymbol = 1
    !insertmacro Verknuepfung "$DESKTOP\${NAME}.lnk"
  ${EndIf}
  ${If} ${FileExists} "$DESKTOP\DRX Browser.lnk"
    !insertmacro Verknuepfung "$DESKTOP\${NAME}.lnk"
    Delete "$DESKTOP\DRX Browser.lnk"
  ${EndIf}

  ; Als Browser anmelden, damit Drazyx in den Windows-Einstellungen als Standardbrowser zur Wahl steht
  WriteRegStr HKCU "${CLIENT}" "" "${NAME}"
  WriteRegStr HKCU "${CLIENT}\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${CLIENT}\shell\open\command" "" '"$INSTDIR\${EXE}"'
  WriteRegStr HKCU "${CLIENT}\Capabilities" "ApplicationName" "${NAME}"
  WriteRegStr HKCU "${CLIENT}\Capabilities" "ApplicationDescription" "Privat, schnell, schlicht"
  WriteRegStr HKCU "${CLIENT}\Capabilities" "ApplicationIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${CLIENT}\Capabilities\StartMenu" "StartMenuInternet" "$Eintrag"
  WriteRegStr HKCU "${CLIENT}\Capabilities\URLAssociations" "http" "FirefoxURL-$Haus"
  WriteRegStr HKCU "${CLIENT}\Capabilities\URLAssociations" "https" "FirefoxURL-$Haus"
  ; Die Firefox-Technik erkennt sich als Standardbrowser nur an Kennungen, die so anfangen
  !insertmacro Dateityp "FirefoxURL-$Haus" "Webadresse"
  WriteRegStr HKCU "Software\Classes\FirefoxURL-$Haus" "URL Protocol" ""
  WriteRegDWORD HKCU "Software\Classes\FirefoxURL-$Haus" "EditFlags" 2
  !insertmacro Dateityp "FirefoxHTML-$Haus" "Webseite"
  !insertmacro Dateityp "FirefoxPDF-$Haus" "PDF-Dokument"
  !insertmacro Endung ".htm" "FirefoxHTML-$Haus"
  !insertmacro Endung ".html" "FirefoxHTML-$Haus"
  !insertmacro Endung ".xhtml" "FirefoxHTML-$Haus"
  !insertmacro Endung ".svg" "FirefoxHTML-$Haus"
  !insertmacro Endung ".pdf" "FirefoxPDF-$Haus"
  WriteRegStr HKCU "Software\RegisteredApplications" "$Eintrag" "${CLIENT}\Capabilities"

  WriteRegStr HKCU "${WEG}" "DisplayName" "${NAME}"
  WriteRegStr HKCU "${WEG}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${WEG}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${WEG}" "Publisher" "Drazyx"
  WriteRegStr HKCU "${WEG}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${WEG}" "UninstallString" '"$INSTDIR\Deinstallieren.exe"'
  WriteRegStr HKCU "${WEG}" "QuietUninstallString" '"$INSTDIR\Deinstallieren.exe" /S'
  WriteRegDWORD HKCU "${WEG}" "NoModify" 1
  WriteRegDWORD HKCU "${WEG}" "NoRepair" 1
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'

  ; Der Rest ist nur Feinschliff und läuft deshalb für sich. Ob er klappt, ist dem Setup egal
  nsExec::Exec /TIMEOUT=20000 '"$INSTDIR\python\python.exe" "$INSTDIR\technik\abschluss.py" "${KENNUNG}" "$SMPROGRAMS\${NAME}.lnk" "$DESKTOP\${NAME}.lnk"'
  Pop $0
FunctionEnd

Function Fertig
  Call Leer
  ${If} $Vorhanden = 1
    ${Satz} "" 104 24 12 1 "Drazyx ist auf dem neuesten Stand."
  ${Else}
    ${Satz} "" 104 24 12 1 "Drazyx ist installiert."
  ${EndIf}
  Pop $0
  StrCpy $1 "Du findest es im Startmenü. Updates kommen von allein."
  ${If} $Hinweis != ""
    StrCpy $1 "$1$\n$\n$Hinweis"
  ${EndIf}
  ${Satz} "" 134 100 10 0 "$1"
  Pop $0
  ${Knoepfe} "" "Drazyx starten" "Schließen"
  nsDialogs::Show
FunctionEnd

Function FertigWeiter
  Exec '"$INSTDIR\${EXE}"'
FunctionEnd

Section ; nur bei /S, sonst übernehmen das die Seiten
  Call Auspacken
  Pop $0
  ${If} $0 = 3
    SetErrorLevel 3
    Quit
  ${EndIf}
  Call Befehl
  nsExec::Exec $R0
  Pop $0
  ${If} $0 = 0
    Call Eintragen
  ${Else}
    SetErrorLevel 2
  ${EndIf}
SectionEnd

; ── Entfernen ──

Function un.onInit
  Call un.Bilder
  !insertmacro NAMEN "Drazyx" "drazyx" "Drazyx"
  StrCpy $0 $INSTDIR "" -11
  ${If} $0 == "DRX Browser"
    !insertmacro NAMEN "DRX" "drx-browser" "DRX Browser"
  ${EndIf}
  StrCpy $Uebernehmen 0
FunctionEnd

Function un.onGUIInit
  Call un.Fenster
FunctionEnd

Function un.Frage
  Call un.Leer
  ${Satz} "un." 104 24 12 1 "Drazyx von diesem PC entfernen?"
  Pop $0
  Push 144
  Push "Auch Lesezeichen, Passwörter und Verlauf aus Drazyx löschen"
  Call un.Kaestchen
  Pop $Kasten1
  ${NSD_Uncheck} $Kasten1
  ${Knoepfe} "un." "Entfernen" "Abbrechen"
  nsDialogs::Show
FunctionEnd

Function un.FrageWeiter
  ${NSD_GetState} $Kasten1 $Uebernehmen
  Call un.Weg
  Pop $0
  ${If} $0 = 3
    Abort ; Drazyx soll offen bleiben, also bleibt auch die Frage stehen
  ${EndIf}
FunctionEnd

; Firefox-Technik merkt sich ein paar Dinge unter dem Pfad des Programms, die sollen auch weg
!macro Spuren SCHLUESSEL
  StrCpy $0 0
  StrLen $3 "$INSTDIR\"
  ${Do}
    ClearErrors
    EnumRegValue $1 HKCU "${SCHLUESSEL}" $0
    ${If} ${Errors}
    ${OrIf} $1 == ""
      ${ExitDo}
    ${EndIf}
    StrCpy $2 $1 $3
    ${If} $2 == "$INSTDIR\"
      DeleteRegValue HKCU "${SCHLUESSEL}" "$1"
    ${Else}
      IntOp $0 $0 + 1
    ${EndIf}
  ${Loop}
  DeleteRegKey /ifempty HKCU "${SCHLUESSEL}"
!macroend

Function un.Weg ; Ergebnis auf dem Stapel wie bei Beende
  Push "$INSTDIR"
  Call un.Beende
  Pop $0
  ${If} $0 = 3
    Push 3
    Return
  ${EndIf}
  SetOutPath $TEMP
  RMDir /r "$INSTDIR\programm"
  RMDir /r "$INSTDIR\technik"
  RMDir /r "$INSTDIR\python"
  RMDir /r "$INSTDIR\lager"
  RMDir /r "$INSTDIR\bereit"
  RMDir /r "$INSTDIR\halb"
  RMDir /r "$INSTDIR\alt"
  RMDir /r "$INSTDIR\technik.neu"
  RMDir /r "$INSTDIR\technik.alt"
  Delete "$INSTDIR\adressen.json"
  Delete "$INSTDIR\stand.json"
  Delete "$INSTDIR\protokoll.txt"
  Delete "$INSTDIR\.sperre"
  Delete "$INSTDIR\Deinstallieren.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\${NAME}.lnk"
  Delete "$DESKTOP\${NAME}.lnk"
  Delete "$SMPROGRAMS\DRX Browser.lnk"
  Delete "$DESKTOP\DRX Browser.lnk"

  DeleteRegValue HKCU "Software\RegisteredApplications" "$Eintrag"
  DeleteRegKey HKCU "${CLIENT}"
  DeleteRegKey HKCU "Software\Classes\FirefoxURL-$Haus"
  DeleteRegKey HKCU "Software\Classes\FirefoxHTML-$Haus"
  DeleteRegKey HKCU "Software\Classes\FirefoxPDF-$Haus"
  DeleteRegValue HKCU "Software\Classes\.htm\OpenWithProgids" "FirefoxHTML-$Haus"
  DeleteRegValue HKCU "Software\Classes\.html\OpenWithProgids" "FirefoxHTML-$Haus"
  DeleteRegValue HKCU "Software\Classes\.xhtml\OpenWithProgids" "FirefoxHTML-$Haus"
  DeleteRegValue HKCU "Software\Classes\.svg\OpenWithProgids" "FirefoxHTML-$Haus"
  DeleteRegValue HKCU "Software\Classes\.pdf\OpenWithProgids" "FirefoxPDF-$Haus"
  DeleteRegKey HKCU "${WEG}"
  DeleteRegKey HKCU "Software\$Haus"
  !insertmacro Spuren "${MOZILLA}\TaskBarIDs"
  !insertmacro Spuren "${MOZILLA}\Launcher"
  !insertmacro Spuren "${MOZILLA}\PreXULSkeletonUISettings"
  !insertmacro Spuren "${MOZILLA}\DllPrefetchExperiment"
  !insertmacro Spuren "${MOZILLA}\Default Browser Agent"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'

  ${If} $Uebernehmen = 1
    RMDir /r "$APPDATA\$Haus"
    RMDir /r "$LOCALAPPDATA\$Haus"
  ${EndIf}
  Push 0
FunctionEnd

Function un.Fertig
  Call un.Leer
  ${Satz} "un." 104 24 12 1 "Drazyx ist weg."
  Pop $0
  ${If} $Uebernehmen = 1
    StrCpy $1 "Deine anderen Browser sind unverändert."
  ${Else}
    StrCpy $1 "Deine anderen Browser sind unverändert. Installierst du Drazyx wieder, sind Lesezeichen und Passwörter noch da."
  ${EndIf}
  ${Satz} "un." 134 60 10 0 "$1"
  Pop $0
  ${Knoepfe} "un." "Schließen" ""
  nsDialogs::Show
FunctionEnd

Section Uninstall ; nur bei /S
  Call un.Weg
  Pop $0
  SetErrorLevel $0
SectionEnd
