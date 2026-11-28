#!/usr/bin/env python3
"""
Builds games/wwi-geography-sprint/map-data.js: the 1914 and 1919-1923 maps of Europe and the
three battle-front panels for "Lines on the Map: WWI Geography Sprint".

Source: Natural Earth 1:10m admin-1 (states and provinces), public domain:
  https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson

Historical states are built from today's countries and provinces, plus hand-drawn border lines
(lon/lat) where an old border cuts through a modern province. The coordinates come from towns
known to sit on each side of the old border; comments name them so they can be checked.

Run:  pip install shapely pyproj
      python3 tools/wwi-maps/build_maps.py path/to/ne_10m_admin_1_states_provinces.geojson
"""
import json, sys, os
from shapely.geometry import shape, Polygon, MultiPolygon, box, LineString, Point
from shapely.ops import unary_union, transform
import warnings; warnings.filterwarnings("ignore", category=DeprecationWarning)
from shapely import coverage_simplify, make_valid
from shapely.ops import polylabel
from pyproj import Transformer

SRC = sys.argv[1] if len(sys.argv) > 1 else "ne_10m_admin_1_states_provinces.geojson"
OUT = os.path.join(os.path.dirname(__file__), "..", "..", "games", "wwi-geography-sprint", "map-data.js")

# ---------------------------------------------------------------- load
feats = json.load(open(SRC))["features"]
ADM = {}     # adm0_a3 -> list of (name, geom)
for f in feats:
    p = f["properties"]
    if not (-30 < p["longitude"] < 60 and 25 < p["latitude"] < 75):
        continue
    g = make_valid(shape(f["geometry"]))
    ADM.setdefault(p["adm0_a3"], []).append((p["name"], g))

def country(*codes):
    return unary_union([g for c in codes for _, g in ADM.get(c, [])])

def provinces(code, names):
    names = set(names)
    got = [g for n, g in ADM[code] if n in names]
    found = {n for n, _ in ADM[code] if n in names}
    missing = names - found
    if missing:
        raise SystemExit("missing provinces in %s: %s" % (code, sorted(missing)))
    return unary_union(got)

def poly(pts):
    return Polygon(pts).buffer(0)

# ---------------------------------------------------------------- hand-drawn border areas (lon, lat)

# 1914: land of modern Poland, Russia (Kaliningrad) and Lithuania (Memel) that was in the German Empire.
# East side follows the 1914 German-Russian border: Schirwindt (22.8, 54.72) German, Eydtkuhnen German,
# Prostki (22.43, 53.70) German / Grajewo (22.45, 53.65) Russian, Mlawa (20.38, 53.11) Russian /
# Soldau (20.18, 53.24) German, Thorn (18.6, 53.0) German / Aleksandrow Kujawski (18.7, 52.88) Russian,
# Inowroclaw German / Radziejow Russian, Slupca (17.87, 52.29) Russian / Witkowo German,
# Kalisz (18.09, 51.76) Russian / Ostrow German, Wielun Russian / Kepno German,
# Czestochowa Russian / Lubliniec German, Sosnowiec Russian / Katowice German, Myslowice (19.17, 50.24)
# is the Three Emperors' Corner. South side: Oswiecim and Bielsko were Austrian, Pszczyna German.
PRUSSIA_1914 = poly([
    (13.5, 56.2), (21.06, 55.88), (21.55, 55.75), (22.0, 55.45), (22.6, 55.08), (22.83, 54.85),
    (22.8, 54.6), (22.75, 54.36), (22.6, 54.12), (22.55, 53.85), (22.42, 53.68), (22.0, 53.5),
    (21.6, 53.45), (21.0, 53.33), (20.4, 53.2), (19.45, 53.18), (19.05, 53.1), (18.68, 52.95),
    (18.45, 52.78), (18.45, 52.6), (18.2, 52.48), (17.85, 52.38), (17.75, 52.2), (17.85, 51.95),
    (17.95, 51.8), (17.95, 51.55), (18.08, 51.3), (18.3, 51.12), (18.55, 51.0), (18.75, 50.85),
    (18.95, 50.6), (19.1, 50.45), (19.18, 50.25), (19.2, 50.05), (19.05, 49.92), (18.85, 49.9),
    (18.6, 49.92), (18.4, 49.8), (14.0, 50.2)])

