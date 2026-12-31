"""Letzte Handgriffe vom Setup unter Windows:  abschluss.py <Kennung> <Verknüpfung> …

Trägt ein, wie groß Drazyx ist, und gibt den Verknüpfungen dieselbe Kennung wie dem Fenster. Ohne sie zeigt die Taskleiste
Drazyx zweimal, sobald es angeheftet ist. Läuft mit Absicht als eigenes Programm: Geht hier etwas schief, fehlt höchstens so
eine Kleinigkeit, das Setup selbst läuft trotzdem durch.
"""
import ctypes
import os
import sys
import time
import winreg
from ctypes import wintypes
from pathlib import Path

import namen

ORT = Path(__file__).resolve().parent.parent
EINTRAG = rf"Software\Microsoft\Windows\CurrentVersion\Uninstall\{namen.HIER.eintrag}"


class GUID(ctypes.Structure):
    _fields_ = [("a", wintypes.DWORD), ("b", wintypes.WORD), ("c", wintypes.WORD), ("d", ctypes.c_ubyte * 8)]


class PROPERTYKEY(ctypes.Structure):
    _fields_ = [("fmtid", GUID), ("pid", wintypes.DWORD)]


class PROPVARIANT(ctypes.Structure):  # hier nur für Text gebraucht, sonst wäre „text“ eine Union
    _fields_ = [("vt", wintypes.WORD), ("leer", wintypes.WORD * 3), ("text", ctypes.c_wchar_p), ("rest", ctypes.c_void_p)]


def guid(text):
    a, b, c, d, e = text.split("-")
    return GUID(int(a, 16), int(b, 16), int(c, 16), (ctypes.c_ubyte * 8)(*bytes.fromhex(d + e)))


SHELLLINK = guid("00021401-0000-0000-C000-000000000046")
ISHELLLINK = guid("000214F9-0000-0000-C000-000000000046")
IPERSISTFILE = guid("0000010B-0000-0000-C000-000000000046")
IPROPERTYSTORE = guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99")
APPUSERMODEL_ID = PROPERTYKEY(guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), 5)
VT_LPWSTR = 31


def ruf(objekt, nummer, typen=(), *werte, gibt=ctypes.HRESULT):
    """Eine Methode von einem COM-Objekt aufrufen. Fehler von Windows werden zu OSError."""
    tabelle = ctypes.cast(objekt, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
    return ctypes.WINFUNCTYPE(gibt, ctypes.c_void_p, *typen)(tabelle[nummer])(objekt, *werte)


def frage(objekt, art):
    neu = ctypes.c_void_p()
    ruf(objekt, 0, (ctypes.POINTER(GUID), ctypes.POINTER(ctypes.c_void_p)), ctypes.byref(art), ctypes.byref(neu))
    return neu


def setze_kennung(datei, kennung):
    ole = ctypes.OleDLL("ole32")
    link = ctypes.c_void_p()
    ole.CoCreateInstance(ctypes.byref(SHELLLINK), None, 1, ctypes.byref(ISHELLLINK), ctypes.byref(link))
    ablage, eigenschaften = frage(link, IPERSISTFILE), frage(link, IPROPERTYSTORE)
    ruf(ablage, 5, (ctypes.c_wchar_p, wintypes.DWORD), datei, 2)  # Load, zum Lesen und Schreiben
    wert = PROPVARIANT(vt=VT_LPWSTR, text=kennung)
    ruf(eigenschaften, 6, (ctypes.POINTER(PROPERTYKEY), ctypes.POINTER(PROPVARIANT)), ctypes.byref(APPUSERMODEL_ID), ctypes.byref(wert))
    ruf(eigenschaften, 7)  # Commit
    ruf(ablage, 6, (ctypes.c_wchar_p, wintypes.BOOL), datei, True)  # Save
    for objekt in (eigenschaften, ablage, link):
        ruf(objekt, 2, gibt=wintypes.ULONG)  # Release


def trage_groesse_ein():
    summe = sum(os.path.getsize(os.path.join(ort, n)) for ort, _, namen in os.walk(ORT) for n in namen)
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, EINTRAG, 0, winreg.KEY_SET_VALUE) as k:
        winreg.SetValueEx(k, "EstimatedSize", 0, winreg.REG_DWORD, summe // 1024)


def versuche(was, tu, *werte):
    try:
        tu(*werte)
    except Exception as e:
        with open(ORT / "protokoll.txt", "a", encoding="utf-8") as f:
            f.write(f"{time.strftime('%d.%m.%Y %H:%M:%S')}  Hinweis vom Setup, {was}: {type(e).__name__}: {e}\n")


def main():
    versuche("Größe eintragen", trage_groesse_ein)
    ctypes.OleDLL("ole32").CoInitialize(None)
    for datei in sys.argv[2:]:
        if os.path.exists(datei):
            versuche(f"Kennung für {datei}", setze_kennung, datei, sys.argv[1])


if __name__ == "__main__":
    main()
