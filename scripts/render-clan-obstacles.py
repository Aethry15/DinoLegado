"""Draws the battle board's obstacles: small 3D scenes (signed distance fields) lit by a sun, as WebP."""
import sys, numpy as np
from PIL import Image
F = np.float32

# ---------- helpers ----------
def v(*a): return np.array(a, F)
def length(a): return np.sqrt(np.sum(a * a, -1))
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def rot(p, ax, deg):
    c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg)); q = p.copy(); i, j = [(1, 2), (2, 0), (0, 1)][ax]
    q[..., i] = c * p[..., i] - s * p[..., j]; q[..., j] = s * p[..., i] + c * p[..., j]; return q
def sphere(p, c, r): return length(p - v(*c)) - r
def ellipsoid(p, c, r):
    q = p - v(*c); r = v(*r); k0 = length(q / r); k1 = length(q / (r * r)); return k0 * (k0 - 1) / np.maximum(k1, 1e-4)
def capsule(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb; a = v(*a); b = v(*b); ab = b - a
    t = np.clip(np.sum((p - a) * ab, -1) / np.dot(ab, ab), 0, 1); return length(p - a - t[..., None] * ab) - (ra + (rb - ra) * t)
def box(p, c, b, r=0):
    q = np.abs(p - v(*c)) - (v(*b) - r); return length(np.maximum(q, 0)) + np.minimum(np.max(q, -1), 0) - r
_rng = np.random.default_rng(5); _lat = _rng.random((32, 32, 32)).astype(F)
def noise(p):
    i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                out = out + w * _lat[(i[..., 0] + dx) % 32, (i[..., 1] + dy) % 32, (i[..., 2] + dz) % 32]
    return out
def fbm(p, o=4):
    s = 0; a = .5
    for _ in range(o): s = s + a * noise(p); p = p * 2.03 + 7.1; a *= .5
    return s
def mix(a, b, t): t = np.clip(t, 0, 1)[..., None]; return a * (1 - t) + b * t
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rgb(h): return (np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], F) / 255) ** 2.2

# ---------- scenes: each returns (distance, material id) and a colour per material ----------
def join(*parts):
    d = np.stack([x for x, _ in parts]); m = np.argmin(d, 0); return np.min(d, 0), np.array([i for _, i in parts])[m]

def mushroom(p):
    def one(q, s):
        q = q / s; lean = q.copy(); lean[..., 0] -= .06 * q[..., 1]
        stem = smin(capsule(lean, (0, .05, 0), (0, .62, 0), .23, .16), ellipsoid(lean, (0, .1, 0), (.28, .17, .28)), .1)
        r = np.hypot(lean[..., 0], lean[..., 2]); y = lean[..., 1]
        cap = ellipsoid(lean, (0, .68, 0), (.66, .5, .66)); under = .62 + .16 * np.clip(1 - r / .62, 0, 1) - y
        cap = -smin(-cap, -under, .05)
        return stem * s, cap * s * .9
    a, b = one(p, 1.); q = rot(p - v(.62, 0, .34), 2, -10); c, d = one(q, .46)
    return join((a, 0), (b, 1), (c, 0), (d, 1))
def mushroom_col(p, n, m):
    big = p[..., 0] < .42; g = fbm(p * v(16, 4, 16)); stem = mix(rgb('#b79f76'), rgb('#f3e6c8'), g * 1.5 - .1)
    up = n[..., 1]; cap = mix(rgb('#5a220c'), rgb('#a94c1c'), fbm(p * 3.6) * 1.7 - .25); cap = mix(cap, rgb('#d08a44'), smooth(.75, 1.1, up + .3 * fbm(p * 7)) * .5)
    cap = mix(cap, rgb('#e9d3a2'), smooth(-.2, -.75, up))
    return np.where((m == 0)[..., None], stem, cap), np.where(m == 0, .08, .45)

