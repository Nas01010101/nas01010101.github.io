#!/usr/bin/env python3
"""Writes lights.png, the city lights night.js draws, from NASA's Black Marble.

usage: night_lights.py black_marble.png lights.png
Source: VIIRS_Black_Marble (2016) from NASA GIBS, public domain, as a 4320 by 2160 plate carree image:
https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=VIIRS_Black_Marble&STYLES=&FORMAT=image/png&SRS=EPSG:4326&BBOX=-180,-90,180,90&WIDTH=4320&HEIGHT=2160&TIME=2016-01-01
Needs numpy and Pillow.
"""
import sys

import numpy as np
from PIL import Image

WIDTH, HEIGHT = 1440, 720  # A quarter degree, the same numbers as LIGHT_W and LIGHT_H in night.js.
LEVELS = 16


def main(source, target):
    rgb = np.asarray(Image.open(source).convert("RGB")).astype(float)
    # The picture's moonlit ground is blue and its lamps are yellow, so red over blue separates them.
    lamp = np.where(rgb[..., 0] > rgb[..., 2], np.clip(rgb[..., 0] - 28, 0, None) / 227, 0)
    side = rgb.shape[0] // HEIGHT
    blocks = lamp.reshape(HEIGHT, side, WIDTH, side)
    # Half peak, half mean: a lone town keeps its point and a city still outweighs it.
    cell = .5 * blocks.max(axis=(1, 3)) + .5 * blocks.mean(axis=(1, 3))
    Image.fromarray((np.round(cell * (LEVELS - 1)) * (255 // (LEVELS - 1))).astype(np.uint8)).save(target, optimize=True)
    print(f"{(cell > 1 / LEVELS).mean():.1%} of cells lit")


if __name__ == "__main__":
    main(*sys.argv[1:])