# 1914: Austrian Galicia and Bukovina within modern Poland and Ukraine (also covers Transcarpathia,
# which was Hungarian). North edge: Krakow, Chrzanow Austrian / Miechow Russian; the Vistula to the
# San near Sandomierz (Russian) / Tarnobrzeg (Austrian); Tomaszow Lubelski Russian / Belzec Austrian;
# Sokal and Brody (25.15, 50.08) Austrian / Radyvyliv Russian; then the Zbruch river to the Dniester.
GALICIA_1914 = poly([
    (19.18, 50.25), (19.6, 50.25), (20.0, 50.2), (20.4, 50.2), (20.8, 50.3), (21.4, 50.5),
    (21.8, 50.65), (22.1, 50.55), (22.8, 50.35), (23.5, 50.4), (24.1, 50.55), (24.6, 50.35),
    (25.1, 50.12), (25.6, 49.95), (25.95, 49.85), (26.15, 49.5), (26.2, 49.0), (26.35, 48.6),
    (26.5, 48.3), (26.5, 47.5), (22.0, 47.5), (19.0, 49.0), (18.2, 49.4), (18.4, 49.8),
    (18.85, 49.88), (19.2, 50.05)])

# 1914: Hungarian Transylvania, Banat, Crisana, Maramures and Austrian Bukovina within modern
# Romania. The old border ran along the Carpathian crest: Iron Gates, Red Tower pass (24.27, 45.6),
# Predeal (25.58, 45.5), Oituz pass (26.45, 46.18); Suceava Austrian / Falticeni Romanian.
TRANSYLVANIA_1914 = poly([
    (22.45, 44.62), (22.75, 44.9), (23.3, 45.35), (24.0, 45.45), (24.3, 45.55), (25.0, 45.45),
    (25.45, 45.45), (25.9, 45.55), (26.3, 45.75), (26.45, 46.15), (26.2, 46.5), (25.95, 46.9),
    (25.9, 47.15), (26.3, 47.5), (26.1, 47.85), (26.4, 48.1), (26.6, 48.3), (22.0, 48.5),
    (20.0, 46.0), (20.5, 44.5), (22.45, 44.55)])

# 1914: Alsace-Lorraine (German 1871-1918): Metz German / Pont-a-Mousson French,
# Chateau-Salins German / Luneville French, the Vosges crest, Belfort French / Altkirch German.
ALSACE_LORRAINE = poly([
    (5.9, 49.6), (5.98, 49.25), (6.05, 49.0), (6.4, 48.78), (6.75, 48.65), (7.1, 48.5),
    (7.15, 48.25), (7.0, 47.95), (6.85, 47.82), (7.0, 47.7), (7.1, 47.45), (8.5, 47.4), (8.5, 49.6)])

# 1914: North Schleswig (German until 1920), south of the Kongea river, plus the island of Als.
NORTH_SCHLESWIG = unary_union([box(8.0, 54.7, 9.75, 55.45), box(9.6, 54.82, 10.1, 55.1)])

# 1914: Eupen-Malmedy (German until 1920).
EUPEN_MALMEDY = poly([(5.95, 50.75), (6.4, 50.75), (6.4, 50.3), (6.0, 50.3), (5.95, 50.55)])

# 1914: Kars, Ardahan and Artvin (Russian 1878-1918).
KARS_1914 = poly([(41.55, 41.55), (41.6, 41.0), (42.3, 40.6), (43.0, 40.35), (43.8, 40.1),
                  (44.9, 40.0), (44.9, 41.7)])

# 1914: Western Thrace was Bulgarian (1913-1919), east of the Nestos river.
WESTERN_THRACE = poly([(24.75, 40.75), (24.75, 41.7), (26.7, 41.8), (26.7, 40.75)])