def ribs(q, n, depth): return depth * np.abs(np.cos(n * .5 * np.arctan2(q[..., 2], q[..., 0])))
def cactus(p):
    body = capsule(p, (0, 0, 0), (0, 1.32, 0), .34, .3) + .06 - ribs(p, 12, .07)
    def arm(sx, y0, x1, y1, r):
        q = p - v(sx * x1, 0, 0)
        e = capsule(p, (sx * .2, y0, 0), (sx * x1, y0 + .07, 0), r * .9); u = capsule(p, (sx * x1, y0 + .07, 0), (sx * x1, y1, 0), r, r * .92) + .04 - ribs(q, 10, .05)
        return smin(e, u, .1)
    d = np.minimum(body, np.minimum(arm(-1, .5, .62, 1.02, .19), arm(1, .68, .6, 1.2, .175)))
    fl = np.minimum.reduce([ellipsoid(rot(p - v(0, 1.66, 0), 1, a), (.1, .02, 0), (.12, .05, .07)) for a in range(0, 360, 60)])
    peb = np.minimum(ellipsoid(p, (.5, .03, .5), (.17, .1, .13)), ellipsoid(p, (-.52, .02, .42), (.12, .08, .1)))
    return join((d * .8, 0), (fl * .8, 1), (peb, 2))
def cactus_col(p, n, m):
    ang = np.arctan2(p[..., 2], p[..., 0]); r = np.hypot(p[..., 0], p[..., 2]); main = r < .42
    ridge = np.abs(np.cos(6 * ang)); g = mix(rgb('#245a2b'), rgb('#6fb04a'), np.where(main, ridge, .55 + .4 * n[..., 2]) * .85 + .25 * fbm(p * 7) - .05)
    g = mix(g, rgb('#b6d873'), smooth(.55, 1, n[..., 1]) * .5)
    sp = (np.where(main, ridge, np.abs(np.cos(p[..., 0] * 34))) > .93) & (np.abs((p[..., 1] * 7.5) % 1 - .5) < .17)
    g = np.where(sp[..., None], rgb('#fff6cf'), g)
    fl = mix(rgb('#ff7fa6'), rgb('#ffd35c'), smooth(.1, .02, r)); peb = mix(rgb('#7d7668'), rgb('#c3b9a2'), fbm(p * 9) * 1.4)
    return np.where((m == 0)[..., None], g, np.where((m == 1)[..., None], fl, peb)), np.where(m == 0, .22, .1)

def stump(p):
    r = np.hypot(p[..., 0], p[..., 2]); a = np.arctan2(p[..., 2], p[..., 0]); y = p[..., 1]
    rad = .56 + .05 * np.cos(3 * a + 1) + .035 * np.cos(7 * a) + .34 * np.exp(-np.clip(y, 0, 2) * 5.2) * (.5 + .5 * np.cos(5 * a + .6))
    bark = .075 * np.abs(noise(np.stack([a * 5.1 + 16, y * 1.6, 0 * a + 3], -1).astype(F)) - .5) * 2
    side = (r - rad + bark) * .62; top = y - (.86 + .05 * np.sin(p[..., 0] * 5) * .6 + .06 * p[..., 0])
    d = np.maximum(side, top)
    br = capsule(p, (.45, .5, .2), (.86, .78, .34), .12, .085)
    sh = np.minimum(ellipsoid(p, (-.36, .42, .52), (.2, .055, .15)), ellipsoid(p, (-.2, .25, .6), (.16, .05, .12)))
    return join((d, 0), (br, 0), (sh, 1))
