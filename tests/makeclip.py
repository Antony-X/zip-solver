"""Turns the frames from `pictures.py solve` into images/solve.gif: about five seconds, holding on the finished board."""
from pathlib import Path
from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent
frames = [Image.open(f).convert("RGB") for f in sorted((HERE / "out").glob("clip_*.png"))]
keep = [frames[0]]
for f in frames[1:]:
    # A new picture only when more than the clock or a hover changed: compare the board, not the buttons.
    board = (0, 0, f.width - 180, f.height)
    if ImageChops.difference(f.crop(board).convert("L"), keep[-1].crop(board).convert("L")).point(lambda v: 255 * (v > 24)).histogram()[255] > 400:
        keep.append(f)
step = max(1, round(len(keep) / 60))
pick = keep[:-1:step] + [keep[-1]]
sheet = Image.new("RGB", (pick[0].width, pick[0].height * 3))
for i, k in enumerate((0, len(pick) // 2, len(pick) - 1)): sheet.paste(pick[k], (0, i * pick[0].height))
colours = sheet.quantize(256, method=Image.Quantize.FASTOCTREE)
gif = [f.quantize(palette=colours, dither=Image.Dither.NONE) for f in pick]
gif[0].save(HERE.parent / "images/solve.gif", save_all=True, append_images=gif[1:], duration=[900] + [75] * (len(gif) - 2) + [2200], loop=0, optimize=True)
print(len(frames), "frames,", len(keep), "different,", len(pick), "used")