# The Dodecanese islands (Italian from 1912).
DODECANESE = box(26.7, 35.8, 28.4, 37.55)

# 1919-1923: the German-Polish border in Pomerania, Posen and Silesia (Treaty of Versailles and the
# 1922 Upper Silesia partition). Leba German / Puck Polish; Bytow German / Koscierzyna Polish;
# Czluchow German / Chojnice Polish; Pila German / Wyrzysk Polish; Trzcianka German / Czarnkow Polish;
# Skwierzyna German / Miedzychod Polish; Wschowa German / Leszno Polish; Milicz German / Rawicz Polish;
# Sycow German / Ostrzeszow Polish; Kluczbork German / Praszka Polish; Bytom and Gliwice German /
# Tarnowskie Gory, Katowice and Rybnik Polish; Raciborz German.
GERMANY_WEST_1923 = poly([
    (14.0, 55.2), (17.85, 54.9), (17.6, 54.4), (17.45, 54.0), (17.3, 53.7), (17.15, 53.4),
    (17.0, 53.15), (16.65, 53.0), (16.45, 52.95), (16.0, 52.75), (15.8, 52.5), (15.8, 52.25),
    (15.95, 52.05), (16.4, 51.75), (16.6, 51.65), (16.9, 51.55), (17.3, 51.65), (17.7, 51.45),
    (17.85, 51.25), (18.1, 51.15), (18.35, 51.05), (18.55, 50.85), (18.55, 50.7), (18.75, 50.45),
    (18.95, 50.38), (18.85, 50.3), (18.7, 50.22), (18.55, 50.18), (18.4, 50.05), (18.2, 49.95),
    (17.5, 49.8), (14.0, 50.2)])

# 1919-1923: East Prussia, cut off by the Polish Corridor. Elblag, Malbork and Kwidzyn German /
# Grudziadz Polish; Ilawa German / Lubawa Polish; Nidzica German / Dzialdowo Polish; then the old
# 1914 line in the east. Memel went to Lithuania in 1923.
EAST_PRUSSIA_1923 = poly([
    (19.25, 54.6), (19.2, 54.35), (19.05, 54.1), (18.95, 53.85), (18.95, 53.6), (19.25, 53.55),
    (19.6, 53.52), (19.95, 53.4), (20.2, 53.3), (20.45, 53.27), (21.0, 53.33), (21.6, 53.45),
    (22.0, 53.5), (22.42, 53.68), (22.55, 53.85), (22.6, 54.12), (22.75, 54.36), (22.8, 54.6),
    (22.9, 55.3), (19.25, 55.3)])

# 1920-1939: the Free City of Danzig.
DANZIG = poly([(18.45, 54.45), (18.95, 54.4), (19.25, 54.35), (19.05, 54.1), (18.6, 54.15),
               (18.45, 54.3)])

# 1921-1939: Poland's eastern lands within modern Lithuania (Vilnius region) and Belarus
# (Peace of Riga 1921). Kaunas and Ukmerge Lithuanian / Trakai and Svencionys Polish;
# Minsk and Slutsk Soviet / Radoszkowice, Stolpce and Nieswiez Polish.
POLAND_EAST_1923 = poly([
    (23.0, 54.2), (23.5, 54.2), (24.2, 54.3), (24.6, 54.65), (24.85, 54.9), (25.2, 55.05),
    (25.8, 55.25), (26.3, 55.45), (26.65, 55.7), (27.6, 55.85), (28.3, 55.6), (27.9, 55.1),
    (27.85, 54.6), (27.3, 54.15), (27.0, 53.7), (27.0, 53.3), (27.2, 53.0), (27.4, 52.4),
    (27.5, 52.0), (27.6, 51.5), (27.5, 51.0), (23.0, 51.0)])

