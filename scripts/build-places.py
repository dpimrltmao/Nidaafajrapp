"""Build offline search shards from GeoNames cities1000.zip, countryInfo.txt and admin1CodesASCII.txt."""
from pathlib import Path
from zipfile import ZipFile
from collections import defaultdict
import io
import re
import sys
import unicodedata

def lookup(path, field):
    rows = (line.split('\t') for line in Path(path).read_text().splitlines() if line and not line.startswith('#'))
    return {row[0]: row[field] for row in rows}

def initial(name):
    normalized = unicodedata.normalize("NFKD", name.lower())
    return re.sub(r'[^a-z0-9]', '', normalized)[:1] or 'other'

countries = lookup(sys.argv[2], 4)
regions = lookup(sys.argv[3], 1)
shards = defaultdict(list)
with ZipFile(sys.argv[1]) as archive, archive.open('cities1000.txt') as data:
    for line in io.TextIOWrapper(data, encoding='utf8'):
        row = line.split('\t')
        ident, name, ascii_name, _, lat, lon = row[:6]
        code, state, zone = row[8], row[10], row[17]
        if code not in countries or '/' not in zone or abs(float(lat)) > 90 or abs(float(lon)) > 180:
            continue
        region = regions.get(code + '.' + state, state)
        text = '\t'.join((ident, name, ascii_name if name != ascii_name else '', code, countries[code],
                          state, region, lat, lon, zone))
        for key in {initial(ascii_name), initial(name)}:
            shards[key].append((-int(row[14]), text))

dest = Path('public/places')
dest.mkdir(exist_ok=True)
for key, rows in shards.items():
    (dest / (key + '.tsv')).write_text(''.join(text + '\n' for _, text in sorted(rows)))
