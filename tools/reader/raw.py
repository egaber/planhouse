"""A picture as raw pixels for try.ts: python raw.py <picture> <file.raw> [factor]"""
import struct
import sys
import cv2
import numpy as np

im = cv2.imdecode(np.fromfile(sys.argv[1], np.uint8), cv2.IMREAD_COLOR)
k = float(sys.argv[3]) if len(sys.argv) > 3 else 1
if k != 1:
    im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
h, w = im.shape[:2]
with open(sys.argv[2], 'wb') as f:
    f.write(struct.pack('<ii', w, h) + cv2.cvtColor(im, cv2.COLOR_BGR2RGBA).tobytes())