# 1920-1924: Italian land in modern Slovenia and Croatia (Treaty of Rapallo, 1920):
# Istria, Opatija, and the islands of Cres and Losinj.
ISTRIA_1923 = unary_union([
    poly([(13.4, 45.65), (14.36, 45.4), (14.3, 45.2), (14.1, 44.8), (13.4, 44.75)]),
    box(14.2, 44.45, 14.55, 45.15)])

# 1918-1940: Transnistria (east of the Dniester) was Soviet; the rest of Bessarabia Romanian.
TRANSNISTRIA = poly([(27.25, 48.48), (28.0, 48.2), (28.6, 47.95), (29.0, 47.75), (29.15, 47.3),
                     (29.45, 46.95), (29.6, 46.6), (30.0, 46.4), (31.0, 46.4), (31.0, 48.8),
                     (27.25, 48.8)])
# Southern Bessarabia (Budjak), now in Ukraine's Odessa province: Romanian 1918-1940.
BUDJAK = poly([(28.2, 45.2), (28.2, 46.6), (29.6, 46.45), (30.0, 46.4), (30.5, 46.0), (29.8, 45.2)])

S_DOBRUJA = provinces("BGR", ["Dobrich", "Silistra"])

# ---------------------------------------------------------------- states

def build(states):
    """states: list of (id, name, side, target, geometry) in priority order.
    Each later state loses whatever earlier states already claimed."""
    taken = None
    out = []
    for sid, name, side, target, geom in states:
        g = make_valid(geom)
        if taken is not None:
            g = g.difference(taken)
        taken = g if taken is None else unary_union([taken, g])
        out.append(dict(id=sid, name=name, side=side, target=target, geom=g))
    return out

POL, UKR, RUS, LTU, BLR, ROU, MDA = (country(c) for c in ("POL", "UKR", "RUS", "LTU", "BLR", "ROU", "MDA"))
KALININGRAD = provinces("RUS", ["Kaliningrad"])
MEMEL = provinces("LTU", ["Klaipedos"])
VOJVODINA = provinces("SRB", ["Severno-Backi", "Zapadno-Backi", "Južno-Backi", "Severno-Banatski",
                              "Srednje-Banatski", "Južno-Banatski", "Sremski"])
AUSTRIAN_ITALY = provinces("ITA", ["Bozen", "Trento", "Gorizia", "Trieste"])
SLOVENE_LITTORAL = provinces("SVN", [
    "Bovec", "Kobarid", "Tolmin", "Kanal", "Brda", "Nova Goriška", "Šempeter-Vrtojba",
    "Miren-Kostanjevica", "Komen", "Sežana", "Hrpelje-Kozina", "Koper", "Izola", "Piran",
    "Ilirska Bistrica", "Pivka", "Postojna", "Divaca", "Ajdovščina", "Vipava", "Idrija", "Cerkno"])
HATAY = provinces("TUR", ["Hatay"])
POLAND_UKR_1923 = provinces("UKR", ["Volyn", "Rivne", "L'viv", "Ternopil'", "Ivano-Frankivs'k"])
TRANSCARPATHIA = provinces("UKR", ["Transcarpathia"])
CHERNIVTSI = provinces("UKR", ["Chernivtsi"])

E, C, N = "allied", "central", "neutral"

