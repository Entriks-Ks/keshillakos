"""
Builds the realistic Kosovo relief used by the experts map (frontend/src/components/map).

Inputs
  kosovo-height.png  204 x 232 grey heightmap in the map's SVG space (612 x 696 units, 3 units per pixel, north up),
                     value v -> elevation 200 + 10 * v metres. Sampled from AWS Terrain Tiles (Terrarium, zoom 9;
                     SRTM and other public sources, https://registry.opendata.aws/terrain-tiles/) with the same Web
                     Mercator fit as src/data/kosovoCityPoints.ts: lon 19.96..21.83, lat 41.81..43.21.
  Natural Earth 10m rivers (public domain) for the Sitnica, White Drin, Drin and Morava, burned into the DEM so the
  flat Kosovo plain drains the right way; the rest of the river network comes from D8 flow accumulation.
Usage (from frontend/, with the Natural Earth GeoJSON files in a folder of your choice)
  python3 scripts/build-kosovo-terrain.py public/map/kosovo-height.png src/data/kosovoRegions.ts <natural-earth-dir> <out-dir>
  Requires numpy, pillow and shapely. Copy kosovo-relief.webp to public/map/ and the outline into src/data/kosovoOutline.ts.
Outputs
  kosovo-relief.webp  1224 x 1392 colour texture: elevation tints, hillshade, rivers and lakes.
  outline             Kosovo's outer border in SVG units, for the walls of the 3D block.
"""
import json, math, re, heapq, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from shapely.geometry import Polygon
from shapely.ops import unary_union

HEIGHT_PNG, REGIONS_TS, NE_DIR, OUT_DIR = sys.argv[1:5]
GW, GH, CELL = 204, 232, 3
W, E, N, S = 19.96, 21.83, 43.21, 41.81
SCALE = 2  # texture pixels per SVG unit
TW, TH = 612 * SCALE, 696 * SCALE

h = np.asarray(Image.open(HEIGHT_PNG).convert('L')).astype(float) * 10 + 200
merc = lambda lat: math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
def svg(lon, lat): return ((lon - W) / (E - W) * 612, (merc(N) - merc(lat)) / (merc(N) - merc(S)) * 696.3)

# ---- rivers ------------------------------------------------------------------------------------------------
lines, lakes = [], []
for f, names in [('ne_10m_rivers_europe', {'Sitnica', 'Beli Drim'}), ('ne_10m_rivers_lake_centerlines', {'Drin', 'Morava'})]:
    for ft in json.load(open(f'{NE_DIR}/{f}.geojson'))['features']:
        g = ft['geometry']
        if ft['properties'].get('name') in names and g:
            for part in (g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]):
                lines.append([svg(*c[:2]) for c in part])
# Natural Earth has no Sitnica through the Kosovo plain; add its course through the towns it passes
# (approximate: south of Lipjan, Fushë Kosovë/Obiliq, Vushtrri, into the Ibar at Mitrovica).
lines.append([svg(lon, lat) for lat, lon in [(42.43, 21.12), (42.52, 21.11), (42.6, 21.11), (42.66, 21.08),
                                             (42.72, 21.04), (42.8, 20.98), (42.86, 20.92), (42.885, 20.875)]])
for ft in json.load(open(f'{NE_DIR}/ne_10m_lakes_europe.geojson'))['features']:
    g = ft['geometry']
    if g and g['type'] == 'Polygon' and any(W <= c[0] <= E and S <= c[1] <= N for c in g['coordinates'][0]):
        lakes.append([svg(*c[:2]) for c in g['coordinates'][0]])

burn = Image.new('L', (GW, GH), 0)
ImageDraw.Draw(burn).line
for l in lines: ImageDraw.Draw(burn).line([(x / CELL, y / CELL) for x, y in l], fill=255, width=1)
z = h - 40 * (np.asarray(burn) > 0)
filled, seen, pq = z.copy(), np.zeros_like(z, bool), []
for y in range(GH):
    for x in range(GW):
        if y in (0, GH - 1) or x in (0, GW - 1): heapq.heappush(pq, (z[y, x], y, x)); seen[y, x] = True
N8 = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
while pq:
    v, y, x = heapq.heappop(pq)
    for dy, dx in N8:
        ny, nx = y + dy, x + dx
        if 0 <= ny < GH and 0 <= nx < GW and not seen[ny, nx]:
            seen[ny, nx] = True; filled[ny, nx] = max(z[ny, nx], v + 1e-2); heapq.heappush(pq, (filled[ny, nx], ny, nx))
rec = -np.ones(GH * GW, int)
for y in range(GH):
    for x in range(GW):
        best, bi = 0, -1
        for dy, dx in N8:
            ny, nx = y + dy, x + dx
            if 0 <= ny < GH and 0 <= nx < GW:
                s = (filled[y, x] - filled[ny, nx]) / (1.414 if dy and dx else 1)
                if s > best: best, bi = s, ny * GW + nx
        rec[y * GW + x] = bi
