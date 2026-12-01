#!/usr/bin/env python3
"""
Downloads album covers for all 10,000 songs and generates 47 texture atlas layers
(0.dds .. 46.dds and 0.jpg .. 46.jpg) for Nothing to Listen to.
Total 47 layers * 216 = 10,152 slots.
"""

import os
import sys
import json
import hashlib
import urllib.request
import io
import time
import subprocess
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
JSON_FILE = os.path.join(PROJECT_DIR, "public", "json", "0.json")
TMP_COVERS = "/tmp/music_covers_by_hash"
ENCODER_BIN = os.path.join(SCRIPT_DIR, "dxt1_encoder")
ENCODER_SRC = os.path.join(SCRIPT_DIR, "dxt1_encoder.c")

os.makedirs(TMP_COVERS, exist_ok=True)
for d in ["high", "mid", "low"]:
    os.makedirs(os.path.join(PROJECT_DIR, "public", "media", d, "dds"), exist_ok=True)
    os.makedirs(os.path.join(PROJECT_DIR, "public", "media", d, "jpg"), exist_ok=True)

# Compile C encoder if needed
if not os.path.exists(ENCODER_BIN):
    print("Compiling C DXT1 encoder with clang -O3...")
    subprocess.run(["clang", "-O3", ENCODER_SRC, "-o", ENCODER_BIN], check=True)

with open(JSON_FILE, "r", encoding="utf-8") as f:
    records = json.load(f)

print(f"Total songs in catalog: {len(records)}")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}

def make_vinyl_fallback(idx, size=(300, 300)):
    w, h = size
    r = int(60 + (idx * 59) % 180)
    g = int(60 + (idx * 83) % 180)
    b = int(60 + (idx * 107) % 180)
    im = Image.new("RGB", (w, h), (16, 16, 22))
    draw = ImageDraw.Draw(im)
    cx, cy = w // 2, h // 2
    rad = min(w, h) // 2 - 4
    draw.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=(26, 26, 34), outline=(55, 55, 70))
    for ring in (0.82, 0.68, 0.54):
        rr = int(rad * ring)
        draw.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), outline=(42, 42, 54))
    lbl = int(rad * 0.4)
    draw.ellipse((cx - lbl, cy - lbl, cx + lbl, cy + lbl), fill=(r, g, b))
    hole = max(4, int(rad * 0.08))
    draw.ellipse((cx - hole, cy - hole, cx + hole, cy + hole), fill=(10, 10, 14))
    return im


def get_cover_cache_path(rec):
    art = (rec.get("artwork") or rec.get("poster_path") or "").strip()
    vid = (rec.get("youtube_id") or "").strip()
    key = hashlib.md5(f"{art}|{vid}".encode("utf-8")).hexdigest()
    return os.path.join(TMP_COVERS, f"{key}.jpg")


def download_cover(idx):
    if idx >= len(records):
        return idx, False

    rec = records[idx]
    out_file = get_cover_cache_path(rec)
    if os.path.exists(out_file) and os.path.getsize(out_file) > 1000:
        if idx < 1000:
            single_path = os.path.join(PROJECT_DIR, "public", "media", "single", f"{idx}.jpg")
            try:
                im = Image.open(out_file).convert("RGB")
                im.save(single_path, "JPEG", quality=85)
            except Exception:
                pass
        return idx, True

    urls_to_try = []
    artwork_url = (rec.get("artwork") or rec.get("poster_path") or "").strip()
    if artwork_url.startswith("http"):
        urls_to_try.append(artwork_url)
    vid = (rec.get("youtube_id") or "").strip()
    if len(vid) == 11:
        urls_to_try.append(f"https://img.youtube.com/vi/{vid}/hqdefault.jpg")

    for url in urls_to_try:
        for _attempt in range(2):
            try:
                req = urllib.request.Request(url, headers=HEADERS)
                with urllib.request.urlopen(req, timeout=8) as resp:
                    data = resp.read()
                im = Image.open(io.BytesIO(data)).convert("RGB")
                # Check if image is non-trivial (not solid black)
                ext = im.getextrema()
                if max(ch[1] for ch in ext) < 12:
                    continue
                im = im.resize((300, 300), Image.Resampling.BILINEAR)
                im.save(out_file, "JPEG", quality=85)
                if idx < 1000:
                    single_path = os.path.join(PROJECT_DIR, "public", "media", "single", f"{idx}.jpg")
                    im.save(single_path, "JPEG", quality=85)
                return idx, True
            except Exception:
                time.sleep(0.2)

    im = make_vinyl_fallback(idx, (300, 300))
    im.save(out_file, "JPEG", quality=85)
    if idx < 1000:
        single_path = os.path.join(PROJECT_DIR, "public", "media", "single", f"{idx}.jpg")
        im.save(single_path, "JPEG", quality=85)
    return idx, False