Y1914 = build([
    ("germany", "German Empire", C, True,
        unary_union([country("DEU"), POL.intersection(PRUSSIA_1914), KALININGRAD, MEMEL,
                     country("FRA").intersection(ALSACE_LORRAINE),
                     country("DNK").intersection(NORTH_SCHLESWIG),
                     country("BEL").intersection(EUPEN_MALMEDY)])),
    ("austria-hungary", "Austria-Hungary", C, True,
        unary_union([country("AUT", "HUN", "CZE", "SVK", "SVN", "HRV", "BIH"),
                     POL.intersection(GALICIA_1914), UKR.intersection(GALICIA_1914),
                     ROU.intersection(TRANSYLVANIA_1914), VOJVODINA, AUSTRIAN_ITALY])),
    ("russia", "Russian Empire", E, True,
        unary_union([RUS, BLR, UKR, MDA, LTU, POL, country("LVA", "EST", "FIN", "ALD"),
                     country("TUR").intersection(KARS_1914)])),
    ("ottoman", "Ottoman Empire", C, True,
        country("TUR", "SYR", "IRQ", "LBN", "ISR", "PSX", "JOR")),
    ("france", "France", E, True, country("FRA", "MCO")),
    ("uk", "United Kingdom", E, True, country("GBR", "IRL", "IMN", "GGY", "JEY")),
    ("italy", "Italy", N, True,
        unary_union([country("ITA", "SMR", "VAT"), country("GRC").intersection(DODECANESE)])),
    ("serbia", "Serbia", E, True, country("SRB", "KOS", "MKD")),
    ("belgium", "Belgium", E, True, country("BEL")),
    ("romania", "Romania", N, True, unary_union([ROU, S_DOBRUJA])),
    ("bulgaria", "Bulgaria", None, False,
        unary_union([country("BGR"), country("GRC").intersection(WESTERN_THRACE)])),
    ("greece", "Greece", None, False, country("GRC")),
    ("montenegro", "Montenegro", None, False, country("MNE")),
    ("albania", "Albania", None, False, country("ALB")),
    ("netherlands", "Netherlands", None, False, country("NLD")),
    ("luxembourg", "Luxembourg", None, False, country("LUX")),
    ("switzerland", "Switzerland", None, False, country("CHE", "LIE")),
    ("denmark", "Denmark", None, False, country("DNK")),
    ("norway", "Norway", None, False, country("NOR")),
    ("sweden", "Sweden", None, False, country("SWE")),
    ("spain", "Spain", None, False, country("ESP", "AND", "GIB")),
    ("portugal", "Portugal", None, False, country("PRT")),
    ("africa", "", None, False, country("MAR", "DZA", "TUN", "LBY", "EGY")),
    ("other", "", None, False, country("GEO", "ARM", "AZE", "IRN", "SAU", "CYP", "CYN", "ESB", "WSB", "MLT")),
])

Y1923 = build([
    ("germany", "Germany", C, True,
        unary_union([country("DEU"), POL.intersection(GERMANY_WEST_1923),
                     POL.intersection(EAST_PRUSSIA_1923).difference(DANZIG), KALININGRAD])),
    ("danzig", "Danzig", None, False, POL.intersection(DANZIG)),
    ("poland", "Poland", N, True,
        unary_union([POL, LTU.intersection(POLAND_EAST_1923), BLR.intersection(POLAND_EAST_1923),
                     POLAND_UKR_1923])),
    ("czechoslovakia", "Czechoslovakia", N, True, unary_union([country("CZE", "SVK"), TRANSCARPATHIA])),
    ("austria", "Austria", C, True, country("AUT", "LIE")),
    ("hungary", "Hungary", C, True, country("HUN")),
    ("italy", "Italy", E, True,
        unary_union([country("ITA", "SMR", "VAT"), SLOVENE_LITTORAL,
                     country("HRV").intersection(ISTRIA_1923), country("GRC").intersection(DODECANESE)])),
    ("yugoslavia", "Yugoslavia", N, True, country("SVN", "HRV", "BIH", "SRB", "KOS", "MNE", "MKD")),
    ("romania", "Romania", None, False,
        unary_union([ROU, MDA.difference(TRANSNISTRIA), UKR.intersection(BUDJAK), CHERNIVTSI, S_DOBRUJA])),
    ("soviet", "Soviet Russia", N, True, unary_union([RUS, BLR, UKR, MDA])),
    ("turkey", "Turkey", C, True, country("TUR").difference(HATAY)),
    ("france", "France", E, True, country("FRA", "MCO")),
    ("uk", "United Kingdom", E, True, country("GBR", "IMN", "GGY", "JEY")),
    ("ireland", "Irish Free State", None, False, country("IRL")),
    ("lithuania", "Lithuania", None, False, LTU),
    ("latvia", "Latvia", None, False, country("LVA")),
    ("estonia", "Estonia", None, False, country("EST")),
    ("finland", "Finland", None, False, country("FIN", "ALD")),
    ("bulgaria", "Bulgaria", None, False, country("BGR")),
    ("greece", "Greece", None, False, country("GRC")),
    ("albania", "Albania", None, False, country("ALB")),
    ("belgium", "Belgium", None, False, country("BEL")),
    ("netherlands", "Netherlands", None, False, country("NLD")),
    ("luxembourg", "Luxembourg", None, False, country("LUX")),
    ("switzerland", "Switzerland", None, False, country("CHE")),
    ("denmark", "Denmark", None, False, country("DNK")),
    ("norway", "Norway", None, False, country("NOR")),
    ("sweden", "Sweden", None, False, country("SWE")),
    ("spain", "Spain", None, False, country("ESP", "AND", "GIB")),
    ("portugal", "Portugal", None, False, country("PRT")),
    ("mandates", "", None, False, unary_union([country("SYR", "IRQ", "LBN", "ISR", "PSX", "JOR"), HATAY])),
    ("africa", "", None, False, country("MAR", "DZA", "TUN", "LBY", "EGY")),
    ("other", "", None, False, country("GEO", "ARM", "AZE", "IRN", "SAU", "CYP", "CYN", "ESB", "WSB", "MLT")),
])