def stump_col(p, n, m):
    r = np.hypot(p[..., 0] + .05, p[..., 2] - .03); y = p[..., 1]; a = np.arctan2(p[..., 2], p[..., 0])
    br = mix(rgb('#33200f'), rgb('#9a7044'), fbm(np.stack([a * 5, y * 2.2, r * 4], -1).astype(F), 4) * 1.75 - .35)
    moss = smooth(.5, .62, fbm(p * 3.4 + 4)) * smooth(.75, .2, y); br = mix(br, rgb('#6c9a35'), moss * .85)
    w = r + .05 * noise(p * 4); ring = .5 + .5 * np.sin(w * 62); wood = mix(rgb('#b98748'), rgb('#f0cf93'), ring * .75 + .3 * fbm(p * 9)); wood = mix(wood, rgb('#8a5a2b'), smooth(.12, 0, w))
    ang = np.abs(np.sin(a * 1.5 + .4)); wood = np.where(((ang < .03) & (r < .5))[..., None], rgb('#6b4220'), wood); wood = mix(wood, rgb('#5a3a1c'), smooth(.5, .57, r))
    cut = (n[..., 1] > .75) & (y > .74) & (p[..., 0] < .7)
    sh = mix(rgb('#c97f35'), rgb('#ffe2a6'), smooth(.1, .75, np.abs(n[..., 1])) * .8 * fbm(p * 8) * 2)
    return np.where((m == 1)[..., None], sh, np.where(cut[..., None], wood, br)), np.where(cut, .12, .05)

def flag(p):
    q = rot(p, 2, 9); pole = capsule(q, (0, 0, 0), (0, 2.0, 0), .055, .045); bar = capsule(q, (-.74, 1.66, 0), (.74, 1.74, 0), .042)
    tip = np.minimum(ellipsoid(q, (0, 2.16, 0), (.1, .2, .1)), np.minimum(sphere(q, (-.77, 1.66, 0), .07), sphere(q, (.77, 1.74, 0), .07)))
    x, y = q[..., 0], q[..., 1]; z = q[..., 2] - .12 - .085 * np.sin(x * 7 + y * 2.4) - .05 * np.sin(y * 5)
    low = .42 + .12 * np.abs(((x * 3.1 + .2) % 1) - .5) * 4 * .9 + .16 * noise(np.stack([x * 7 + 9, 0 * x, 0 * x], -1).astype(F)) + .28 * smooth(.1, .62, x)
    cl = np.maximum(np.maximum(np.abs(x) - .62, np.maximum(low - y, y - 1.68)), np.abs(z) - .022) * .55
    hole = .1 - np.hypot(x + .3, (y - .95) * .7); cl = np.maximum(cl, hole * .6)
    st = np.minimum(ellipsoid(p, (.16, .03, .12), (.22, .13, .18)), np.minimum(ellipsoid(p, (-.2, .03, .08), (.18, .11, .15)), ellipsoid(p, (0, .02, .28), (.15, .09, .12))))
    return join((pole, 0), (bar, 0), (tip, 1), (cl, 2), (st, 3))
def flag_col(p, n, m):
    q = rot(p, 2, 9); x, y = q[..., 0], q[..., 1]; wood = mix(rgb('#4a3018'), rgb('#a87a48'), fbm(q * v(22, 4, 22)) * 1.6 - .2)
    c = mix(rgb('#8d0f12'), rgb('#e0322a'), fbm(q * 4) * 1.3 + .1); c = mix(c, rgb('#4b0709'), smooth(.85, .4, y) * .55)
    claw = np.zeros_like(x, bool)
    for k in (-.2, .02, .24): claw |= (np.abs(x - k - .16 * (y - 1.2)) < .05 * np.clip(1 - ((y - 1.2) / .3) ** 2, 0, 1))
    c = np.where(claw[..., None], rgb('#f7d27a'), c); c = np.where(((y > 1.55) & (y < 1.62))[..., None], rgb('#e8b650'), c)
    st = mix(rgb('#5d574e'), rgb('#aaa18f'), fbm(p * 8) * 1.4)
    out = np.where((m == 0)[..., None], wood, np.where((m == 1)[..., None], rgb('#e8b650'), np.where((m == 2)[..., None], c, st))); return out, np.where(m == 1, .8, .12)

