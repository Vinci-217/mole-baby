"""Build a private reference shelf from the project's own files. No network or SWF execution."""
import argparse
from collections import defaultdict
import base64
import hashlib
import json
from pathlib import Path
import re
import struct
import subprocess
import tempfile

from PIL import Image

from library import REPO, VAULT, REVISION, decode_swf, save_json

ART = REPO / 'public/assets/original'
REF = REPO / 'research/references'
OUT = VAULT / 'ui-review'
STATES = ('1_up', '2_over', '3_down', '4_hittest')


def load(path):
    return json.loads(path.read_text(encoding='utf8'))


def relative(path):
    return path.relative_to(REPO).as_posix()


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def receipts():
    sources = {}

    def register(path, receipt, expected, origin):
        if digest(path) != expected:
            raise ValueError(f'Check {relative(path)} against {relative(receipt)}')
        sources[path] = dict(receipt=relative(receipt), origin=origin)

    manifest = ART / 'official/manifest.json'
    for clip in load(manifest)['clips']:
        register(ART / 'official/files' / clip['path'], manifest, clip['sha256'], clip['path'])
    for name, group in [('message-board','files'), ('restaurant','sources'),
                        ('original-flight','files'), ('uploaded-lamu-actions','files')]:
        directory = REF / name
        receipt = directory / 'sources.json'
        for item in load(receipt)[group]:
            path = directory / ('raw' if name == 'restaurant' else '') / item['file']
            register(path, receipt, item['sha256'], item.get('url') or item['archivePath'])
    receipt = REF / 'uploaded-lamu-actions/icons/sources.json'
    for item in load(receipt):
        if 'sha256' in item:
            register(receipt.parent / (item['id']+'.swf'), receipt, item['sha256'], item['url'])
    receipt = REF / 'color-mixing/fetch-receipt.json'
    for item in load(receipt):
        if item['validSwf']:
            register(receipt.parent / 'colorEditor.swf', receipt, item['sha256'], item['url'])
    receipt = ART / 'house-upgrade-sources.json'
    for key, filename in [('scene','Map_10362.swf'), ('board','drawing-board-160541.swf')]:
        item = load(receipt)[key]
        register(REF / 'house-upgrade' / filename, receipt, item['sha256'], item['url'])
    receipt = REF / 'original-element-skills/source-receipt.json'
    for item in load(receipt)['assets']:
        if 'sha256' in item:
            for path in receipt.parent.rglob(f"{item['id']}.swf"):
                register(path, receipt, item['sha256'], item['url'])
    return sources


def scan():
    sources = receipts()
    # Compare only catalogue metadata. A shared object hash is not evidence of origin.
    objects = defaultdict(list)
    tree = OUT / 'remote-tree.json'
    if tree.exists():
        meta = load(tree)
        if meta['truncated'] or meta['sha'] != REVISION:
            raise ValueError('Wrong or incomplete archive tree')
        for item in meta['tree']:
            if item['type'] == 'blob':
                objects[item['sha']].append(item['path'])
    for folder in [ART, REF]:
        for path in sorted(folder.rglob('*.swf')):
            data = path.read_bytes()
            info = decode_swf(data)
            tags = info['tagCounts']
            obj = hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()
            yield dict(path=relative(path), sha256=hashlib.sha256(data).hexdigest(),
                       archiveMatches=objects.get(obj, []) if objects else None,
                       buttons=tags.get(7,0)+tags.get(34,0), frames=info['frames'],
                       **sources.get(path, dict(receipt=None, origin=None)))


def render(sources, jar):
    # Isolate each original by hash. Never overwrite the original or write into public/.
    cache = OUT / 'buttons'
    cache.mkdir(parents=True, exist_ok=True)
    seen = {}
    for source in sources:
        if not source['buttons']:
            continue
        key = source['sha256']
        if key in seen:
            seen[key]['aliases'].append(source['path'])
            continue
        directory = cache / key
        if not directory.exists():
            if not jar:
                raise ValueError('Missing cached reference. Supply --ffdec /path/to/ffdec.jar')
            with tempfile.TemporaryDirectory(dir=cache) as tmp:
                dest = Path(tmp) / 'frames'
                subprocess.run(['java', '-Djava.awt.headless=true', '-jar', str(jar.resolve()),
                                '-zoom', '2', '-export', 'button', str(dest), str(REPO / source['path'])],
                               stdout=subprocess.DEVNULL, check=True, timeout=120)
                inspect(dest, source['buttons'])
                dest.rename(directory)
        rows = inspect(directory, source['buttons'])
        seen[key] = dict(source=source, aliases=[], entries=rows)
    return list(seen.values())