# ---------------------------------------------------------------- projection + export

LONLAT_BOX = box(-30, 25, 60, 75)

def export(states, proj, view, width, tol, min_area, anchors=None, extra_lines=None):
    """proj: (lon, lat) -> (x, y) in map units, y down. view: (x0, y0, x1, y1) in map units.
    Output coordinates are scaled so the view is `width` wide."""
    x0, y0, x1, y1 = view
    k = width / (x1 - x0)
    def P(x, y, z=None):
        X, Y = proj(x, y)
        return ((X - x0) * k, (Y - y0) * k)
    W, H = width, (y1 - y0) * k
    clip = box(-2, -2, W + 2, H + 2)
    geoms, keep = [], []
    for s in states:
        g = make_valid(transform(P, s["geom"].intersection(LONLAT_BOX))).intersection(clip)
        parts = [q for q in getattr(g, "geoms", [g]) if isinstance(q, Polygon) and q.area >= min_area]
        if not parts:
            continue
        keep.append(s)
        geoms.append(MultiPolygon([Polygon(q.exterior) for q in parts]))
    simp = coverage_simplify(geoms, tol)
    regions = []
    for s, g in zip(keep, simp):
        parts = [q for q in getattr(g, "geoms", [g]) if isinstance(q, Polygon) and not q.is_empty]
        if not parts:
            continue
        rings = [[round(v) for xy in list(q.exterior.coords)[:-1] for v in xy] for q in parts]
        big = max(parts, key=lambda q: q.area)
        if anchors and s["id"] in anchors:
            ax, ay = P(*anchors[s["id"]])
        else:
            lp = polylabel(big, tolerance=1)
            ax, ay = lp.x, lp.y
        r = dict(id=s["id"], n=s["name"], p=rings, a=[round(ax), round(ay)])
        if s["side"]:
            r["f"] = s["side"]
        if s["target"]:
            r["t"] = 1
        regions.append(r)
    out = dict(w=round(W), h=round(H), regions=regions)
    if extra_lines:
        out["lines"] = {k2: [round(v, 1) for ll in pts for v in P(*ll)] for k2, pts in extra_lines.items()}
    return out, P

# Europe: Lambert conformal conic, the usual projection for maps of Europe.
lcc = Transformer.from_crs("EPSG:4326",
    "+proj=lcc +lat_1=43 +lat_2=62 +lat_0=50 +lon_0=15 +units=km", always_xy=True)
def europe_proj(lon, lat):
    x, y = lcc.transform(lon, lat)
    return x, -y
