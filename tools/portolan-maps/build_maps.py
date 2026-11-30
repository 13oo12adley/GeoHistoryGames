#!/usr/bin/env python3
"""
Builds games/exploration-cartography/map-data.js: the coastlines for "Padrão & Portolan".

Source: Natural Earth 1:50m land, public domain:
  https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson

For each of the three charts it writes:
  known  - land the crown already knew when the campaign starts (drawn from the start)
  runs   - long stretches of mainland coast, as one line each, with the index on that line
           nearest each landmark. The game inks the coast between landmarks as they are charted.
  isles  - island outlines, revealed whole when that landmark is charted.

All points are [lon, lat] rounded to 0.01 degree, flattened. The Magellan chart ("strait")
shifts eastern-hemisphere longitudes by -360 so the Pacific is one piece.

The landmark coordinates below are copies of the ones in games/exploration-cartography/scene.js
(the game's rules use those). If you move a landmark there, move it here too and re-run.

Run:  pip install shapely
      python3 tools/portolan-maps/build_maps.py path/to/ne_50m_land.geojson
"""
import json, os, sys
from shapely.geometry import shape, Point, box
from shapely.ops import unary_union
from shapely.affinity import translate

SRC = sys.argv[1] if len(sys.argv) > 1 else "ne_50m_land.geojson"
OUT = os.path.join(os.path.dirname(__file__), "..", "..", "games", "exploration-cartography", "map-data.js")

polys = []
for f in json.load(open(SRC))["features"]:
    g = shape(f["geometry"])
    polys += list(g.geoms) if g.geom_type == "MultiPolygon" else [g]


def shifted(p):
    return translate(p, -360, 0) if p.centroid.x > 0 else p


THEATERS = {
    "portugal": {
        "shift": False,
        "bbox": (-75, 45, -45, 50),
        "known": [(-40, 27.6, 45, 50)],
        "runs": [
            {"id": "africa", "from": (-12.9, 27.95), "to": (19.9, -34.6), "lms": [
                ("bojador", -14.5, 26.13), ("capeblanc", -17.05, 20.77), ("arguin", -16.45, 20.6),
                ("senegal", -16.5, 15.9), ("capeverde", -17.53, 14.72), ("sierraleone", -13.23, 8.48),
                ("elmina", -1.35, 5.08), ("lopez", 8.7, -0.63), ("congo", 12.3, -6.0),
                ("stamaria", 12.55, -13.4), ("capecross", 13.95, -21.77), ("goodhope", 18.47, -34.36)]},
        ],
        "isles": [("cvislands", -23.9, 15.9, 1.6)],
    },
    "castile": {
        "shift": False,
        "bbox": (-100, 0, 0, 45),
        "known": [(-32, 0, 5, 45)],
        "runs": [
            {"id": "paria", "from": (-60.6, 8.6), "to": (-64.4, 10.45), "lms": [("paria", -62.3, 10.62)]},
            {"id": "isthmus", "from": (-86.0, 15.95), "to": (-78.6, 9.35), "lms": [
                ("gracias", -83.15, 15.0), ("portobelo", -79.65, 9.55)]},
        ],
        "isles": [("guanahani", -74.5, 24.05, 0.25), ("cuba", -78.5, 21.6, 0.01), ("hispaniola", -71.0, 19.0, 0.01),
                  ("jamaica", -77.3, 18.1, 0.01), ("puertorico", -66.5, 18.2, 0.01), ("dominica", -61.35, 15.42, 0.1),
                  ("trinidad", -61.3, 10.45, 0.01), ("margarita", -64.0, 11.0, 0.05)],
    },
    "strait": {
        "shift": True,
        "bbox": (-260, -20, -60, 30),
        "known": [(-60, -24, -20, 30)],
        "runs": [
            {"id": "patagonia", "from": (-40.5, -21.5), "to": (-73.6, -52.6), "lms": [
                ("rio", -43.2, -22.9), ("plata", -56.2, -34.9), ("sanjulian", -67.7, -49.3),
                ("virgins", -68.35, -52.33), ("deseado", -73.6, -52.6)]},
        ],
        "isles": [("virgins", -68.5, -54.0, 0.01), ("guam", 144.8 - 360, 13.45, 0.05),
                  ("homonhon", 125.0 - 360, 11.8, 0.01), ("cebu", 123.9 - 360, 10.3, 0.01),
                  ("brunei", 114.0 - 360, 1.0, 0.01), ("tidore", 127.4 - 360, 0.68, 0.05)],
    },
}