def skeleton(p):
    P = []; s = lambda d: P.append((d, 0))
    k = rot(p - v(-.46, .36, .3), 1, 28); k = rot(k, 2, -8)
    sk = smin(ellipsoid(k, (.12, .12, 0), (.33, .25, .27)), box(k, (-.34, .03, 0), (.32, .15, .17), .09), .16)
    for z in (-1, 1):
        sk = np.maximum(sk, -ellipsoid(k, (.0, .19, z * .27), (.14, .12, .13))); sk = np.maximum(sk, -ellipsoid(k, (.27, .1, z * .28), (.1, .12, .1))); sk = np.maximum(sk, -ellipsoid(k, (-.62, .13, z * .13), (.07, .05, .07)))
    s(sk * .85); s(np.minimum(capsule(k, (.22, -.12, .16), (-.64, -.26, .1), .065, .05), capsule(k, (.22, -.12, -.16), (-.64, -.26, -.1), .065, .05)))
    for i in range(6):
        x = -.68 + i * .12
        for z in (-1, 1): P.append((capsule(k, (x, -.08, z * .14), (x - .01, -.2 - .03 * (i % 2), z * .13), .034, .006), 1))
    pts = [(-.12, .5, .1), (.15, .62, -.02), (.45, .66, -.12), (.75, .54, -.16), (1.02, .34, -.1), (1.2, .16, .08), (1.22, .07, .32)]
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        s(capsule(p, a, b, .07 - .006 * i, .062 - .007 * i)); mid = [(a[j] + b[j]) / 2 for j in range(3)]; s(capsule(p, mid, (mid[0] + .02, mid[1] + .15 - .018 * i, mid[2]), .035, .02))
    for i, x in enumerate((.1, .28, .46, .64, .8)):
        h = .6 - .05 * abs(i - 1.5); zc = -.06 - .03 * i; R = .34 - .035 * abs(i - 1)
        for z in (-1, 1):
            a = [(x, h, zc), (x + .03, h - .1, zc + z * R * .8), (x + .05, h - .32, zc + z * R), (x + .02, .04, zc + z * R * .72)]
            for c, d in zip(a, a[1:]): s(capsule(p, c, d, .034, .03))
    return join(*P)
def skeleton_col(p, n, m):
    g = fbm(p * 6); b = mix(rgb('#86693c'), rgb('#e2cd9c'), g * 1.6 - .05); b = mix(b, rgb('#7c6238'), smooth(.3, 0, p[..., 1]) * .55)
    k = rot(rot(p - v(-.46, .36, .3), 1, 28), 2, -8); hole = np.zeros(p.shape[:-1])
    for z in (-1, 1):
        for c, r in (((.0, .19, z * .25), .15), ((.27, .1, z * .27), .12), ((-.62, .13, z * .13), .065)): hole = np.maximum(hole, smooth(r, r * .72, length(k - v(*c))))
    b = mix(b, rgb('#1b1109'), hole * .95); return np.where((m == 1)[..., None], rgb('#fffbe8'), b), np.full(m.shape, .2)

# The bones of two Dinoz of the game, fallen on the final's board. Materials: 0 bone, 1 teeth,
# 2 what is left of the hide (the tuft of Pigmou's tail).
def rib_cage(p, xs, top, z0, width, P, m=0):
    for i, x in enumerate(xs):
        h = top - .04 * abs(i - 1.5); R = width - .03 * abs(i - 1)
        for z in (-1, 1):
            a = [(x, h, z0), (x + .03, h - .09, z0 + z * R * .8), (x + .05, h - .27, z0 + z * R), (x + .02, .04, z0 + z * R * .7)]
            for c, d in zip(a, a[1:]): P.append((capsule(p, c, d, .03, .027), m))