# View: Lisbon and western Ireland on the left, Crete at the bottom, central Anatolia on the right,
# Stockholm and Helsinki at the top.
EU_VIEW = (-1900, -1180, 2300, 1720)   # km, y down

# Labels for the big empires, placed where a reader expects them.
ANCH_1914 = {"russia": (30.0, 54.5), "ottoman": (32.5, 39.2), "france": (2.4, 46.8),
             "germany": (11.2, 52.2), "austria-hungary": (19.0, 47.6), "uk": (-1.8, 52.8),
             "italy": (12.6, 42.9), "serbia": (21.0, 43.7), "belgium": (4.6, 50.6),
             "romania": (25.5, 44.6)}
ANCH_1923 = {"soviet": (31.0, 54.5), "turkey": (32.5, 39.2), "france": (2.4, 46.8),
             "germany": (10.0, 51.0), "poland": (20.5, 52.4), "uk": (-1.8, 52.8),
             "italy": (12.6, 42.9), "austria": (14.6, 47.5), "hungary": (19.3, 47.0),
             "czechoslovakia": (17.8, 49.2), "yugoslavia": (18.6, 44.2)}

eu14, _ = export(Y1914, europe_proj, EU_VIEW, 1000, 1.1, 6, ANCH_1914)
eu23, _ = export(Y1923, europe_proj, EU_VIEW, 1000, 1.1, 6, ANCH_1923)

# Battle-front panels: simple local projections, one per front, drawn on the 1914 map.
def local(lon0, lat0):
    import math
    c = math.cos(math.radians(lat0))
    return lambda lon, lat: ((lon - lon0) * c * 111.32, -(lat - lat0) * 111.32)

# Western Front trench line, 1915-1917: Nieuport, Diksmuide, the Ypres salient, Armentieres,
# Neuve Chapelle, Loos, Vimy, Arras, Gommecourt, Albert (Somme), Roye, Noyon, Soissons,
# the Chemin des Dames, Reims, Champagne, the Argonne, Verdun, Les Eparges, St-Mihiel,
# Pont-a-Mousson, east of Luneville, the Vosges, Thann, the Swiss border.
WEST_LINE = [(2.75, 51.14), (2.86, 51.03), (2.98, 50.92), (2.96, 50.82), (2.88, 50.68), (2.8, 50.58),
             (2.8, 50.46), (2.8, 50.36), (2.83, 50.28), (2.66, 50.14), (2.72, 50.0), (2.85, 49.88),
             (2.75, 49.7), (2.98, 49.58), (3.3, 49.42), (3.6, 49.43), (4.05, 49.3), (4.5, 49.2),
             (4.95, 49.2), (5.38, 49.23), (5.6, 49.07), (5.55, 48.9), (6.05, 48.9), (6.7, 48.6),
             (7.0, 48.25), (7.1, 47.8), (7.15, 47.5)]
west, Pw = export(Y1914, local(4.8, 49.4), (-270, -230, 270, 250), 500, 0.6, 3,
                  extra_lines={"front": WEST_LINE})

east, Pe = export(Y1914, local(22.5, 51.5), (-430, -440, 430, 400), 500, 0.6, 3)

# Isonzo river, from its source past Bovec, Caporetto (Kobarid), Tolmin, Kanal, Gorizia and
# Gradisca to the sea. The 1915-1917 front followed the river and the Alpine crests to the west.
ISONZO = [(13.72, 46.42), (13.6, 46.35), (13.55, 46.33), (13.56, 46.25), (13.62, 46.2),
          (13.73, 46.18), (13.68, 46.12), (13.64, 46.09), (13.6, 46.0), (13.62, 45.94),
          (13.52, 45.88), (13.5, 45.82), (13.53, 45.72)]
# The 1915-1917 front stayed close to the 1914 border in the mountains and ran along the Isonzo
# in the east, so the panel shows the 1914 border and the river rather than a separate line.
italy, Pi = export(Y1914, local(12.4, 46.05), (-155, -95, 155, 105), 500, 0.5, 2,
                   extra_lines={"isonzo": ISONZO})