def inspect(directory, expected):
    rows = []
    for folder in sorted(directory.glob('DefineButton*')):
        cid = int(re.match(r'DefineButton2?_(\d+)',folder.name).group(1))
        states = {}
        for state in STATES:
            path = folder / (state+'.png')
            states[state] = image_info(path)
            with Image.open(path) as image:
                image.load()
                states[state]["bounds"] = image.getbbox()
        rows.append(dict(id=cid, states=states))
    if len(rows) != expected:
        raise ValueError(f'{directory} has {len(rows)} buttons, expected {expected}')
    return sorted(rows, key=lambda x:x['id'])


def image_info(path, expected=None):
    data = path.read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    if expected and sha != expected:
        raise ValueError(f'Source receipt mismatch for {relative(path)}')
    if not data.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError(f'Not PNG: {path}')
    return dict(path=relative(path), sha256=sha, size=struct.unpack('>II',data[16:24]))


def existing_images():
    """Check project PNGs against the original receipts, preserving unresolved rows."""
    manifest = ART / 'ui/manifest.json'
    for row in load(manifest):
        yield dict(category='面板', name=row['file'], origin=row['swf'], id=row['characterId'],
                   state=row.get('state'), scale=row.get('scale'), method=row['kind'],
                   receipt=relative(manifest), verified=True,
                   **image_info(manifest.parent / row['file'], row['sha256']))
    manifest = ART / 'room-icons/sources.json'
    room = load(manifest)
    for row in room['files'] + room['houseIcons']:
        yield dict(category='小屋', name=row['file'], origin=row['source'], id=row['characterId'],
                   method=row['kind'], scale=row.get('zoom'), receipt=relative(manifest), verified=True,
                   **image_info(manifest.parent / row['file'], row['sha256']))
    items = ART / 'items/sources.json'
    icons = REF / 'uploaded-lamu-actions/icons/sources.json'
    receipts_by_id = {x['ID']:(items,x['Name'],x['source_url'],x['png_sha256'])
                      for x in load(items)['items']}
    receipts_by_id.update({x['id']:(icons,x['name'],x['url'],x['pngSha256'])
                           for x in load(icons) if 'pngSha256' in x})
    for path in sorted(items.parent.glob('*.png')):
        manifest,name,origin,expected = receipts_by_id.get(path.stem, (None,path.stem,None,None))
        yield dict(category='道具', name=name, id=path.stem, origin=origin,
                   receipt=relative(manifest) if manifest else None, verified=expected is not None,
                   **image_info(path, expected))


def build_gallery(groups, images):
    def uri(info):
        raw = (REPO / info['path']).read_bytes()
        return 'data:image/png;base64,' + base64.b64encode(raw).decode('ascii')

    rows = []
    for group in groups:
        source = group['source']
        for entry in group['entries']:
            states = entry['states']
            title = Path(source['path']).stem
            name = LABELS.get(title, {}).get(entry['id'], '')
            rows.append(dict(category='按钮', name=title, label=name, id=entry['id'],
                             origin=source['origin'], receipt=source['receipt'],
                             path=source['path'], sha256=source['sha256'],
                             archiveMatches=source['archiveMatches'],
                             empty=not states['1_up']['bounds'], pictures=[uri(states[s]) for s in STATES]))
    for item in images:
        rows.append(dict(**item, pictures=[uri(item)]))
    page = Path(__file__).with_name('ui-review.html').read_text(encoding='utf8')
    data = json.dumps(rows, ensure_ascii=False).replace('<', r'\u003c')
    (OUT / 'index.html').write_text(page.replace('/*ROWS*/',data), encoding='utf8')


# Names read from the original hover artwork. No inferred names for unlabeled controls.
LABELS = {
    'lahmClassRoom': {118:'开始上课', 125:'随便逛逛', 129:'联系建筑队', 133:'教学回忆',
                      137:'教学档案', 142:'自己教室', 152:'联谊'},
    'restaurant': {468:'菜谱', 482:'逛逛', 491:'摩尔餐厅手册', 496:'餐厅活动',
                   592:'雇员信息', 600:'我的餐厅'}
}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ffdec',type=Path)
    options = parser.parse_args()
    sources = list(scan())
    save_json(OUT/'scan.json', sources)
    print(len(sources), 'files,',sum(x['buttons'] for x in sources),'button tags', flush=True)
    groups = render(sources, options.ffdec)
    save_json(OUT/'buttons.json',groups)
    print(len(groups), 'sources,', sum(len(g['entries']) for g in groups), 'buttons')
    images = list(existing_images())
    save_json(OUT/'images.json', dict(archiveRevision=REVISION, images=images))
    build_gallery(groups, images)
    print(len(images), 'existing images,', sum(x['verified'] for x in images), 'verified')