print("=== Downloading Missing Covers in Parallel (Content-Addressed) ===")
to_download = []
for i in range(len(records)):
    c_path = get_cover_cache_path(records[i])
    s_path = os.path.join(PROJECT_DIR, "public", "media", "single", f"{i}.jpg")
    if not (os.path.exists(c_path) and os.path.getsize(c_path) > 1000) or (i < 1000 and not os.path.exists(s_path)):
        to_download.append(i)

print(f"Need to fetch/sync {len(to_download)} covers...")
t0 = time.time()
with ThreadPoolExecutor(max_workers=40) as executor:
    results = list(executor.map(download_cover, to_download))
print(f"Processed {len(to_download)} covers in {time.time() - t0:.2f}s.")

# Texture atlas parameters
ATLAS_W = 1980
ATLAS_H = 1980
COLS = 18
ROWS = 12
TILE_W = ATLAS_W // COLS  # 110
TILE_H = ATLAS_H // ROWS  # 165
TILES_PER_LAYER = COLS * ROWS  # 216
NUM_LAYERS = (len(records) + TILES_PER_LAYER - 1) // TILES_PER_LAYER  # 47 layers for 10,000 songs

print(f"=== Generating {NUM_LAYERS} Texture Atlas Layers (47 Layers = 10,152 Slots) ===")

t_start = time.time()
for layer in range(NUM_LAYERS):
    start_idx = layer * TILES_PER_LAYER
    end_idx = min(start_idx + TILES_PER_LAYER, len(records))
    
    atlas_img = Image.new("RGB", (ATLAS_W, ATLAS_H), (12, 12, 16))

    for tile_pos in range(TILES_PER_LAYER):
        track_idx = start_idx + tile_pos
        col = tile_pos % COLS
        row = tile_pos // COLS
        ox = col * TILE_W
        oy = row * TILE_H

        if track_idx < len(records):
            img_path = get_cover_cache_path(records[track_idx])
            if os.path.exists(img_path):
                try:
                    tile_img = Image.open(img_path).convert("RGB")
                    tile_resized = tile_img.resize((TILE_W, TILE_H), Image.Resampling.BILINEAR)
                    atlas_img.paste(tile_resized, (ox, oy))
                    continue
                except Exception:
                    pass

        # Vibrant vinyl disc fallback for overflow remainder (10000..10151)
        pad_tile = make_vinyl_fallback(track_idx, (TILE_W, TILE_H))
        atlas_img.paste(pad_tile, (ox, oy))

    # Save JPEG atlases for low, mid, high
    for quality_dir in ["low", "mid", "high"]:
        jpg_out = os.path.join(PROJECT_DIR, "public", "media", quality_dir, "jpg", f"{layer}.jpg")
        atlas_img.save(jpg_out, "JPEG", quality=80)

    # Encode raw RGB to DXT1 DDS using native C encoder
    raw_rgb_path = f"/tmp/atlas_raw_{layer}.raw"
    with open(raw_rgb_path, "wb") as f_raw:
        f_raw.write(atlas_img.tobytes())

    dds_temp = f"/tmp/atlas_dxt_{layer}.dds"
    subprocess.run([ENCODER_BIN, raw_rgb_path, dds_temp, str(ATLAS_W), str(ATLAS_H)], check=True)
    if os.path.exists(raw_rgb_path):
        os.remove(raw_rgb_path)

    # Copy DDS to low, mid, high
    for quality_dir in ["low", "mid", "high"]:
        dds_dest = os.path.join(PROJECT_DIR, "public", "media", quality_dir, "dds", f"{layer}.dds")
        subprocess.run(["cp", dds_temp, dds_dest], check=True)

    if os.path.exists(dds_temp):
        os.remove(dds_temp)

    if (layer + 1) % 5 == 0 or layer == NUM_LAYERS - 1:
        print(f"  Processed Layer {layer + 1}/{NUM_LAYERS} ({layer * TILES_PER_LAYER} tracks)...")

print(f"=== ALL {NUM_LAYERS} ATLAS LAYERS (10,152 SLOTS) COMPLETED IN {time.time() - t_start:.2f}s! ===")