# Places shown on the maps, (lon, lat).
PLACES = {
    "west": {"Ypres": (2.88, 50.85), "Somme": (2.6, 49.93), "Verdun": (5.38, 49.16),
             "Marne": (3.6, 48.98), "Paris": (2.35, 48.86), "Brussels": (4.35, 50.85),
             "Arras": (2.78, 50.29), "Reims": (4.03, 49.26)},
    "east": {"Tannenberg": (20.12, 53.5), "Masurian Lakes": (21.75, 53.85), "Warsaw": (21.01, 52.23),
             "Lemberg": (24.03, 49.84), "Przemysl": (22.77, 49.78), "Gorlice": (21.16, 49.65),
             "Carpathians": (23.2, 48.75), "Berlin": (13.4, 52.52)},
    "italy": {"Caporetto": (13.58, 46.25), "Gorizia": (13.62, 45.94),
              "Trieste": (13.77, 45.65), "Trento": (11.12, 46.07), "Asiago": (11.51, 45.87),
              "Venice": (12.33, 45.44), "Piave": (12.3, 45.85)},
}
# Where each army token belongs on its panel, (lon, lat).
ZONES = {
    "west": {"bef": (2.35, 50.45),          # Artois and Flanders, west of the line at Ypres and Arras
             "french": (4.3, 48.75),         # Champagne, south of Reims and west of Verdun
             "german-west": (4.1, 50.15)},   # occupied northern France and Belgium, east of the line
    "east": {"german-east": (20.9, 54.05),   # East Prussia
             "ah-east": (22.3, 49.55),       # Galicia, north of the Carpathians
             "russian": (24.8, 52.2)},       # Russian Poland and the lands to the east
    "italy": {"italian": (12.85, 45.95),     # Friuli, west of the Isonzo
              "ah-isonzo": (14.05, 45.82),   # the Carso plateau above Trieste
              "alpenkorps": (13.85, 46.33)}, # the Tolmin bridgehead and upper Isonzo, by Caporetto
}
for key, P, data in (("west", Pw, west), ("east", Pe, east), ("italy", Pi, italy)):
    data["places"] = {n: [round(v) for v in P(*ll)] for n, ll in PLACES[key].items()}
    data["zones"] = {n: [round(v) for v in P(*ll)] for n, ll in ZONES[key].items()}
# Europe places: capitals, to help readers find their way.
EU_PLACES = {"Paris": (2.35, 48.86), "London": (-0.13, 51.5), "Berlin": (13.4, 52.52),
             "Vienna": (16.37, 48.21), "Rome": (12.5, 41.9), "Constantinople": (28.97, 41.01),
             "Petrograd": (30.3, 59.94), "Warsaw": (21.01, 52.23), "Belgrade": (20.46, 44.82),
             "Bucharest": (26.1, 44.43), "Budapest": (19.04, 47.5), "Prague": (14.42, 50.08),
             "Brussels": (4.35, 50.85), "Moscow": (37.62, 55.75), "Ankara": (32.85, 39.93)}
_, Peu = export(Y1914[:1], europe_proj, EU_VIEW, 1000, 0.9, 6)
eu_places = {n: [round(v) for v in Peu(*ll)] for n, ll in EU_PLACES.items()}

data = {"europe1914": eu14, "europe1923": eu23, "west": west, "east": east, "italy": italy,
        "places": eu_places}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w") as fh:
    fh.write("/* Generated by tools/wwi-maps/build_maps.py from Natural Earth (public domain). Do not edit by hand. */\n")
    fh.write("window.GHG_WWI_MAPS = ")
    json.dump(data, fh, separators=(",", ":"), ensure_ascii=False)
    fh.write(";\n")
print("wrote", OUT, os.path.getsize(OUT), "bytes")
for k in ("europe1914", "europe1923", "west", "east", "italy"):
    print(k, data[k]["w"], data[k]["h"], [r["id"] for r in data[k]["regions"]])
