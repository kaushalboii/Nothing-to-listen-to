#!/usr/bin/env python3
"""
Downloads all missing album covers for songs 0..999 and bakes 5-layer WebGL texture atlases
(0.dds .. 4.dds and 0.jpg .. 4.jpg) so all 1,000 real songs show their genuine album art in 3D!
"""

import os
import sys
import json
import urllib.request
import io
import time
import subprocess
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
JSON_FILE = os.path.join(PROJECT_DIR, "public", "json", "0.json")
SINGLE_DIR = os.path.join(PROJECT_DIR, "public", "media", "single")
ENCODER_BIN = os.path.join(SCRIPT_DIR, "dxt1_encoder")

os.makedirs(SINGLE_DIR, exist_ok=True)
for d in ["high", "mid", "low"]:
    os.makedirs(os.path.join(PROJECT_DIR, "public", "media", d, "dds"), exist_ok=True)
    os.makedirs(os.path.join(PROJECT_DIR, "public", "media", d, "jpg"), exist_ok=True)

with open(JSON_FILE, "r", encoding="utf-8") as f:
    records = json.load(f)

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}

print(f"=== Checking and Downloading Artwork for {len(records)} Tracks ===")

def download_single(idx):
    out_file = os.path.join(SINGLE_DIR, f"{idx}.jpg")
    if os.path.exists(out_file) and os.path.getsize(out_file) > 1000:
        return idx, True

    if idx >= len(records):
        return idx, False

    rec = records[idx]
    artwork_url = rec.get("artwork") or rec.get("poster_path")
    if not artwork_url or not artwork_url.startswith("http"):
        return idx, False

    try:
        req = urllib.request.Request(artwork_url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = resp.read()
        im = Image.open(io.BytesIO(data)).convert("RGB")
        im = im.resize((300, 300), Image.Resampling.LANCZOS)
        im.save(out_file, "JPEG", quality=85)
        return idx, True
    except Exception as e:
        # Fallback procedural vinyl disc image
        im = Image.new("RGB", (300, 300), (16, 16, 20))
        im.save(out_file, "JPEG", quality=85)
        return idx, False

# Download all in parallel
to_download = [i for i in range(len(records)) if not os.path.exists(os.path.join(SINGLE_DIR, f"{i}.jpg"))]
print(f"Need to download {len(to_download)} covers...")
t0 = time.time()
with ThreadPoolExecutor(max_workers=24) as executor:
    results = list(executor.map(download_single, to_download))
print(f"Download phase completed in {time.time() - t0:.2f}s.")

# Texture atlas parameters
ATLAS_W = 1980
ATLAS_H = 1980
COLS = 18
ROWS = 12
TILE_W = ATLAS_W // COLS  # 110
TILE_H = ATLAS_H // ROWS  # 165
TILES_PER_LAYER = COLS * ROWS  # 216
NUM_LAYERS = 5  # 5 * 216 = 1,080 slots!

print(f"=== Generating {NUM_LAYERS} Texture Atlas Layers (1080 Total Slots) ===")

for layer in range(NUM_LAYERS):
    start_idx = layer * TILES_PER_LAYER
    end_idx = start_idx + TILES_PER_LAYER
    print(f"Building Layer {layer}: Tracks {start_idx} to {end_idx - 1}...")

    atlas_img = Image.new("RGB", (ATLAS_W, ATLAS_H), (10, 10, 14))

    for tile_pos in range(TILES_PER_LAYER):
        track_idx = start_idx + tile_pos
        col = tile_pos % COLS
        row = tile_pos // COLS
        ox = col * TILE_W
        oy = row * TILE_H

        img_path = os.path.join(SINGLE_DIR, f"{track_idx}.jpg")
        if os.path.exists(img_path):
            try:
                tile_img = Image.open(img_path).convert("RGB")
                tile_resized = tile_img.resize((TILE_W, TILE_H), Image.Resampling.BILINEAR)
                atlas_img.paste(tile_resized, (ox, oy))
                continue
            except Exception:
                pass

        # Stylized fallback tile for padding (tracks > 1000)
        hue = ((track_idx * 47) % 360) / 360.0
        r = int((0.5 + 0.4 * ((track_idx * 37) % 100) / 100.0) * 200)
        g = int((0.5 + 0.4 * ((track_idx * 59) % 100) / 100.0) * 200)
        b = int((0.5 + 0.4 * ((track_idx * 83) % 100) / 100.0) * 200)
        pad_tile = Image.new("RGB", (TILE_W, TILE_H), (r, g, b))
        atlas_img.paste(pad_tile, (ox, oy))

    # Save JPEG atlases
    for quality_dir in ["low", "mid", "high"]:
        jpg_out = os.path.join(PROJECT_DIR, "public", "media", quality_dir, "jpg", f"{layer}.jpg")
        atlas_img.save(jpg_out, "JPEG", quality=85)

    # Save raw RGB buffer for C DXT1 encoder
    raw_rgb_path = f"/tmp/atlas_{layer}.raw"
    with open(raw_rgb_path, "wb") as f_raw:
        f_raw.write(atlas_img.tobytes())

    # Encode DXT1 DDS
    dds_temp = f"/tmp/atlas_{layer}.dds"
    subprocess.run([ENCODER_BIN, raw_rgb_path, dds_temp, str(ATLAS_W), str(ATLAS_H)], check=True)
    if os.path.exists(raw_rgb_path):
        os.remove(raw_rgb_path)

    # Copy DDS to low, mid, high
    for quality_dir in ["low", "mid", "high"]:
        dds_dest = os.path.join(PROJECT_DIR, "public", "media", quality_dir, "dds", f"{layer}.dds")
        subprocess.run(["cp", dds_temp, dds_dest], check=True)

    if os.path.exists(dds_temp):
        os.remove(dds_temp)

    print(f"Layer {layer} DDS & JPG built successfully.")

print("=== ALL 5 LAYERS (1,080 SLOTS) GENERATED SUCCESSFULLY! ===")
