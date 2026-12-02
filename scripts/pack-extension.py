"""Packs extension/ into Keepsy-Extension.zip with standard forward-slash paths.

(Windows PowerShell 5.1's Compress-Archive writes "icons\\icon16.png", which Chrome
can't read as a folder, so we build the zip ourselves.)

Run:  python scripts/pack-extension.py [output.zip]
"""

import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "extension"


def main() -> None:
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "Keepsy-Extension.zip"
    files = sorted(p for p in SRC.rglob("*") if p.is_file())
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for p in files:
            z.write(p, p.relative_to(SRC).as_posix())
    print(f"Wrote {out} ({len(files)} files)")


if __name__ == "__main__":
    main()
