# Tileable PBR textures made with numpy: nothing is downloaded.
import bpy, numpy as np, os
N = 1024
rng = np.random.default_rng(5)

def noise(freq, n=N):
    g = rng.random((freq, freq))
    x = np.arange(n) * freq / n
    i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f); j = (i + 1) % freq
    a = g[i][:, i] * (1 - f) + g[i][:, j] * f
    b = g[j][:, i] * (1 - f) + g[j][:, j] * f
    return a * (1 - f[:, None]) + b * f[:, None]

def fbm(base=4, octaves=6):
    s = 0; w = 0
    for o in range(octaves):
        a = 0.55 ** o; s = s + noise(min(base * 2 ** o, N)) * a; w += a
    return s / w

def normal_from(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5

def bricks(rows=16, cols=6):
    y, x = np.mgrid[0:N, 0:N] / N
    r = np.floor(y * rows).astype(int)
    xs = x * cols + (r % 2) * 0.5
    c = np.floor(xs).astype(int) % cols
    fx, fy = xs % 1, (y * rows) % 1
    edge = np.minimum(np.minimum(fx, 1 - fx) / cols, np.minimum(fy, 1 - fy) / rows)
    edge = edge + (fbm(64, 3) - 0.5) * 0.004
    face = np.clip((edge - 0.0032) / 0.003, 0, 1)
    tone = rng.random((rows, cols))[r, c]; hue = rng.random((rows, cols))[r, c]
    grain = fbm(32, 5)
    col = np.stack([0.60 + hue * 0.10, 0.29 + hue * 0.06, 0.21 + hue * 0.03], -1)
    col *= (0.72 + tone * 0.45 + (grain - 0.5) * 0.5)[..., None]
    mortar = np.array([0.68, 0.64, 0.58]) * (0.85 + (fbm(128, 3) - 0.5) * 0.4)[..., None]
    col = mortar * (1 - face[..., None]) + col * face[..., None]
    col *= (0.9 + (fbm(3, 4) - 0.5) * 0.35)[..., None]   # weathering
    h = face * 1.0 + grain * 0.35 * face + fbm(128, 2) * 0.12
    return col, h, 0.93 - face * 0.12

def surface(rgb, mottling, grain, rough, rh=0.4):
    m, g = fbm(3, 6), fbm(64, 4)
    col = np.array(rgb) * (1 + (m - 0.5) * mottling + (g - 0.5) * grain)[..., None]
    return col, g * rh + m * 0.2, rough + (m - 0.5) * 0.15

def stone(rows=4, cols=3):
    col, h, ro = surface((0.78, 0.74, 0.66), 0.28, 0.3, 0.85)
    y, x = np.mgrid[0:N, 0:N] / N
    r = np.floor(y * rows).astype(int); xs = x * cols + (r % 2) * 0.5
    fx, fy = xs % 1, (y * rows) % 1
    edge = np.minimum(np.minimum(fx, 1 - fx) / cols, np.minimum(fy, 1 - fy) / rows)
    face = np.clip((edge - 0.002) / 0.004, 0, 1)
    tone = rng.random((rows, cols))[r, np.floor(xs).astype(int) % cols]
    col *= (0.62 + 0.38 * face + (tone - 0.5) * 0.16 * face)[..., None]
    return col, h + face, ro

def planks(n=7):
    y, x = np.mgrid[0:N, 0:N] / N
    k = np.floor(x * n).astype(int); fx = (x * n) % 1
    gap = np.clip((np.minimum(fx, 1 - fx) - 0.02) / 0.03, 0, 1)
    streak = noise(128)[:1].repeat(N, 0) * 0.6 + fbm(8, 5) * 0.4
    col = np.array([0.36, 0.22, 0.13]) * (0.65 + streak * 0.7 + (rng.random(n)[k] - 0.5) * 0.2)[..., None]
    return col * (0.4 + 0.6 * gap)[..., None], gap + streak * 0.3, np.full((N, N), 0.6)

SETS = {'brick': (bricks, 7.0), 'stone': (stone, 5.0), 'wood': (planks, 4.0),
        'plaster': (lambda: surface((0.86, 0.82, 0.73), 0.14, 0.12, 0.9), 3.0),
        'concrete': (lambda: surface((0.55, 0.54, 0.52), 0.35, 0.4, 0.9), 3.0),
        'gravel': (lambda: surface((0.34, 0.32, 0.30), 0.3, 1.1, 0.95, 1.2), 5.0)}

def image(name, arr, out, data):
    img = bpy.data.images.new(name, N, N, alpha=True)
    if data: img.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((N, N, 4), np.float32); rgba[..., :3] = np.clip(arr, 0, 1)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = os.path.join(out, name + '.png'); img.file_format = 'PNG'; img.save()
    return img

def make(name, out):
    fn, strength = SETS[name]
    col, h, ro = fn()
    orm = np.stack([np.ones_like(ro), ro, np.zeros_like(ro)], -1)
    return (image(name + '_c', col, out, False), image(name + '_n', normal_from(h, strength), out, True), image(name + '_r', orm, out, True))
