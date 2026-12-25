
import math
from mathutils import Vector
import _common as C
from clothes import shell, sweep, clamp, blend, brod, ribbon

Vec = Vector

def cloth(body, v):
    # kimono torso with an open V neck, sleeves to the wrist forearm guards
    def torso(c):
        ax = abs(c.x)
        if c.z < 0.97: return False
        if ax < (0.19 if c.z > 1.30 else 0.22) and c.z < 1.56:
            if c.y < -0.02 and c.z > 1.30 and ax < (c.z - 1.30) * 0.34: return False
            if c.z > 1.50 and ax < 0.07: return False
            return True
        return ax >= 0.19 and ax < 0.47 and c.z > 1.24
    shell(body, 'kimono', torso, 0.020, 'kimono', 0.0015, drape=60)
    shell(body, 'kote', lambda c: 0.46 < abs(c.x) < 0.715 and c.z > 1.3, 0.011, 'guard', 0.0008)
    shell(body, 'obi', lambda c: abs(c.x) < 0.22 and 0.965 < c.z < 1.085, 0.040, 'obi', 0.003, drape=20)
    shell(body, 'hips', lambda c: abs(c.x) < 0.23 and 0.80 < c.z < 1.0, 0.026, 'hakama', 0.003)
    shell(body, 'shin', lambda c: c.z < 0.50 and c.z >= 0.085, 0.015, 'guard', 0.001)
    shell(body, 'tabi', lambda c: c.z < 0.095, 0.007, 'tabi', 0.0004)

def collar():
    for s in (1, -1):
        pts = [Vec((s*0.070, 0.02, 1.568)), Vec((s*0.078, -0.06, 1.528)), Vec((s*0.058, -0.125, 1.455)),
               Vec((s*0.028, -0.163, 1.375)), Vec((-s*0.012, -0.190 - s*0.004, 1.295)), Vec((-s*0.052, -0.193 - s*0.004, 1.195))]
        ribbon('collar', pts, 0.036, 'trim', lambda p: {'DEF-spine.003' if p.z > 1.3 else 'DEF-spine.002': 1})

def hakama():
    for s, side in ((1, 'L'), (-1, 'R')):
        def w(p, side=side):
            if p.z > 0.86: return blend('DEF-thigh.'+side, 'DEF-hips', (p.z - 0.86) / 0.14)
            return blend('DEF-shin.'+side, 'DEF-thigh.'+side, (p.z - 0.44) / 0.18)
        rings = []
        for z, cx, cy, rx, ry in ((0.98, .085, -.02, .11, .15), (0.88, .100, -.01, .135, .168), (0.74, .115, .005, .145, .165),
                                  (0.60, .12, .02, .148, .160), (0.50, .112, .032, .134, .142), (0.41, .098, .05, .090, .094),
                                  (0.37, .095, .056, .068, .072)):
            rings.append((Vec((s*cx, cy, z)), Vec((rx, 0, 0)), Vec((0, -ry, 0)), w))
        sweep('hakama'+side, rings, 'hakama', n=40, pleats=11, depth=0.13, thick=0.006)
        # ties below the knee and at the ankle
        for z, r in ((0.385, .090), (0.14, .060)):
            sweep('tie', [(Vec((s*.093, .056, z+.014)), Vec((r, 0, 0)), Vec((0, -r, 0)), {'DEF-shin.'+side: 1}),
                          (Vec((s*.093, .056, z-.014)), Vec((r, 0, 0)), Vec((0, -r, 0)), {'DEF-shin.'+side: 1})], 'guard', n=20, thick=0.009)

def sleeves(long):
    for s, side in ((1, 'L'), (-1, 'R')):
        def w(p, side=side):
            return blend('DEF-upper_arm.'+side, 'DEF-forearm.'+side, (abs(p.x) - 0.40) / 0.1)
        end = 0.53 if long else 0.40
        rings = []
        for x, r, drop in ((0.17, .075, .0), (0.25, .072, .012), (0.34, .072, .035), (0.43, .074, .07), (end, .078, .095)):
            rings.append((Vec((s*x, 0.035, 1.452 - drop)), Vec((0, r, 0)), Vec((0, 0, r + drop)), w))
        sweep('sleeve'+side, rings, 'haori', n=28, pleats=6, depth=0.05, thick=0.005)

def obi_tails():
    C.box('knot', (0.075, 1.02, 0.17), (0.07, 0.055, 0.04), 'obi', 'DEF-hips', bevel=0.015)
    for i, (dx, h) in enumerate(((0.055, 0.30), (0.10, 0.24))):
        C.box('tail', (dx, 1.0 - h/2, 0.198 - i*0.006), (0.042, h, 0.008), 'obi', 'DEF-hips', bevel=0.003, rot=(0, 0.07 if i else -0.04, 0))
