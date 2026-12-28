from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parent
for browser in ("chrome", "firefox"):
    target = root / "build" / browser
    target.mkdir(parents=True, exist_ok=True)
    with ZipFile(root / f"omni-classic-team-{browser}-1.1.zip") as archive:
        for name in archive.namelist():
            if Path(name).name != name or name in (".", "..") or ":" in name:
                raise ValueError(name)
            source = root / (browser + "-" + name)
            if not source.exists():
                source = root / name
            data = source.read_bytes()
            if archive.read(name) != data:
                raise ValueError(f"{browser}: {name}")
            (target / name).write_bytes(data)
    print(browser, "OK")
