#!/usr/bin/env python3
"""Baut Drazyx-Setup.exe, den Installer für Windows. Läuft unter Linux und braucht das Programm makensis (NSIS 3).

  python3 windows/bauen.py [ziel]      ziel ist sonst Drazyx-Setup.exe im aktuellen Ordner

Im Setup steckt kein Firefox. Drin sind nur die Teile von Drazyx und ein kleines Python von python.org,
das Firefox auf dem Rechner bei Mozilla lädt und daraus Drazyx baut.
"""
import hashlib
import io
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

HIER = Path(__file__).resolve().parent
PROJEKT = HIER.parent
LAGER = Path.home() / ".cache/drazyx-setup"

PYTHON = "https://www.python.org/ftp/python/3.14.11/python-3.14.11-embed-amd64.zip"
PYTHON_SHA256 = "52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964"

# Diese Teile von Python benutzt Drazyx nicht
PYTHON_OHNE = {
    "python3.dll", "python.cat", "libtommath.dll", "winsound.pyd", "pyexpat.pyd", "_asyncio.pyd", "_bz2.pyd", "_decimal.pyd",
    "_elementtree.pyd", "_multiprocessing.pyd", "_overlapped.pyd", "_queue.pyd", "_remote_debugging.pyd", "_uuid.pyd", "_wmi.pyd",
    "_zoneinfo.pyd", "_zstd.pyd",
}  # fmt: skip
MODULE_OHNE = {
    "_pydecimal", "_pyrepl", "asyncio", "cProfile", "cmd", "code", "concurrent", "curses", "dbm", "doctest", "ensurepip", "ftplib",
    "idlelib", "imaplib", "mailbox", "multiprocessing", "optparse", "pdb", "pickletools", "plistlib", "poplib", "profile", "profiling",
    "pstats", "pyclbr", "pydoc", "pydoc_data", "smtplib", "socketserver", "tkinter", "trace", "turtle", "turtledemo", "unittest", "venv",
    "wave", "webbrowser", "wsgiref", "xml", "xmlrpc", "zipapp", "zoneinfo",
}  # fmt: skip
TECHNIK = (
    "aktualisieren.py", "bauen.py", "mozilla.py", "namen.py", "programm_win.py", "uebernehmen.py", "unterschrift.py",
    "adressen.json", "VERSION", "LICENSE", "teile",
)  # fmt: skip


def hole_python():
    datei = LAGER / PYTHON.rsplit("/", 1)[1]
    if not datei.is_file():
        LAGER.mkdir(parents=True, exist_ok=True)
        print("Lade Python für Windows …")
        with urllib.request.urlopen(PYTHON, timeout=60) as a:
            datei.write_bytes(a.read())
    if hashlib.sha256(datei.read_bytes()).hexdigest() != PYTHON_SHA256:
        datei.unlink()
        sys.exit("Der Python-Download ist beschädigt. Versuch es noch mal.")
    return datei


def lege_python(ziel):
    """Kleines Python auspacken und alles weglassen, was Drazyx nicht braucht."""
    ziel.mkdir(parents=True)
    with zipfile.ZipFile(hole_python()) as z:
        for name in z.namelist():
            daten = z.read(name)
            if name in PYTHON_OHNE:
                continue
            if name.endswith("._pth"):
                daten = f"{name.split('.')[0]}.zip\r\n.\r\n..\\technik\r\n".encode()
            elif name.endswith(".zip"):
                # Unkomprimiert neu packen: Das Setup selbst packt deutlich besser
                neu = io.BytesIO()
                with zipfile.ZipFile(io.BytesIO(daten)) as alt, zipfile.ZipFile(neu, "w", zipfile.ZIP_STORED) as z2:
                    for n in alt.namelist():
                        if n.split("/")[0].split(".")[0] not in MODULE_OHNE:
                            z2.writestr(zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)), alt.read(n))
                daten = neu.getvalue()
            (ziel / name).write_bytes(daten)


def main():
    ziel = Path(sys.argv[1] if len(sys.argv) > 1 else "Drazyx-Setup.exe").resolve()
    if not shutil.which("makensis"):
        sys.exit("Es fehlt das Programm makensis (Paket nsis).")
    version = (PROJEKT / "VERSION").read_text().strip()
    vierteilig = ".".join((version.split(".") + ["0"] * 4)[:4])
    with tempfile.TemporaryDirectory() as t:
        paket = Path(t) / "paket"
        lege_python(paket / "python")
        (paket / "technik").mkdir()
        for name in TECHNIK:
            von = PROJEKT / name
            if von.is_dir():
                shutil.copytree(von, paket / "technik" / name, ignore=shutil.ignore_patterns("__pycache__"))
            else:
                shutil.copy(von, paket / "technik" / name)
        for name in ("zertifikate.pem", "abschluss.py"):
            shutil.copy(HIER / name, paket / "technik" / name)
        subprocess.run(
            ["makensis", "-V2", "-INPUTCHARSET", "UTF8", f"-DVERSION={version}", f"-DVIERTEILIG={vierteilig}", f"-DPAKET={paket}", f"-DZIEL={ziel}", str(HIER / "setup.nsi")],
            check=True,
        )
    print(f"{ziel.name} ist fertig: {ziel.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