PIG_SKULL = v(-.36, .5, .12)
def pigmou_bones(p):
    """Pigmou: its big egg-shaped head, tall and leaning back, as a smooth skull with two small eye holes
    low on the front; a small crouched body (short spine, little rib cage, short bent legs) and the
    pale tuft of its tail still on the last bone."""
    P = []; k = rot(p - PIG_SKULL, 2, 16)
    sk = ellipsoid(k, (0, 0, 0), (.34, .52, .34))
    for z in (-1, 1): sk = np.maximum(sk, -ellipsoid(k, (z * .13, -.1, .31), (.07, .09, .07)))
    sk = np.maximum(sk, -ellipsoid(k, (0, -.3, .3), (.04, .03, .05)))
    P.append((sk * .9, 0))
    P.append((ellipsoid(k, (0, -.43, .17), (.2, .07, .14)), 1))
    pts = [(-.08, .3, -.02), (.14, .34, -.06), (.36, .32, -.06), (.56, .24, -.02), (.72, .16, .04)]
    for a, b in zip(pts, pts[1:]): P.append((capsule(p, a, b, .05, .045), 0))
    rib_cage(p, (.06, .2, .34), .34, -.04, .2, P)
    P.append((ellipsoid(p, (.58, .2, .02), (.12, .08, .16)), 0))
    for z, w in ((-1, -.2), (1, .26)):
        for x in (.0, .55):
            knee = (x + .14, .2, w * 1.1); P.append((capsule(p, (x + .02, .26, w * .6), knee, .045, .04), 0))
            P.append((capsule(p, knee, (x - .04, .04, w * 1.2), .04, .035), 0))
    rng = np.random.default_rng(4); tail = v(.74, .16, .04)
    for i in range(7):
        d = v(rng.uniform(.4, 1), rng.uniform(.3, 1.1), rng.uniform(-.6, .6)); d = d / length(d)
        P.append((capsule(p, tuple(tail), tuple(tail + d * rng.uniform(.22, .32)), .07, .01), 2))
    return join(*P)
def pigmou_bones_col(p, n, m):
    g = fbm(p * 6); b = mix(rgb('#8a6e42'), rgb('#ecdcae'), g * 1.6 - .05); b = mix(b, rgb('#7c6238'), smooth(.3, 0, p[..., 1]) * .55)
    k = rot(p - PIG_SKULL, 2, 16); hole = np.zeros(p.shape[:-1])
    for z in (-1, 1): hole = np.maximum(hole, smooth(.1, .06, length(k - v(z * .13, -.1, .27))))
    hole = np.maximum(hole, smooth(.06, .035, length(k - v(0, -.3, .27)))); b = mix(b, rgb('#1b1109'), hole * .95)
    tuft = mix(rgb('#c9a2a0'), rgb('#fff1ea'), fbm(p * 9) * 1.4)
    out = np.where((m == 1)[..., None], rgb('#fff6dc'), np.where((m == 2)[..., None], tuft, b))
    return out, np.where(m == 2, .05, .2)

def sirain_bones(p):
    """Sirain: a rounded skull with the bony fins of its head fanning up behind it, a hunched spine and rib cage, the big hind legs
    of a jumper stretched on the ground and the round bone of its little tail."""
    P = []; k = rot(p - v(-.62, .3, .18), 1, -18)
    sk = smin(ellipsoid(k, (0, .02, 0), (.3, .22, .22)), ellipsoid(k, (-.27, -.04, 0), (.17, .13, .13)), .1)
    sk = np.maximum(sk, -ellipsoid(k, (.03, .08, .2), (.11, .1, .08)))
    sk = np.maximum(sk, -ellipsoid(k, (-.42, -.03, .06), (.05, .05, .05)))
    P.append((sk * .9, 0))
    P.append((np.minimum(box(k, (-.42, -.14, .03), (.025, .05, .03), .01), box(k, (-.42, -.14, -.03), (.025, .05, .03), .01)), 1))
    P.append((capsule(k, (.1, -.12, .1), (-.38, -.17, .06), .04, .03), 0))
    # The fins on its head (what look like long ears): bony rays fanning up and back from the skull,
    # with what is left of the thin skin between them.
    for z in (-1, 1):
        base = v(-.5, .44, .18 + z * .1); zt = .18 + z * .26
        for i, (dx, dy) in enumerate(((.02, .5), (.17, .46), (.32, .36), (.44, .22))):
            P.append((capsule(p, tuple(base), (base[0] + dx, base[1] + dy, zt), .03, .012), 0))
        q = rot(p - v(-.33, .73, .18 + z * .2), 2, 40)
        P.append((np.maximum(ellipsoid(q, (0, 0, 0), (.25, .14, .14)), np.abs(rot(p - base, 0, -z * 30)[..., 2]) - .012), 2))
    pts = [(-.35, .38, .1), (-.1, .48, .02), (.2, .52, -.04), (.5, .48, -.06), (.75, .36, -.02), (.92, .3, .04)]
    for i, (a, b) in enumerate(zip(pts, pts[1:])): P.append((capsule(p, a, b, .055 - .004 * i, .05 - .004 * i), 0))
    rib_cage(p, (-.08, .1, .28, .44), .46, -.02, .27, P)
    P.append((ellipsoid(p, (.9, .26, .06), (.16, .1, .2)), 0))
    P.append((sphere(p, (1.08, .26, .02), .07), 0))
    # The hind legs: long thigh, long shin and the big flat foot of a jumper.
    for z, w in ((-1, -.16), (1, .32)):
        knee = (.66, .12, w + .1 * z); heel = (.98, .05, w + .14 * z)
        P.append((capsule(p, (.88, .24, w * .6), knee, .055, .045), 0)); P.append((capsule(p, knee, heel, .045, .04), 0))
        P.append((smin(capsule(p, heel, (.55, .03, w + .26 * z), .045, .03), ellipsoid(p, (.75, .03, w + .2 * z), (.2, .03, .07)), .04), 0))
    for z in (-1, 1): P.append((capsule(p, (-.18, .32, .04 + z * .18), (-.3, .05, .16 + z * .26), .035, .03), 0))
    return join(*P)
