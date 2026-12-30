import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo

root = Path(__file__).resolve().parent
sums = []
for browser in ("chrome", "firefox"):
    files = sorted(p for folder in ("src", browser) for p in (root / folder).iterdir()
                   if p.suffix in {".js", ".css", ".json", ".ttf", ".html", ".png", ".txt"})
    files.sort(key=lambda p: (p.name not in {"background.js", "manifest.json", "font.css"}, p.name.lower()))
    manifest = json.loads((root / browser / "manifest.json").read_text("utf-8"))
    name = f"omni-classic-{browser}-{manifest['version']}.zip"
    target = root / "build" / browser
    target.mkdir(parents=True, exist_ok=True)
    with ZipFile(root / name, "w") as archive:
        for path in files:
            entry = ZipInfo(path.name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            data = path.read_bytes()
            archive.writestr(entry, data)
            (target / path.name).write_bytes(data)
    digest = hashlib.sha256((root / name).read_bytes()).hexdigest()
    sums.append(f"{digest}  {name}")
(root / "SHA256SUMS.txt").write_bytes(("\n".join(sums) + "\n").encode())
