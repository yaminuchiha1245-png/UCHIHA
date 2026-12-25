"""The launcher icon and the picture on the lock screen, both from the owner's own wallet drawing (wallet.png).

Phones cut an icon to a circle or a rounded square and show only its middle, so the wallet is placed whole inside that
middle. The drawing has 62 colours; the light around the wallet is smoothed so it fades instead of stepping.
    python3 icon/make.py            (needs numpy, opencv, pillow)
"""
import pathlib
import cv2
import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).parent
MAIN = HERE.parent / 'app/src/main'
NIGHT = np.array([4, 16, 38], np.float32)

src = np.asarray(Image.open(HERE / 'wallet.png').convert('RGB')).astype(np.float32)
SIZE = src.shape[0]

# The outline of the wallet, in the drawing's own pixels.
line = np.array([(20, 225), (40, 200), (470, 31), (500, 26), (532, 38), (552, 75), (562, 199), (592, 198), (627, 212), (647, 245), (648, 348),
                 (667, 358), (673, 385), (673, 546), (662, 563), (639, 572), (639, 662), (622, 702), (582, 721), (100, 723), (48, 712), (18, 672), (14, 640)], np.int32) + [180, 90]
inside = np.zeros((SIZE, SIZE), np.uint8)
cv2.fillPoly(inside, [line], 255)
inside = cv2.dilate(inside, np.ones((3, 3), np.uint8))
edge = cv2.GaussianBlur(inside, (0, 0), 1.6).astype(np.float32)[..., None] / 255

# Around the wallet: a wide smooth light, worked out from the pixels outside it only.
out = (inside == 0).astype(np.float32)[..., None]
soft = np.zeros_like(src)
weight = np.zeros((SIZE, SIZE, 1), np.float32)
for sigma, share in ((9, 1.0), (26, .06)):
    soft += share * cv2.GaussianBlur(src * out, (0, 0), sigma)
    weight += share * cv2.GaussianBlur(out, (0, 0), sigma)[..., None]
soft /= np.maximum(weight, 1e-4)

# The leather keeps its lines; only the steps between neighbouring shades are eased.
skin = cv2.bilateralFilter(src.astype(np.uint8), 7, 26, 3).astype(np.float32)
pic = skin * edge + soft * (1 - edge)

# The frame drawn near the border of the picture is left out: the light fades to one dark blue before it.
box = (195, 119, 849, 810)
cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
yy, xx = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
far = np.sqrt(((xx - cx) / 1.0) ** 2 + ((yy - cy) / 1.03) ** 2)
fade = np.clip((far - 330) / 130, 0, 1)
fade = (fade * fade * (3 - 2 * fade))[..., None] * (1 - edge)
pic = pic * (1 - fade) + NIGHT * fade


def place(size, scale):
    """The wallet in the middle of a square of this size; scale is wallet height / square."""
    k = size * scale / (box[3] - box[1])
    big = cv2.warpAffine(pic, np.array([[k, 0, size / 2 - cx * k], [0, k, size / 2 - cy * k]], np.float32), (size, size),
                         flags=cv2.INTER_AREA, borderMode=cv2.BORDER_CONSTANT, borderValue=NIGHT.tolist()) if k > .6 else None
    if big is None:  # smaller: shrink first, so thin lines stay whole
        q = cv2.resize(pic, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        big = np.empty((size, size, 3), np.float32)
        big[:] = NIGHT
        x0, y0 = round(size / 2 - cx * k), round(size / 2 - cy * k)
        ax, ay, bx, by = max(0, x0), max(0, y0), min(size, x0 + q.shape[1]), min(size, y0 + q.shape[0])
        big[ay:by, ax:bx] = q[ay - y0:by - y0, ax - x0:bx - x0]
    noise = np.random.default_rng(3).uniform(-.5, .5, big.shape)
    return Image.fromarray(np.clip(big + noise, 0, 255).round().astype(np.uint8))


# Launcher: 108dp of which the middle 72 is seen and a circle of 66 is always safe.
res = MAIN / 'res/drawable-nodpi'
res.mkdir(exist_ok=True)
place(432, .455).save(res / 'icon_wallet.webp', quality=92, method=6)
# Lock screen and activation.
place(288, .66).save(MAIN / 'assets/img/icon.webp', quality=90, method=6)