def sirain_bones_col(p, n, m):
    g = fbm(p * 6); b = mix(rgb('#8d7449'), rgb('#f1e3bf'), g * 1.6 - .05); b = mix(b, rgb('#7c6238'), smooth(.3, 0, p[..., 1]) * .55)
    k = rot(p - v(-.62, .3, .18), 1, -18)
    hole = np.maximum(smooth(.12, .07, length(k - v(.03, .08, .16))), smooth(.06, .035, length(k - v(-.42, -.03, .03))))
    b = mix(b, rgb('#1b1109'), hole * .95)
    skin = mix(rgb('#b49a86'), rgb('#efe0d2'), fbm(p * 10) * 1.4)
    return np.where((m == 1)[..., None], rgb('#fffbe8'), np.where((m == 2)[..., None], skin, b)), np.where(m == 2, .05, .2)

# The doomsday board: a ruined city at the end of the world.
def rubble(p):
    """A broken piece of a building: a slab of wall with a jagged top and a window hole, bent iron rods
    sticking out of it, and loose blocks fallen at its foot."""
    w = rot(p - v(-.05, 0, -.05), 1, 18)
    top = .95 + .22 * np.sin(w[..., 0] * 5.5 + 1) + .12 * np.sin(w[..., 0] * 13) - .25 * smooth(.1, .5, w[..., 0])
    wall = np.maximum(box(w, (0, .6, 0), (.48, .62, .13), .02), w[..., 1] - top)
    wall = np.maximum(wall, -box(w, (-.2, .62, 0), (.11, .14, .3)))
    wall = wall + .02 * (noise(w * 9) - .5)
    P = [(wall * .8, 0)]
    for i, (x, y, dx, dy) in enumerate(((.12, .95, .1, .3), (.3, .8, .22, .2), (-.36, 1.0, -.05, .28))):
        P.append((capsule(w, (x, y, .02), (x + dx, y + dy, .06 + .05 * i), .022), 1))
    for c, r, a in (((.5, .1, .3), (.17, .11, .14), 20), ((-.48, .09, .32), (.14, .09, .12), -30), ((.15, .07, .45), (.1, .07, .09), 50)):
        q = rot(p - v(*c), 1, a); P.append((box(q, (0, 0, 0), r, .02) + .015 * (noise(q * 14) - .5), 0))
    return join(*P)
