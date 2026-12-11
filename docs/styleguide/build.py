"""Build docs/styleguide/site/data.json from spec.py + inventory/*.json.

Run: python3 docs/styleguide/build.py
Fails if an inventory entry is not mapped to any component, or a mapped id does not exist.
"""
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
from spec import COMPONENTS, FOUNDATIONS  # noqa: E402

INV = {
    "www": json.loads((HERE / "inventory/www.json").read_text()),
    "mods": json.loads((HERE / "inventory/mods-account.json").read_text()),
    "wiki": json.loads((HERE / "inventory/wiki.json").read_text()),
}
# mods-account.json also holds account entries; index every entry by (file, id)
index = {(f, e["id"]): e for f, entries in INV.items() for e in entries}


def site_of(file, entry):
    s = entry.get("site", file)
    return {"both": "mods+account"}.get(s, s)


def tokens():
    """Read light/dark values from shared/tokens.css."""
    css = (HERE.parent.parent / "shared/tokens.css").read_text()
    light = css[css.index(":root {"):css.index(":root[data-vse-theme")]
    dark = css[css.index(":root[data-vse-theme"):]
    rx = re.compile(r"(--vse-[\w-]+):\s*([^;]+);")
    return {"light": dict(rx.findall(light)), "dark": dict(rx.findall(dark))}


used = set()
errors = []
out = []
for c in FOUNDATIONS + COMPONENTS:
    entries = []
    for key, ids in c.get("map", {}).items():
        file = "mods" if key in ("mods", "account") else key
        for i in ids:
            e = index.get((file, i))
            if not e:
                errors.append(f"{c['id']}: unknown {key}/{i}")
                continue
            used.add((file, i))
            entries.append({
                "site": site_of(file, e), "name": e["name"], "coverage": e["coverage"],
                "selectors": e["selectors"], "pages": e["pages"], "variants": e.get("variants", []),
                "original": e.get("original", ""), "notes": e.get("notes", ""),
            })
    out.append({**{k: v for k, v in c.items() if k != "map"}, "entries": entries})

missing = sorted(set(index) - used)
for f, i in missing:
    errors.append(f"unmapped inventory entry: {f}/{i}")
ids = [c["id"] for c in out]
if len(ids) != len(set(ids)):
    errors.append("duplicate component ids")
if errors:
    print("\n".join(errors))
    sys.exit(1)

data = {"tokens": tokens(), "components": out}
(HERE / "site").mkdir(exist_ok=True)
(HERE / "site/data.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
print(f"{len(out)} components ({len(FOUNDATIONS)} foundations), {len(used)} inventory entries mapped,",
      f"{(HERE / 'site/data.json').stat().st_size // 1024} KB")
