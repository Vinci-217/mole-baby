#!/usr/bin/env python3
"""Rasterize confirmed furniture states at the original frame rate."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import math
from pathlib import Path
import re
import subprocess
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
VAULT = ROOT / 'local-assets'
OUT = ROOT / 'public/assets/original/furniture-actions'
CARE_OUT = VAULT / 'research/room-furniture-bath-2026-12-02/care-frames'
RECEIPT = ROOT / 'research/original-furniture-import.json'
SHOP_CATALOG = ROOT / 'public/assets/original/furniture/pet-shop-catalog.json'
SHOP_SOURCE = VAULT / 'research/room-furniture-client-2026-12-02/raw/resource/map/21.swf'
SHOP_SHA256 = 'f383c13870eed209c729556d40910e71cfe4d61c8ae034e7da9c640f97c27f43'
BATH_SOURCE = ROOT / 'public/assets/original/official/files/resource/NPC/lamubone.swf'
BATH_SHA256 = '01abf65f3e8db098068a830268bd7a7cefefc1edc93a44565788783d23f8a0cf'
BATH_ID = 'ram-bath'
# wash container, body and tub overlay from each original growth stage.
BATH_CLIPS = {
    'middle': (1112, 1052, 1048),
    'junior': (316, 240, 223),
    'senior': (1632, 1584, 1583),
    'classic': (1906, 1865, 1905),
}
# Original front overlays carry the entire temporary prop lifetime.
BATH_OVERLAYS = {'junior': 315, 'middle': 1111, 'senior': 1631, 'classic': 1905}
# Width of the same body fill in the host's standing reference, in its 100-wide canvas.
BATH_BODY_WIDTH = {'junior': 42, 'middle': 47, 'senior': 44, 'classic': 45}
BATH_PROP_FRAME = 188

# The source starts with a hidden pet and holds the selected facing on state 2.
# Shape IDs are the original white/gray body fills below pet.petBody.
ITEMS = {
    '160202': ('跳舞', 43, 29, (12, 16, 18, 20, 22, 24, 26), 0),
    '160203': ('跑步', 41, 31, (13, 16, 19, 22, 25, 28), 0),
    '160206': ('荡秋千', 27, 21, (13,), 1),
    '160208': ('蹦床', 42, 29, (14, 23, 24, 25, 26, 27, 28), 0),
    '160229': ('在小窝休息', 23, 12, (8,), 0),
    '160773': ('在城堡小窝休息', 33, 22, (18,), 0),
    '160840': ('在南瓜猫车里休息', 28, 19, (15,), 0),
    '160889': ('在花骨朵床上休息', 17, 8, (4,), 0),
    # Empty body masks denote furniture-only source animation.
    # BasicGood plays both embedded characters without binding the owner's Ram.
    '1220317': ('看看拉姆野餐', 87, 49, (), 0),
    '160371': ('看看泡沫浴缸', 29, 20, (), 0),
    '160373': ('玩弹跳盒', 53, 27, (), 0),
    '160723': ('看看摇摇床', 32, 31, (), 0),
    '161209': ('看小球蹦跳', 15, 14, (), 0),
    '161431': ('玩泡泡机', 29, 26, (), 0),
    '160037': ('看彩虹喷泉', 22, 21, (), 0),
    '160058': ('看西瓜喷泉', 13, 11, (), 0),
    '160085': ('看看拉姆花坛', 26, 23, (), 0),
    '160184': ('看鱼游泳', 10, 9, (), 0),
    '160225': ('看看粉色钢琴', 77, 76, (), 0),
    '160237': ('摇摇木马', 8, 7, (), 0),
    '160265': ('玩五彩泡泡', 19, 16, (), 0),
    '160282': ('看旋转彩灯', 14, 9, (), 0),
    '160418': ('转动小陀螺', 18, 8, (), 0),
    '160508': ('看浴缸冒泡', 28, 26, (), 0),
    '160545': ('看跳跳猫', 26, 25, (), 0),
    '160763': ('看篮球练习', 40, 39, (), 0),
    '160765': ('看拉环', 59, 35, (), 0),
    '161076': ('看看鲸鱼缸', 12, 9, (), 0),
    '161384': ('拨动樱花风铃', 25, 24, (), 0),
    '1220013': ('拨动蘑菇风车', 9, 8, (), 0),
    '1220022': ('玩糖果跳跳机', 31, 30, (), 0),
    '1220079': ('看跷跷板', 36, 35, (), 0),
    '1220140': ('开彩虹制造器', 30, 29, (), 0),
    '1220143': ('看拉姆摩天轮', 42, 41, (), 0),
    '1220198': ('看花朵喷泉', 19, 18, (), 0),
    # Home BasicGood clicks advance these garden pieces to state 2.
    '1220007': ('摇摇水井', 24, 23, (), 0),
    '1220009': ('看看彩蛋鸟巢', 40, 39, (), 0),
    '1220020': ('逗逗小鸭', 33, 32, (), 0),
    '1220091': ('看看魔法水池', 15, 14, (), 0),
    '1220092': ('看看魔法漏斗', 23, 21, (), 0),
    '1220130': ('放拉姆花炮', 34, 33, (), 0),
    '1220173': ('摇摇兔子秋千', 13, 12, (), 0),
    '1220183': ('看看天使猫投篮', 26, 25, (), 0),
    '1220199': ('看看龟龟海洋球', 55, 54, (), 0),
    '1220201': ('开爆米花机', 34, 33, (), 0),
    '1220223': ('转转西瓜游乐杯', 35, 34, (), 0),
    '1220320': ('拨动纸风车', 14, 13, (), 0),
    '1220322': ('转转幸福摩天轮', 38, 37, (), 0),
    '1220394': ('摇摇月神秋千', 11, 10, (), 0),
    '1220395': ('看看星光喷泉', 30, 28, (), 0),
    '1220400': ('看看弹簧床', 17, 16, (), 0),
    # House newEditHouseView clicks switch these fixtures to state 2.
    '160086': ('点亮悬浮灯', 13, 10, (), 0),
    '160222': ('拨动拉姆风铃', 18, 17, (), 0),
    '160456': ('打开抽油烟机', 20, 19, (), 0),
    '160465': ('看看拉姆汤锅', 15, 14, (), 0),
    '160507': ('开吸尘器', 36, 35, (), 0),
    '161120': ('摇摇开学跷跷板', 119, 118, (), 0),
    '161363': ('看看搞怪拉姆食盆', 24, 23, (), 0),
}
# The original client starts these body and hat clips on frame 2. The body
# timeline itself dispatches play_pet_finish on its last frame.
SHOP_ITEMS = {
    'pet-shop-slide': dict(name='拉姆滑滑梯', label='滑滑梯', part='slide', width=95, rotation=20,
                          actor=489, body=448, hat=488, finish=217,
                          shapes=(397, *range(401, 448)), trigger='PlayShopPet.playpet1'),
    'pet-shop-wheel': dict(name='拉姆滚轮', label='跑滚轮', part='wheel', width=109,
                          actor=618, body=501, hat=617, finish=189,
                          shapes=(345, *range(351, 359)), trigger='PlayShopPet.playpet2'),
}
PALETTE_PROBE = {(255, 255, 255): (255, 0, 255), (204, 204, 204): (0, 255, 255),
                 (153, 153, 153): (255, 255, 0)}
PAGE = 2048


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n')


def rgba(path):
    with Image.open(path) as image:
        return image.convert('RGBA')


def body_mask(neutral, probe):
    rgb = np.asarray(neutral)
    delta = rgb[:, :, :3].astype(np.float32) - np.asarray(probe)[:, :, :3]
    gray = np.clip((delta[:, :, 0] + 2 * delta[:, :, 2] / 3) / 170, 0, 1)
    dark = np.clip((delta[:, :, 2] + 51 * gray) / 153, 0, 1)
    white = np.clip((delta[:, :, 1] + 51 * gray + 102 * dark) / 255, 0, 1)
    result = np.dstack([white * 255, gray * 255, dark * 255, rgb[:, :, 3]]).round().astype('uint8')
    result[rgb[:, :, 3] == 0] = 0
    return Image.fromarray(result)


def tint_probe(tags, shape_ids):
    shapes = {int(tag.get('shapeId')): tag for tag in tags if tag.get('shapeId')}
    for shape_id in shape_ids:
        for node in shapes[shape_id].iter():
            channels = ('red', 'green', 'blue')
            if not all(channel in node.attrib for channel in channels):
                continue
            colour = tuple(int(node.get(channel)) for channel in channels)
            if colour in PALETTE_PROBE:
                for channel, value in zip(channels, PALETTE_PROBE[colour]):
                    node.set(channel, str(value))


def pack(art, masks, destination):
    width, height = art[0].size
    tiles, frame_map, seen = [], [], {}
    for index, neutral in enumerate(art):
        mask = masks[index] if masks else None
        key = hashlib.sha256(neutral.tobytes() + (mask.tobytes() if mask else b'')).digest()
        if key not in seen:
            seen[key] = len(tiles)
            tiles.append((neutral, mask))
        frame_map.append(seen[key])
    if len(tiles) < 2:
        raise ValueError(f'No motion in {destination.name}')
    columns, rows = PAGE // width, PAGE // height
    capacity = columns * rows
    pages, rectangles = [], []
    for start in range(0, len(tiles), capacity):
        group = tiles[start:start + capacity]
        page_size = (min(columns, len(group)) * width, math.ceil(len(group) / columns) * height)
        neutral = Image.new('RGBA', page_size)
        mask = Image.new('RGBA', page_size) if masks else None
        for index, (source, source_mask) in enumerate(group):
            x, y = (index % columns) * width, (index // columns) * height
            neutral.paste(source, (x, y))
            if mask is not None:
                mask.paste(source_mask, (x, y))
            rectangles.append([len(pages), x, y, width, height])
        neutral_name = f'frame-{len(pages)}.webp'
        neutral.save(destination / neutral_name, lossless=True, method=4)
        page = dict(neutral=neutral_name, width=page_size[0], height=page_size[1])
        if mask is not None:
            page['mask'] = f'body-{len(pages)}.webp'
            mask.save(destination / page['mask'], lossless=True, method=4)
        pages.append(page)
    current_pages = {page[key] for page in pages for key in ('neutral', 'mask') if key in page}
    for path in destination.glob('*.webp'):
        if re.fullmatch(r'(?:frame|body)-\d+\.webp', path.name) and path.name not in current_pages:
            path.unlink()
    return dict(pages=pages, rectangles=rectangles, frameMap=frame_map,
                poses=[[[index, 0, 0]] for index in range(len(tiles))])


def export(item_id, source, stage, java):
    label, state_id, body_id, shape_ids, start = ITEMS[item_id]
    raw = VAULT / 'raw' / source['path']
    if sha(raw) != source['sourceSha256']:
        raise ValueError(f'Source hash mismatch for {item_id}')
    work = stage / item_id
    work.mkdir(exist_ok=True)
    xml, probe = work / 'source.xml', work / 'probe.swf'
    subprocess.run(java('SourceExporter', 'xml', raw, xml), check=True, stdout=subprocess.DEVNULL)
    tree = ET.parse(xml)
    tags = tree.getroot().find('tags')
    sprites = {int(tag.get('spriteId')): tag for tag in tags if tag.get('spriteId')}
    frame_count = int(sprites[body_id].get('frameCount'))
    facing = next(tag for tag in sprites[source['sprite']].find('subTags')
                  if tag.get('characterId') == str(state_id))
    matrix = facing.find('matrix')
    scale = float(matrix.get('scaleX', '1'))
    if scale != float(matrix.get('scaleY', '1')) or matrix.get('hasRotate') != 'false':
        raise ValueError(f'Unexpected facing transform for {item_id}')
    zoom = source['zoom'] * scale
    if shape_ids:
        tint_probe(tags, shape_ids)
        tree.write(xml, encoding='utf-8', xml_declaration=True)
        subprocess.run(java('SourceExporter', 'xml2swf', xml, probe), check=True, stdout=subprocess.DEVNULL)
    subprocess.run(java('RoomFurnitureFrames', raw, probe if shape_ids else '-', work,
                        state_id, frame_count, zoom, start), check=True)

    reference = rgba(work / 'reference.png').getbbox()
    still = rgba(work / 'idle.png').crop(reference)
    frames = [rgba(work / f'{i}-n.png') for i in range(frame_count)]
    boxes = [frame.getbbox() for frame in frames]
    view = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    width, height = view[2] - view[0], view[3] - view[1]
    neutral = [frame.crop(view) for frame in frames]
    masks = []
    if shape_ids:
        for i, live in enumerate(neutral):
            recoloured = rgba(work / f'{i}-p.png').crop(view)
            if live.getchannel('A').tobytes() != recoloured.getchannel('A').tobytes():
                raise ValueError(f'Body probe changed source transparency for {item_id}')
            masks.append(body_mask(live, recoloured))
        if not any(np.any(np.asarray(mask)[:, :, :3]) for mask in masks):
            raise ValueError(f'Empty body mask for {item_id}')

    destination = OUT / item_id
    destination.mkdir(parents=True, exist_ok=True)
    if shape_ids:
        still.save(destination / 'idle.webp', lossless=True, method=4)
    else:
        (destination / 'idle.webp').unlink(missing_ok=True)
    timeline = json.loads((VAULT / 'timelines' / (source['path'] + '.json')).read_text())
    fps = timeline['fps']
    spec = dict(assetRoot='furniture-actions', id=item_id, assetKey=item_id, form='furniture', label=label,
                width=width, height=height, frames=frame_count, durationMs=math.ceil(frame_count * 1000 / fps),
                registration=dict(scale=zoom, cssPixelsPerAtlasPixel=1 / zoom, centerX=width / 2, baseY=height),
                placement=dict(left=(view[0] - reference[0]) * 100 / still.width,
                               top=(view[1] - reference[1]) * 100 / still.height, width=width * 100 / still.width))
    spec['includesPet'] = bool(shape_ids)
    camera = (work / 'source-camera.txt').read_text()
    clip = dict(**spec, fps=fps, **pack(neutral, masks, destination))
    write_json(destination / 'clip.json', clip)
    print(f'{item_id}: {frame_count} source frames at {fps:g} fps, {len(clip["rectangles"])} distinct frames', flush=True)
    record = dict(
        id=item_id, name=source['name'], path=source['path'], sha256=sha(raw), facing=source['sprite'],
        clickStateSprite=state_id, frames=frame_count,
        fps=fps, firstNestedFrame=start + 1, originalStageRect=camera,
        originalIdlePixels=still.size, exportedPages={p.name: sha(p) for p in sorted(destination.glob('*.webp'))},
    )
    if shape_ids:
        record.update(bodyTimeline=body_id, bodyShapeIds=shape_ids)
    else:
        trigger = 'BasicGood.changeStatus' if source['area'] == 'garden' else 'newEditHouseView.changeStatus'
        record.update(animationTimeline=body_id, trigger=f'{trigger} → furniture state 2')
    if item_id == '1220317':
        record['trigger'] = 'BasicGood.changeStatus → furniture state 2, with two embedded characters and no owner palette binding'
    return f'original-{item_id}', spec, record


def export_pet_shop(item_id, stage, java):
    item = SHOP_ITEMS[item_id]
    if sha(SHOP_SOURCE) != SHOP_SHA256:
        raise ValueError('Pet shop source hash mismatch')
    work = stage / item_id
    work.mkdir(parents=True, exist_ok=True)
    xml, probe = work / 'source.xml', work / 'probe.swf'
    subprocess.run(java('SourceExporter', 'xml', SHOP_SOURCE, xml), check=True, stdout=subprocess.DEVNULL)
    tree = ET.parse(xml)
    tags = tree.getroot().find('tags')
    body = next(tag for tag in tags if tag.get('spriteId') == str(item['body']))
    if int(body.get('frameCount')) != item['finish']:
        raise ValueError(f'Wrong source finish frame for {item_id}')
    tint_probe(tags, item['shapes'])
    tree.write(xml, encoding='utf-8', xml_declaration=True)
    subprocess.run(java('SourceExporter', 'xml2swf', xml, probe), check=True, stdout=subprocess.DEVNULL)
    zoom = 1.5
    subprocess.run(java('PetShopFurnitureFrames', item['part'], SHOP_SOURCE, probe, work, zoom, item.get('rotation', 0)), check=True)

    still = rgba(work / 'idle.png')
    reference = still.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    frames, fps = item['finish'] - 1, 24
    raw = [rgba(work / f'{i}-n.png') for i in range(frames)]
    boxes = [frame.getbbox() for frame in raw]
    view = (min(b[0] for b in boxes), min(b[1] for b in boxes),
            max(b[2] for b in boxes), max(b[3] for b in boxes))
    if view[0] == 0 or view[1] == 0 or view[2] == still.width or view[3] == still.height:
        raise ValueError(f'Original drawing exceeds the selected stage area for {item_id}')
    neutral = [frame.crop(view) for frame in raw]
    del raw
    masks = []
    for i, frame in enumerate(neutral):
        colour_probe = rgba(work / f'{i}-p.png').crop(view)
        if frame.getchannel('A').tobytes() != colour_probe.getchannel('A').tobytes():
            raise ValueError(f'Body probe changed opacity for {item_id}, frame {i + 2}')
        masks.append(body_mask(frame, colour_probe))
    if not any(np.any(np.asarray(mask)[:, :, :3]) for mask in masks):
        raise ValueError(f'No visible body in {item_id}')

    width, height = neutral[0].size
    still_width, still_height = reference[2] - reference[0], reference[3] - reference[1]
    destination = OUT / item_id
    destination.mkdir(parents=True, exist_ok=True)
    still.save(destination / 'idle.webp', lossless=True, method=4)
    spec = dict(assetRoot='furniture-actions', id=item_id, assetKey=item_id, form='furniture', label=item['label'],
                width=width, height=height, frames=frames, durationMs=math.ceil(frames * 1000 / fps),
                registration=dict(scale=zoom, cssPixelsPerAtlasPixel=1 / zoom, centerX=width / 2, baseY=height),
                placement=dict(left=(view[0] - reference[0]) * 100 / still_width,
                               top=(view[1] - reference[1]) * 100 / still_height, width=width * 100 / still_width),
                includesPet=True, playOnce=True)
    clip = dict(**spec, fps=fps, **pack(neutral, masks, destination))
    write_json(destination / 'clip.json', clip)
    print(f'{item_id}: {frames} original shop frames at {fps} fps, {len(clip["rectangles"])} distinct frames', flush=True)
    record = dict(id=item_id, name=item['name'], path='root/resource/map/21.swf', sha256=SHOP_SHA256,
                  trigger=item['trigger'], actorSprite=item['actor'], bodyTimeline=item['body'], hatTimeline=item['hat'],
                  bodyShapeIds=item['shapes'], firstNestedFrame=2, finishFrame=item['finish'], frames=frames, fps=fps,
                  originalIdlePixels=still.size, exportedPages={p.name: sha(p) for p in sorted(destination.glob('*.webp'))})
    if 'rotation' in item:
        record['roomRotationDegrees'] = item['rotation']
    else:
        record['roomAlignment'] = dict(axleTwips=[490, 65], rimBitmap=492, rungBitmap=494, standShape=491,
                                       treadDirection='front rises, rear descends', adaptedTreadPoses=6)
    return item_id, spec, record


def bath_body_shapes(tags, body_ids):
    sprites = {int(tag.get('spriteId')): tag for tag in tags if tag.get('spriteId')}
    shapes = {int(tag.get('shapeId')): tag for tag in tags if tag.get('shapeId')}
    seen, selected = set(), set()
    def visit(id):
        if id in seen:
            return
        seen.add(id)
        if id in sprites:
            for tag in sprites[id].find('subTags'):
                if tag.get('characterId'):
                    visit(int(tag.get('characterId')))
        elif id in shapes and any(
            (node.get('red'), node.get('green'), node.get('blue')) == ('204', '204', '204')
            for node in shapes[id].iter()
        ):
            # The original gray gradient is on the body. Pure white
            # features like eyes and sparkles stay outside this mask.
            selected.add(id)
    for id in body_ids:
        visit(id)
    return sorted(selected)


def export_bath(stage, java):
    if sha(BATH_SOURCE) != BATH_SHA256:
        raise ValueError('Original wash source hash mismatch')
    work = stage / BATH_ID
    work.mkdir(parents=True, exist_ok=True)
    xml, probe = work / 'source.xml', work / 'probe.swf'
    subprocess.run(java('SourceExporter', 'xml', BATH_SOURCE, xml), check=True, stdout=subprocess.DEVNULL)
    tree = ET.parse(xml)
    tags = tree.getroot().find('tags')
    shape_ids = bath_body_shapes(tags, [body for _, body, _ in BATH_CLIPS.values()])
    tint_probe(tags, shape_ids)
    tree.write(xml, encoding='utf-8', xml_declaration=True)
    subprocess.run(java('SourceExporter', 'xml2swf', xml, probe), check=True, stdout=subprocess.DEVNULL)

    zoom, fps = 3, 24
    variants = {}
    details = {}
    for form, (clip_id, _, tub) in BATH_CLIPS.items():
        key = BATH_ID if form == 'middle' else f'{BATH_ID}-{form}'
        src, dest = work / form, CARE_OUT / key
        overlay = next(tag for tag in tags if tag.get('spriteId') == str(BATH_OVERLAYS[form]))
        frames = range(int(overlay.get('frameCount')))
        subprocess.run(java('BathFurnitureFrames', BATH_SOURCE, probe, src, clip_id, tub,
                            frames.stop - 1, BATH_PROP_FRAME, zoom), check=True)
        neutral = [rgba(src / f'{i}-n.png') for i in frames]
        # The original hands back control on transparent exit poses.
        while neutral and not neutral[-1].getbbox():
            neutral.pop()
        frames = range(len(neutral))
        boxes = [frame.getbbox() for frame in neutral]
        if not boxes or not all(boxes):
            raise ValueError(f'Blank wash frame in {form}')
        view = (min(b[0] for b in boxes), min(b[1] for b in boxes),
                max(b[2] for b in boxes), max(b[3] for b in boxes))
        neutral = [frame.crop(view) for frame in neutral]
        masks = [body_mask(frame, rgba(src / f'{i}-p.png').crop(view)) for i, frame in zip(frames, neutral)]
        if not any(np.any(np.asarray(mask)[:, :, :3]) for mask in masks):
            raise ValueError(f'No visible wash body in {form}')
        dest.mkdir(parents=True, exist_ok=True)
        if form == 'middle':
            still = rgba(src / 'prop.png')
            still.crop(still.getbbox()).save(dest / 'prop.webp', lossless=True, method=4)
        width, height = neutral[0].size
        body = np.max(np.asarray(masks[0])[:, :, :3], axis=2)
        body_box = Image.fromarray((body > 12).astype(np.uint8)).getbbox()
        if not body_box:
            raise ValueError(f'No entry pose to register in {form}')
        left, _, right, _ = body_box
        baseline = boxes[0][3] - view[1]
        spec = dict(assetRoot='care-frames', id=BATH_ID, assetKey=key, form=form,
                    width=width, height=height, frames=len(frames), durationMs=math.ceil(len(frames) * 1000 / fps),
                    registration=dict(scale=zoom, cssPixelsPerAtlasPixel=BATH_BODY_WIDTH[form] / (right - left),
                                      centerX=(left + right) / 2, baseY=baseline))
        data = dict(**spec, fps=fps, **pack(neutral, masks, dest))
        write_json(dest / 'clip.json', data)
        variants[form] = spec
        details[form] = dict(sprite=clip_id, bodySprite=BATH_CLIPS[form][1], tubOverlay=tub,
                             frontOverlay=BATH_OVERLAYS[form], frames=len(frames))
        print(f'{key}: {len(frames)} original wash frames at {fps} fps', flush=True)
    write_json(CARE_OUT / 'index.json', {BATH_ID: variants})
    write_json(CARE_OUT / 'sources.json', dict(id=BATH_ID, name='拉姆木浴盆',
               path='root/resource/NPC/lamubone.swf', sha256=BATH_SHA256,
               trigger='Original wash timeline with a temporary prop', fps=fps,
               vesselShape=205, variants=details, bodyShapeIds=shape_ids))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--work', type=Path, required=True)
    parser.add_argument('--ffdec-lib', type=Path, default=Path('/opt/jpexs/26.4.0/lib'))
    parser.add_argument('--item', action='append', choices=[*ITEMS, *SHOP_ITEMS, BATH_ID])
    args = parser.parse_args()
    stage = args.work.resolve()
    classes = stage / 'classes'
    classes.mkdir(parents=True, exist_ok=True)
    subprocess.run(['java', '-m', 'jdk.compiler/com.sun.tools.javac.Main', '-cp', str(args.ffdec_lib / 'ffdec_lib.jar'),
                    '-d', str(classes), str(ROOT / 'scripts/art/SourceExporter.java'),
                    str(ROOT / 'scripts/art/RoomFurnitureFrames.java'),
                    str(ROOT / 'scripts/art/PetShopFurnitureFrames.java'),
                    str(ROOT / 'scripts/art/BathFurnitureFrames.java')], check=True)

    def java(tool, *arguments):
        return ['java', '-Djava.awt.headless=true', '-Xmx360m', '-cp', f'{classes}:{args.ffdec_lib}/*',
                tool, *map(str, arguments)]

    archive = {item['id']: item for item in json.loads(RECEIPT.read_text())['records']}
    selected = args.item or [*ITEMS, *SHOP_ITEMS]
    if BATH_ID in selected:
        export_bath(stage, java)
        selected = [item for item in selected if item != BATH_ID]
        if not selected:
            return

    def export_selected(item_id):
        if item_id in SHOP_ITEMS:
            return export_pet_shop(item_id, stage, java)
        return export(item_id, archive[item_id], stage, java)

    with ThreadPoolExecutor(max_workers=2) as threads:
        exported = list(threads.map(export_selected, selected))
    index = json.loads((OUT / 'index.json').read_text()) if args.item else {}
    index.pop(BATH_ID, None)
    index.update({id: spec for id, spec, _ in exported})
    previous = json.loads((OUT / 'sources.json').read_text())['sources'] if args.item else []
    records = {record['id']: record for record in previous}
    records.pop(BATH_ID, None)
    records.update({record['id']: record for _, _, record in exported})
    if any(item in SHOP_ITEMS for item in selected):
        write_json(SHOP_CATALOG, [
            dict(id=id, name=item['name'], surface='floor', price=80, pixelWidth=item['width'],
                 image=f'./assets/original/furniture-actions/{id}/idle.webp')
            for id, item in SHOP_ITEMS.items() if id in index
        ])
    write_json(OUT / 'index.json', index)
    write_json(OUT / 'sources.json', dict(
        trigger='House: newEditHouseView.changeStatus → frame 2. Garden: BasicGood.changeStatus → frame 2. Pet shop: PlayShopPet → original body, hat and fixture timelines.',
        archive=json.loads(RECEIPT.read_text())['archiveRevision'],
        playback='The original furniture facing and nested frames play together. The host applies the original body palette to the source character when present. Other effects only play their furniture frames.',
        sources=list(records.values()),
    ))


if __name__ == '__main__':
    main()