def rubble_col(p, n, m):
    g = fbm(p * 5); c = mix(rgb('#5b5a58'), rgb('#a9a6a0'), g * 1.6 - .1)
    c = mix(c, rgb('#2d2a28'), smooth(.55, .75, fbm(p * 3 + 9)) * .7)
    c = mix(c, rgb('#9b5a2c'), smooth(.62, .8, fbm(p * 7 + 2)) * .5)
    c = mix(c, rgb('#3a3634'), smooth(.25, 0, p[..., 1]) * .4)
    iron = mix(rgb('#3a2418'), rgb('#8a4a26'), fbm(p * 20))
    return np.where((m == 1)[..., None], iron, c), np.where(m == 1, .35, .08)

def crater(p):
    """A crater in the cracked ground: a raised broken rim, chunks of rock thrown around it and, in its
    hollow, the green fire of whatever fell there."""
    r = np.hypot(p[..., 0], p[..., 2]); a = np.arctan2(p[..., 2], p[..., 0]); y = p[..., 1]
    rim_r = .52 + .05 * np.sin(5 * a + 1) + .03 * np.sin(11 * a)
    rim = np.hypot(r - rim_r, y - .06) - (.13 + .03 * np.sin(7 * a)); rim = np.maximum(rim, -y)
    P = [(rim + .02 * (noise(p * 10) - .5), 0)]
    for c, s in (((.82, .05, .2), .09), ((-.7, .05, .45), .07), ((-.2, .04, -.78), .08), ((.45, .04, -.7), .06)):
        P.append((ellipsoid(p, c, (s, s * .8, s)) + .01 * (noise(p * 20) - .5), 0))
    # The flames: a few tongues of fire, swaying, narrowing as they rise.
    fl = 9.
    for i, (x, z, h) in enumerate(((0, .05, .85), (-.17, -.08, .6), (.16, -.12, .55), (.06, .2, .5), (-.1, .18, .42))):
        q = p - v(x, 0, z); t = np.clip(q[..., 1] / h, 0, 1)
        q[..., 0] -= .06 * np.sin(q[..., 1] * 7 + i)
        tongue = (np.hypot(q[..., 0], q[..., 2]) - .13 * (1 - t) ** .8) * .7
        fl = np.minimum(fl, np.maximum(tongue, q[..., 1] - h))
    fl = np.maximum(fl, -p[..., 1] + .02)
    return join(*P, (fl, 1))
def crater_col(p, n, m):
    rock = mix(rgb('#3b3530'), rgb('#7c7166'), fbm(p * 6) * 1.6 - .1)
    rock = mix(rock, rgb('#6fd23a'), smooth(.45, .2, np.hypot(p[..., 0], p[..., 2])) * smooth(.4, -.1, p[..., 1]) * .6)
    y = p[..., 1]; fire = mix(rgb('#f4ffb0'), rgb('#3fd12a'), smooth(.05, .35, y)); fire = mix(fire, rgb('#1d7a18'), smooth(.35, .7, y))
    return np.where((m == 1)[..., None], fire * 3.2, rock), np.where(m == 1, 0, .05)

SC = {'mushroom': (mushroom, mushroom_col, 1.0, (0.1, .56)), 'cactus': (cactus, cactus_col, 1.1, (0, .8)), 'stump': (stump, stump_col, 1.0, (0, .4)),
      'flag': (flag, flag_col, 1.2, (-.02, 1.08)), 'skeleton': (skeleton, skeleton_col, 1.22, (.02, .3)),
      'skeleton-pigmou': (pigmou_bones, pigmou_bones_col, 1.2, (.12, .42)), 'skeleton-sirain': (sirain_bones, sirain_bones_col, 1.25, (.2, .3)),
      'rubble': (rubble, rubble_col, 1.15, (0, .62)), 'crater': (crater, crater_col, 1.0, (0, .4))}

