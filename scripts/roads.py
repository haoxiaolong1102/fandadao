"""Enrich the city basemaps with routable streets and better restaurant details.

Run from the project root with the regional .osm.pbf file(s) from Geofabrik.
uv run --with osmium python scripts/roads.py /path/to/beijing-latest.osm.pbf
Only source files passed on the command line are processed.
"""
import gzip
import json
import math
from pathlib import Path
import re
import subprocess
import sys
import osmium


REGIONS = {
    'beijing': ['北京'], 'jiangsu': ['南京', '苏州'], 'guangdong': ['广州', '深圳'],
    'zhejiang': ['杭州'], 'chongqing': ['重庆'], 'sichuan': ['成都'],
    'hubei': ['武汉'], 'hunan': ['长沙'], 'shaanxi': ['西安'],
}
TYPES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified',
         'residential', 'living_street', 'pedestrian', 'cycleway']
CITIES = json.loads(subprocess.check_output([
    'node', '--import', 'tsx', '--input-type=module', '-e',
    "import {cities} from './shared/cities.ts';console.log(JSON.stringify(cities))",
]))
POIS = Path('server/data/cities.json.gz')


def unpack(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def save(path, value):
    raw = json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()
    tmp = path.with_suffix('.tmp')
    tmp.write_bytes(gzip.compress(raw, mtime=0))
    tmp.replace(path)


def name(tags):
    return (tags.get('name:zh-Hans') or tags.get('name:zh') or tags.get('name', '')).strip()


def encode(x, y):
    return round((x - 121) * 100000), round((y - 31) * 100000)


class Excerpt:
    def __init__(self, city):
        self.city = city
        self.x = city['center']['lng']
        self.y = city['center']['lat']
        self.dx = 13.5 / (111.32 * math.cos(math.radians(self.y)))
        self.dy = 11.6 / 111.2
        self.roads = []
        self.restaurants = {}
        self.landmarks = {}
        self.stations = {}

    def inside(self, x, y):
        return abs(self.x - x) <= self.dx and abs(self.y - y) <= self.dy

    def poi(self, x, y, tags):
        label = name(tags)
        if not label or not re.search('[\u4e00-\u9fff]', label):
            return
        coord = encode(x, y)
        if tags.get('amenity') in ['restaurant', 'fast_food']:
            if tags.get('access') in ['private', 'no']:
                return
            address = tags.get('addr:street', '') + tags.get('addr:housenumber', '')
            self.restaurants[coord] = [label[:80], *coord, tags.get('cuisine', ''), address[:120]]
        elif tags.get('railway') == 'station' or tags.get('station') == 'subway':
            self.stations[label.split('（')[0]] = coord
        elif (tags.get('shop') == 'mall' or tags.get('tourism') in ['museum', 'attraction'] or
              tags.get('amenity') in ['university', 'hospital'] or tags.get('leisure') in ['park', 'stadium']):
            if len(label) <= 22:
                self.landmarks[label] = coord

    def road(self, way, kind):
        tags = way.tags
        if tags.get('access') in ['private', 'no'] or tags.get('area') == 'yes':
            return
        if tags.get('motor_vehicle') == 'no' and kind not in ['motorway', 'trunk', 'cycleway']:
            kind = 'pedestrian'
        one = tags.get('oneway')
        implicit = not one and (kind == 'motorway' or tags.get('junction') == 'roundabout')
        direction = -1 if one == '-1' else 1 if one in ['yes', 'true', '1'] or implicit else 0
        pts = []
        for n in way.nodes:
            coord = encode(n.lon, n.lat)
            if tuple(pts[-2:]) != coord:
                pts.extend(coord)
        if len(pts) >= 4:
            self.roads.append([TYPES.index(kind), name(tags), direction, pts])

    def write(self, pois):
        city = self.city['name']
        if len(self.roads) < 1500 or len(self.restaurants) < 30:
            raise ValueError(f'Incomplete regional data for {city}')
        path = Path('public/maps/' + self.city['adcode'] + '.json.gz')
        data = unpack(path)
        data.pop('roadNames', None)
        data['roads'] = self.roads
        data['metro'] = [[key, *pos] for key, pos in self.stations.items()]
        save(path, data)
        pois[city] = {
            'foods': list(self.restaurants.values()),
            'places': [[key, *pos] for key, pos in self.landmarks.items()],
        }
        print(city, len(self.roads), 'ways', len(self.restaurants), 'restaurants',
              len(self.stations), 'stations', len(self.landmarks), 'landmarks', flush=True)


def process(source):
    region = source.name.split('-')[0].split('.')[0]
    targets = [Excerpt(city) for city in CITIES if city['name'] in REGIONS[region]]
    reader = osmium.FileProcessor(str(source)).with_locations('flex_mem')
    reader.with_filter(osmium.filter.KeyFilter(
        'highway', 'amenity', 'station', 'railway', 'shop', 'tourism', 'leisure'))
    for obj in reader:
        if obj.is_node():
            x, y = obj.location.lon, obj.location.lat
            for area in targets:
                if area.inside(x, y):
                    area.poi(x, y, obj.tags)
        elif obj.is_way() and len(obj.nodes) >= 2:
            try:
                first = obj.nodes[0]
                x, y = first.lon, first.lat
                for area in targets:
                    if not area.inside(x, y):
                        continue
                    kind = obj.tags.get('highway', '').removesuffix('_link')
                    if kind in TYPES:
                        area.road(obj, kind)
                    elif obj.is_closed() and name(obj.tags):
                        # Use the footprint's average for named facilities with no POI node.
                        pts = [(n.lon, n.lat) for n in obj.nodes][:-1]
                        center = [sum(v) / len(v) for v in zip(*pts)]
                        area.poi(*center, obj.tags)
            except osmium.InvalidLocationError:
                continue
    pois = unpack(POIS)
    for target in targets:
        target.write(pois)
    save(POIS, pois)


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    for arg in sys.argv[1:]:
        process(Path(arg))
