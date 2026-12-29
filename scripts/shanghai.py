"""uv run --with osmium --with shapely python scripts/shanghai.py shanghai.osm.pbf
Source https://download.geofabrik.de/asia/china/shanghai.html (OpenStreetMap, ODbL).
Map geometry in units of 1e-5° WGS84 relative to 121°E 31°N.
"""
import sys, json, collections, osmium, re
from pathlib import Path
from shapely.geometry import box, LineString
from shapely import from_wkb
from shapely.ops import unary_union
from shapely import make_valid
import gzip

extent=box(121.340,31.125,121.601,31.335)
green, water, gold=[], [], []
roads=[]; rivers=[]; subway=[]; dining=[]; stops={}; facilities=[]
classes=['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','pedestrian','cycleway']
def coords(p):
    return [round((p[0]-121)*1e5),round((p[1]-31)*1e5)]
def packed(seq):
    flat=[]
    for p in seq:
        x=coords(p)
        if x!=flat[-2:]:flat+=x
    return flat
def inside(x,y):
    return 121.340<x<121.601 and 31.125<y<31.335
def extract(geom):
    if geom.is_empty:return []
    if hasattr(geom,'geoms'):
        return [a for g in geom.geoms for a in extract(g)]
    return [geom]
def name(t):
    return (t.get('name:zh-Hans') or t.get('name:zh') or t.get('name','')).strip()
class AreaWays(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.wkb=osmium.geom.WKBFactory()
    def node(self,n):
        x,y=n.location.lon,n.location.lat
        if not inside(x,y):return
        t=n.tags
        label=name(t)
        if not label:return
        if t.get('railway')=='station' or t.get('station')=='subway':
            label=label.split('（')[0].replace('一大会址·','')
            if label=='上海':label='上海火车站'
            if label not in stops:stops[label]=coords([x,y])
        if t.get('amenity') in ['restaurant','fast_food'] and re.search('[\u4e00-\u9fff]',label):
            dining.append([label, *coords([x,y]),t.get('cuisine',''),t.get('addr:street','')+t.get('addr:housenumber','')])
        if (t.get('shop')=='mall' or t.get('tourism')=='attraction' or t.get('amenity') in ['university','hospital']) and len(label)<=18:
            facilities.append([label,*coords([x,y])])
    def way(self,w):
        t=w.tags
        road=t.get('highway','').replace('_link','')
        river=t.get('waterway') in ['river','stream','canal']
        rail=t.get('railway')=='rail'
        if not river and not rail and road not in classes:return
        if len(w.nodes)<2 or t.get('area')=='yes' or t.get('access')=='private':return
        try:
            ll=[(n.lon,n.lat) for n in w.nodes]
        except osmium.InvalidLocationError:return
        if not any(inside(x,y) for x,y in ll):return
        for part in extract(LineString(ll).intersection(extent)):
            if part.geom_type!='LineString':continue
            pts=packed(part.coords)
            if len(pts)<4:continue
            if river:
                rivers.append([name(t),1 if t['waterway']=='river' else 0,pts])
            elif rail:
                subway.append(pts)
            else:
                one=t.get('oneway')
                direction=-1 if one=='-1' else 1 if one in ['yes','true','1'] or (not one and road=='motorway') else 0
                roads.append([classes.index(road),name(t),direction,pts])
    def area(self,a):
        t=a.tags
        if t.get('natural') in ['water','bay'] or t.get('waterway')=='riverbank' or t.get('landuse') in ['reservoir','basin']:ls=water
        elif t.get('leisure') in ['park','garden','golf_course','pitch','nature_reserve','recreation_ground'] or t.get('landuse') in ['grass','forest','meadow','village_green','recreation_ground','cemetery'] or t.get('natural') in ['wood','grassland','scrub']:ls=green
        elif t.get('amenity') in ['university','college','school','hospital'] or t.get('landuse')=='education': ls=gold
        else:return
        try:g=from_wkb(self.wkb.create_multipolygon(a))
        except Exception:return
        if not g.intersects(extent):return
        if not g.is_valid:g=make_valid(g)
        parts=extract(g.intersection(extent))
        for p in parts:
            if p.geom_type!='Polygon' or p.area<5e-8:continue
            ls.append(p.simplify(.000042))
            lab=name(t)
            if ls!=water and p.area>1e-6 and lab and len(lab)<16:
                facilities.append([lab,*coords(p.representative_point().coords[0])])
def trim(ls):
    union=unary_union(ls)
    return [packed(p.simplify(.00005).exterior.coords) for p in extract(union) if p.geom_type=='Polygon' and p.area>9e-8]
AreaWays().apply_file(sys.argv[1],locations=True,idx='flex_mem')
all_map=dict(roads=roads,green=trim(green),water=trim(water),campus=trim(gold),streams=rivers,rail=subway,metro=[[k,*v] for k,v in stops.items()])
for k,v in all_map.items():print(k,len(v))
def write(f,body):
    with gzip.open(f,'wt',compresslevel=9,encoding='utf-8') as out:json.dump(body,out,ensure_ascii=False,separators=(',',':'))
write('public/maps/shanghai.json.gz',all_map)
Path('server/data').mkdir(exist_ok=True)
write('server/data/places.json.gz',dict(foods=dining,places=list({r[0]:r for r in facilities}.values())))
print(len(facilities),len(dining))
