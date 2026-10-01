"""Normalize the mascot GIFs so every mood shares one canvas and one scale.

The bunny drawings arrive at different canvas sizes and drawing scales, so
swapping moods resizes the sprite. This script measures the red hat brim on
the first frame of each GIF, scales every GIF so the brims match, anchors
them on the brim, and writes all of them onto one shared canvas. The body is
cropped at a common bottom line, so every mood ends on the same edge.

Usage (from frontend/):  python scripts/normalize_mascot.py [src_dir] [out_dir]
Both directories default to src/assets/mascot. Requires Pillow.
Running it again on normalized output gives the same result.
"""

import sys
from pathlib import Path

from PIL import Image

CANVAS_WIDTH = 512  # about 2x the largest CSS display size (270px)
ALPHA_CUTOFF = 128  # GIF has 1-bit transparency


def is_hat_red(p):
    r, g, b, a = p
    return a > 0 and r > 120 and g < 70 and b < 70


def measure_brim(frame):
    """Return (center_x, y, width) of the widest red row in the top 30%."""
    rgba = frame.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    best = None
    for y in range(int(h * 0.3)):
        xs = [x for x in range(w) if is_hat_red(px[x, y])]
        if xs and (best is None or xs[-1] - xs[0] > best[2]):
            best = ((xs[0] + xs[-1]) / 2, y, xs[-1] - xs[0])
    if best is None:
        raise ValueError("no red hat brim found")
    return best


def read_frames(path):
    im = Image.open(path)
    frames = []
    for i in range(im.n_frames):
        im.seek(i)
        frames.append((im.convert("RGBA"), im.info.get("duration", 60)))
    return frames


def main():
    src = Path(sys.argv[1] if len(sys.argv) > 1 else "src/assets/mascot")
    out = Path(sys.argv[2] if len(sys.argv) > 2 else src)
    out.mkdir(parents=True, exist_ok=True)

    sprites = []
    for path in sorted(src.glob("*.gif")):
        frames = read_frames(path)
        cx, by, bw = measure_brim(frames[0][0])
        sprites.append({"path": path, "frames": frames, "cx": cx, "by": by, "bw": bw})

    # Extents around the brim anchor, in brim-width units.
    for s in sprites:
        w, h = s["frames"][0][0].size
        s["left"] = s["cx"] / s["bw"]
        s["right"] = (w - s["cx"]) / s["bw"]
        s["top"] = s["by"] / s["bw"]
        s["bottom"] = (h - s["by"]) / s["bw"]

    half = max(max(s["left"], s["right"]) for s in sprites)
    top = max(s["top"] for s in sprites)
    bottom = min(s["bottom"] for s in sprites)  # crop at the shortest body

    brim_px = CANVAS_WIDTH / (2 * half)
    canvas_w = CANVAS_WIDTH
    canvas_h = round((top + bottom) * brim_px)
    anchor_x = canvas_w / 2
    anchor_y = top * brim_px
    print(f"canvas {canvas_w}x{canvas_h}, brim {brim_px:.1f}px")

    for s in sprites:
        scale = brim_px / s["bw"]
        w, h = s["frames"][0][0].size
        size = (round(w * scale), round(h * scale))
        offset = (round(anchor_x - s["cx"] * scale), round(anchor_y - s["by"] * scale))
        out_frames, durations = [], []
        for frame, duration in s["frames"]:
            scaled = frame.resize(size, Image.LANCZOS)
            canvas = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
            canvas.paste(scaled, offset, scaled)
            alpha = canvas.getchannel("A").point(lambda a: 255 if a >= ALPHA_CUTOFF else 0)
            canvas.putalpha(alpha)
            out_frames.append(canvas)
            durations.append(duration)
        target = out / s["path"].name
        out_frames[0].save(
            target,
            save_all=True,
            append_images=out_frames[1:],
            duration=durations,
            loop=0,
            disposal=2,
            optimize=False,
        )
        print(f"{target.name}: scale {scale:.3f}")


if __name__ == "__main__":
    main()