acc = np.ones(GH * GW)
for i in np.argsort(-filled, axis=None):
    if rec[i] >= 0: acc[rec[i]] += acc[i]

# ---- colour --------------------------------------------------------------------------------------------------
hi = np.asarray(Image.fromarray(h.astype(np.float32), 'F').resize((TW, TH), Image.BICUBIC)).astype(float)
stops = [(200, (178, 190, 128)), (450, (160, 183, 112)), (700, (126, 160, 92)), (950, (95, 136, 74)),
         (1250, (82, 118, 66)), (1550, (110, 122, 78)), (1850, (146, 136, 104)), (2150, (170, 160, 142)),
         (2400, (206, 202, 194)), (2700, (244, 243, 240))]
xs = np.array([s[0] for s in stops]); cs = np.array([s[1] for s in stops], float)
color = np.stack([np.interp(hi, xs, cs[:, k]) for k in range(3)], axis=-1)
# hillshade (sun from the north-west), metres per texture pixel ~ 125 m
px = 250 / SCALE
gy, gx = np.gradient(hi, px)
az, alt = math.radians(315), math.radians(42)
slope = np.arctan(2.2 * np.hypot(gx, gy)); aspect = np.arctan2(-gx, gy)
shade = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect)
shade = np.clip(shade, 0, 1)
color *= (0.62 + 0.55 * shade)[..., None]
img = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8), 'RGB')

# rivers and lakes, drawn at 2x and filtered down for smooth edges
big = img.resize((TW * 2, TH * 2), Image.BICUBIC)
d = ImageDraw.Draw(big)
water = (62, 128, 196)
T = 140
k = SCALE * 2
burned = np.asarray(burn.filter(ImageFilter.MaxFilter(5))) > 0
# Local relief: in the flat plains D8 routing draws straight artificial lines, so there only the burned
# Natural Earth rivers are drawn.
from numpy.lib.stride_tricks import sliding_window_view
win = sliding_window_view(np.pad(h, 3, mode='edge'), (7, 7))
relief = win.max(axis=(2, 3)) - win.min(axis=(2, 3))
keep = (acc.reshape(GH, GW) >= T) & ~burned & (relief >= 45)

def chaikin(pts, n=2):
    for _ in range(n):
        if len(pts) < 3: return pts
        out = [pts[0]]
        for (x1, y1, a1), (x2, y2, a2) in zip(pts, pts[1:]):
            out += [(.75 * x1 + .25 * x2, .75 * y1 + .25 * y2, a1), (.25 * x1 + .75 * x2, .25 * y1 + .75 * y2, a2)]
        out.append(pts[-1]); pts = out
    return pts

flat = keep.ravel()
has_up = np.zeros(GH * GW, bool)
for i in range(GH * GW):
    if flat[i] and rec[i] >= 0 and flat[rec[i]]: has_up[rec[i]] = True
visited = np.zeros(GH * GW, bool)
for head in np.flatnonzero(flat & ~has_up):
    chain, i = [], head
    while i >= 0 and flat[i]:
        y, x = divmod(i, GW)
        chain.append(((x + .5) * CELL * k, (y + .5) * CELL * k, acc[i]))
        if visited[i]: break
        visited[i] = True
        i = rec[i]
    pts = chaikin(chain)
    for (x1, y1, a), (x2, y2, _) in zip(pts, pts[1:]):
        w = max(2, round(1.4 + 1.5 * math.log(a / T)))
        d.line([(x1, y1), (x2, y2)], fill=water, width=w)
        d.ellipse([(x1 - w / 2, y1 - w / 2), (x1 + w / 2, y1 + w / 2)], fill=water)
for l in lines:
    pts = chaikin([(x * SCALE * 2, y * SCALE * 2, 0) for x, y in l], 3)
    d.line([(x, y) for x, y, _ in pts], fill=water, width=7, joint='curve')
for lake in lakes: d.polygon([(x * SCALE * 2, y * SCALE * 2) for x, y in lake], fill=water)
img = big.resize((TW, TH), Image.LANCZOS)
img.save(f'{OUT_DIR}/kosovo-relief.webp', 'WEBP', quality=86, method=6)

# ---- outline -------------------------------------------------------------------------------------------------
polys = []
for m in re.finditer(r"path: '([^']+)'", open(REGIONS_TS).read()):
    pts = [tuple(map(float, n.split(','))) for n in re.findall(r'[-\d.]+,[-\d.]+', m.group(1))]
    polys.append(Polygon(pts).buffer(0))
union = unary_union(polys).buffer(0.6).buffer(-0.6)
outer = max(union.geoms, key=lambda g: g.area) if union.geom_type == 'MultiPolygon' else union
ring = outer.exterior.simplify(0.35)
pts = list(ring.coords)[:-1]
json.dump([[round(x, 1), round(y, 1)] for x, y in pts], open(f'{OUT_DIR}/outline.json', 'w'))
print('outline points', len(pts))