def flat(coords, tol_ring=None):
    out = []
    for x, y in coords:
        out += [round(x, 2), round(y, 2)]
    return out


def ring_arc(ring, i, j, lms):
    """Points of the ring from i to j, going whichever way passes nearer the landmarks."""
    n = len(ring)
    fwd = [ring[(i + k) % n] for k in range(((j - i) % n) + 1)]
    back = [ring[(i - k) % n] for k in range(((i - j) % n) + 1)]

    def score(arc):
        return sum(min(Point(p).distance(Point(lx, ly)) for p in arc) for _, lx, ly in lms)
    return fwd if score(fwd) <= score(back) else back


data = {}
for tid, t in THEATERS.items():
    ps = [shifted(p) for p in polys] if t["shift"] else polys
    bb = box(*[t["bbox"][0], t["bbox"][2], t["bbox"][1], t["bbox"][3]])
    land = [p for p in ps if p.intersects(bb)]
    out = {"known": [], "runs": {}, "isles": {}}

    kb = unary_union([box(a, b, c, d) for a, b, c, d in t["known"]])
    out["knownCoast"] = []
    for p in land:
        k = p.intersection(kb)
        if k.is_empty:
            continue
        k = k.simplify(0.1, preserve_topology=True)
        for g in (k.geoms if hasattr(k, "geoms") else [k]):
            if g.geom_type == "Polygon" and g.area > 0.02:
                out["known"].append(flat(g.exterior.coords))
        # the real coastline inside the known area (not the straight edges of the box)
        c = p.simplify(0.1, preserve_topology=True).exterior.intersection(kb)
        for ln in (c.geoms if hasattr(c, "geoms") else [c]):
            if ln.geom_type == "LineString" and ln.length > 0.05:
                out["knownCoast"].append(flat(ln.coords))

    for r in t["runs"]:
        p0 = Point(*r["from"])
        poly = min(land, key=lambda q: q.distance(p0)).simplify(0.05, preserve_topology=True)
        ring = list(poly.exterior.coords)[:-1]

        def near(x, y):
            return min(range(len(ring)), key=lambda k: (ring[k][0] - x) ** 2 + (ring[k][1] - y) ** 2)
        arc = ring_arc(ring, near(*r["from"]), near(*r["to"]), r["lms"])
        at = {}
        for lid, lx, ly in r["lms"]:
            at[lid] = min(range(len(arc)), key=lambda k: (arc[k][0] - lx) ** 2 + (arc[k][1] - ly) ** 2)
        idx = [at[l[0]] for l in r["lms"]]
        if idx != sorted(idx):
            raise SystemExit("landmarks out of order on run %s: %s" % (r["id"], idx))
        out["runs"][r["id"]] = {"p": flat(arc), "at": at}

    for lid, x, y, rad in t["isles"]:
        pt = Point(x, y)
        got = [p for p in land if p.distance(pt) <= rad]
        if not got:
            raise SystemExit("no island near %s" % lid)
        rings = []
        for p in got:
            s = p.simplify(0.03 if p.area > 1 else 0.01, preserve_topology=True)
            rings.append(flat(s.exterior.coords))
        out["isles"].setdefault(lid, []).extend(rings)
    data[tid] = out
    print(tid, "known", len(out["known"]), "coast lines", len(out["knownCoast"]), "runs", {k: len(v["p"]) // 2 for k, v in out["runs"].items()},
          "isles", {k: sum(len(r) for r in v) // 2 for k, v in out["isles"].items()})

js = ("/* Generated by tools/portolan-maps/build_maps.py from Natural Earth (public domain). Do not edit by hand. */\n"
      "window.GHG_PORTOLAN_MAPS = " + json.dumps(data, separators=(",", ":")) + ";\n")
open(OUT, "w").write(js)
print("wrote", OUT, len(js) // 1024, "KB")
