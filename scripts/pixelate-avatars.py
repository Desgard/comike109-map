# 把作者头像原图转成像素风(assets/authors/<名字>.jpg → <名字>-pixel.png)。
# 换头像后重跑:python3 scripts/pixelate-avatars.py(需要 Pillow)
from pathlib import Path
from PIL import Image, ImageEnhance, ImageOps

GRID = 48  # 每边像素格数;再少冬瓜的眼睛就看不清了
COLORS = 32
OUT = 480

folder = Path(__file__).resolve().parent.parent / 'assets' / 'authors'
for name in ('taki', 'donggua', 'clantri'):
    img = Image.open(folder / f'{name}.jpg').convert('RGB')
    img = ImageOps.fit(img, (OUT, OUT))  # 居中裁成正方形
    img = ImageEnhance.Color(img).enhance(1.15)
    small = img.resize((GRID, GRID), Image.Resampling.BOX)
    small = small.quantize(COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    small.resize((OUT, OUT), Image.Resampling.NEAREST).save(folder / f'{name}-pixel.png', optimize=True)