# ---------- renderer ----------
def render(name, out=192, ss=3):
    sdf, col, half, (cx, cy) = SC[name]; N = out * ss; pitch = np.radians(27)
    fwd = v(0, -np.sin(pitch), -np.cos(pitch)); up = v(0, np.cos(pitch), -np.sin(pitch)); right = v(1, 0, 0)
    u = ((np.arange(N) + .5) / N * 2 - 1) * half; X, Y = np.meshgrid(u, -u)
    o = v(cx, cy, 0) + X[..., None].astype(F) * right + Y[..., None].astype(F) * up - fwd * 4; o = o.reshape(-1, 3); sun = v(-.5, .82, .55); sun = sun / length(sun)
    tg = np.where(fwd[1] < 0, -o[:, 1] / fwd[1], 99.).astype(F)
    t = np.full(len(o), 1.2, F); alive = np.arange(len(o)); hit = np.zeros(len(o), bool)
    for _ in range(110):
        d, _m = sdf(o[alive] + t[alive, None] * fwd); t[alive] += d * .9; h = d < .0016; hit[alive[h]] = True
        alive = alive[~h & (t[alive] < np.minimum(tg[alive] + .02, 7))]
        if not len(alive): break
    hit &= t < tg + .01; P = o + np.where(hit, t, tg)[:, None] * fwd
    def march(S, D, k, n=34, far=2.4):
        s = np.full(len(S), .03, F); sh = np.ones(len(S), F)
        if not len(S): return sh
        for _ in range(n):
            d, _m = sdf(S + s[:, None] * D); sh = np.minimum(sh, np.clip(k * d / s, 0, 1)); s += np.clip(d, .025, .2)
            if s.min() > far: break
        return sh
    rgba = np.zeros((len(o), 4), F); H = np.where(hit)[0]; p = P[H]; e = .0035
    n = np.stack([sdf(p + v(*(e * (i == j) for j in range(3))))[0] - sdf(p - v(*(e * (i == j) for j in range(3))))[0] for i in range(3)], -1); n /= np.maximum(length(n), 1e-6)[:, None]
    _d, m = sdf(p); base, gloss = col(p, n, m); sh = march(p + n * .012, sun, 9)
    ao = np.ones(len(p), F)
    for i in range(1, 6): q = .05 * i; ao -= np.clip(q - sdf(p + n * q)[0], 0, 1) * (1.5 / 2 ** (i * .55))
    ao = np.clip(ao, .25, 1) * (.6 + .4 * smooth(-.02, .3, p[:, 1]))
    dif = np.clip(n @ sun, 0, 1) * sh; sky = .5 + .5 * n[:, 1]; hv = sun - fwd; hv = hv / length(hv); spec = np.clip(n @ hv, 0, 1) ** 38 * gloss * sh
    rim = np.clip(1 + n @ fwd, 0, 1) ** 3 * sky * ao
    c = base * (dif[:, None] * rgb('#fff0d2') * 2.15 + (sky * ao)[:, None] * rgb('#b9d2ff') * .62 + ((1 - sky) * ao)[:, None] * rgb('#8fae5a') * .3) + spec[:, None] * .9 + rim[:, None] * .16 * rgb('#e9f4ff')
    c = c / (1 + .22 * c); rgba[H, :3] = np.clip(c, 0, 1) ** (1 / 2.2); rgba[H, 3] = 1
    G = np.where(~hit)[0]; g = P[G]; rr = np.hypot((g[:, 0] - cx), g[:, 2]); near = rr < half * 1.2; G = G[near]; g = g[near]; g[:, 1] = 0.004
    shade = 1 - march(g, sun, 5); occ = np.clip(1 - sdf(g)[0] / .2, 0, 1) ** 2; a = np.maximum(shade * .6, occ * .62) * smooth(half * 1.15, half * .8, rr[near]); rgba[G, :3] = v(.03, .07, .015); rgba[G, 3] = a
    im = rgba.reshape(N, N, 4); pre = im.copy(); pre[..., :3] *= im[..., 3:]; pre = pre.reshape(out, ss, out, ss, 4).mean((1, 3)); al = pre[..., 3:]; pre[..., :3] = np.where(al > 0, pre[..., :3] / np.maximum(al, 1e-5), 0)
    return Image.fromarray((np.clip(pre, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')

if __name__ == '__main__':
    dst, size, ss = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    for n in sys.argv[4:] or SC: render(n, size, ss).save(f'{dst}/{n}.png'); print(n, flush=True)
