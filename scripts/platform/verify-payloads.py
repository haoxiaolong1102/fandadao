"""Cross-check the shipped clients against a fresh build on the Mac release host."""
from contextlib import contextmanager
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory
from subprocess import run, DEVNULL
from zipfile import ZipFile
import argparse
import json
import plistlib


def require(value, message):
    if not value:
        raise ValueError(message)


def checksum(source):
    h = sha256()
    with source as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def tree(path):
    files = {}
    for entry in path.rglob('*'):
        if not entry.is_file() or entry.name == '.DS_Store':
            continue
        require(not entry.is_symlink(), f'Unexpected symlink {entry}')
        files[entry.relative_to(path).as_posix()] = checksum(entry.open('rb'))
    return files


def compare(label, expected, actual):
    diff = [k for k in set(expected) | set(actual) if actual.get(k) != expected.get(k)]
    require(not diff, f'{label} changed, missing or unexpected: {sorted(diff)[:10]}')
    print(f'PASS {label} · {len(expected)} files match the fresh build')


def mobile(archive, prefix, required):
    with ZipFile(archive) as z:
        names = z.namelist()
        require(len(names) == len(set(names)), f'Duplicate in {archive.name}')
        require(z.testzip() is None and set(required) <= set(names), f'Incomplete {archive.name}')
        return {n[len(prefix):]: checksum(z.open(n))
                for n in names if n.startswith(prefix) and not n.endswith('/')}


@contextmanager
def mounted(dmg):
    with TemporaryDirectory(prefix='check-fandadao-dmg-') as tmp:
        run(['hdiutil', 'attach', '-quiet', '-readonly', '-nobrowse',
             '-mountpoint', tmp, str(dmg)], check=True)
        try:
            yield Path(tmp) / '饭搭岛.app'
        finally:
            run(['hdiutil', 'detach', '-quiet', tmp], check=True)


def verify():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--packages', type=Path, default=Path('output/packages'))
    parser.add_argument('--write-manifest', action='store_true',
                        help='After building all four packages, record new digests only if checks pass')
    args = parser.parse_args()
    version = json.loads(Path('package.json').read_text())['version']
    names = ['Android.apk', 'Windows-x64.exe', 'iOS-Xcode.zip', 'macOS-universal.dmg']
    files = {fmt: args.packages / f'Fandadao-{version}-{fmt}' for fmt in names}
    manifest = args.packages / 'SHA256SUMS.txt'
    sums = [checksum(file.open('rb')) + '  ' + file.name for file in files.values()]
    if not args.write_manifest:
        require(sorted(manifest.read_text().splitlines()) == sorted(sums), 'Package digest mismatch')
        print('PASS Four package digests · ' + version)

    runtime = Path('tmp/release/runtime')
    web = tree(Path('dist'))
    require(len([k for k in web if k.startswith('maps/') and k.endswith('.json.gz')]) == 12,
            'Build missing city data. Run npm run bundle first')
    require({'sw.js', 'index.html', 'manifest.webmanifest'} <= set(web), 'PWA incomplete')
    compare('Bundled web assets', web, tree(runtime / 'www'))
    compare('Android APK', web, mobile(files['Android.apk'], 'assets/www/',
                                        ['classes.dex', 'AndroidManifest.xml']))
    ios = files['iOS-Xcode.zip']
    compare('iOS Xcode project', web, mobile(ios, 'Fandadao/Resources/www/',
            ['Fandadao/Fandadao.xcodeproj/project.pbxproj', 'Fandadao/Sources/App.swift',
             'Fandadao/Sources/DineWeb.swift']))
    with ZipFile(ios) as z:
        for name in ['App.swift', 'DineWeb.swift']:
            src = Path('platform/apple', 'iOS' if name == 'App.swift' else 'Shared', name)
            require(z.read('Fandadao/Sources/' + name) == src.read_bytes(), 'iOS source changed')
    print('PASS iOS Swift sources match')
    desktop = tree(runtime)
    require({'desktop.cjs', 'start.cjs', 'data/cities.json.gz', 'data/places.json.gz'} <= set(desktop),
            'Desktop runtime incomplete')
    with TemporaryDirectory(prefix='check-fandadao-win-') as tmp:
        run(['7zz', 'x', '-y', str(files['Windows-x64.exe']), '-o'+tmp],
            check=True, stdout=DEVNULL)
        root = Path(tmp)
        require(all((root / f).is_file() for f in ('node.exe', 'Fandadao.exe')), 'Missing Windows binary')
        actual = {k: h for k, h in tree(root).items() if k in desktop or k.startswith(('www/', 'data/'))}
        compare('Windows x64 runtime', desktop, actual)
    with mounted(files['macOS-universal.dmg']) as app:
        run(['codesign','--verify','--deep','--strict',str(app)], check=True)
        info = plistlib.loads((app / 'Contents/Info.plist').read_bytes())
        require(info['CFBundleShortVersionString'] == version, 'Mac version mismatch')
        compare('macOS DMG runtime', desktop, tree(app / 'Contents/Resources/runtime'))

    if args.write_manifest:
        manifest.write_text('\n'.join(sums) + '\n')
        print('Recorded four verified package digests · ' + version)


if __name__ == '__main__':
    verify()
