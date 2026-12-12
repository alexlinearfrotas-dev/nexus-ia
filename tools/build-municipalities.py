"""Build the nationwide browser-local IBGE municipal index from two public IBGE JSON files."""
import gzip
import json
import sys
from pathlib import Path

mesh, cities, output = map(Path, sys.argv[1:4])
def state(city):
    return ((city.get("microrregiao") or {}).get("mesorregiao") or {}).get("UF") or ((((city.get("regiao-imediata") or {}).get("regiao-intermediaria") or {}).get("UF")) or {})
names = {str(c["id"]): (c["nome"], state(c).get("sigla")) for c in json.loads(cities.read_text())}
rows = []
for f in json.loads(mesh.read_text())["features"]:
    g = f["geometry"]
    name, uf = names.get(f["properties"]["codarea"], ("", None))
    if not name or not uf or not g or g["type"] not in ("Polygon", "MultiPolygon"):
        continue
    polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    rings = [[[[round(x*10000), round(y*10000)] for x,y in ring] for ring in poly] for poly in polys]
    coords = [p for poly in rings for ring in poly for p in ring]
    bounds = [f(p[d] for p in coords) for f in (min,max) for d in (0,1)]
    rows.append([f"{name}, {uf}", bounds, rings])
assert len(rows) > 5500
output.write_bytes(gzip.compress(json.dumps(rows,ensure_ascii=False,separators=(",",":")).encode(),mtime=0))
print(len(rows), output.stat().st_size)
