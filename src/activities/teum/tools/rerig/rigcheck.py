"""뼈대를 입힌 GLB 를 읽어 뼈 자리와 손 살이 묶인 뼈를 찍는다. 사용: python -I inspect.py <glb>"""
import json
import struct
import sys

import numpy as np

f = open(sys.argv[1], "rb").read()
assert f[:4] == b"glTF"
l = struct.unpack("<I", f[12:16])[0]
j = json.loads(f[20 : 20 + l])
B = f[20 + l + 8 :]


def acc(i):
    a = j["accessors"][i]
    bv = j["bufferViews"][a["bufferView"]]
    n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
    dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[a["componentType"]]
    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    st = bv.get("byteStride")
    w = np.dtype(dt).itemsize * n
    if st and st != w:
        raw = np.frombuffer(B, np.uint8, st * a["count"], off).reshape(a["count"], st)[:, :w]
        return np.frombuffer(raw.tobytes(), dt).reshape(a["count"], n).copy()
    return np.frombuffer(B, dt, a["count"] * n, off).reshape(a["count"], n).copy()


print("size", len(f), "ext", j.get("extensionsUsed"), "meshes", len(j["meshes"]),
      "skins", len(j.get("skins", [])), "anims", len(j.get("animations", [])),
      "images", [i.get("mimeType") for i in j.get("images", [])])
for n in j["nodes"]:
    if "mesh" in n or ("children" in n and any(k in n for k in ("scale", "rotation", "translation")) and n.get("name") in ("Armature", "Hips", "body", "root", "Root")):
        print(" node", n.get("name"), {k: n[k] for k in ("translation", "rotation", "scale", "skin", "mesh") if k in n})
p = j["meshes"][0]["primitives"][0]
print("attrs", list(p["attributes"]))
P = acc(p["attributes"]["POSITION"])
print("verts", len(P), "bbox", P.min(0).round(3), P.max(0).round(3))
sk = j["skins"][0]
M = acc(sk["inverseBindMatrices"]).reshape(-1, 4, 4)
names = [j["nodes"][n].get("name") for n in sk["joints"]]
print("bones", len(names))
for n, m in zip(names, M):
    print(f"  {n:16s} {np.linalg.inv(m.T)[:3, 3].round(3)}")
J = acc(p["attributes"]["JOINTS_0"])
W = acc(p["attributes"]["WEIGHTS_0"]).astype(np.float32)
top = J[np.arange(len(J)), W.argmax(1)]
ext = P.max(0) - P.min(0)
ax = 0 if ext[0] > ext[2] else 2
depth = 0.07 * ext[1] / 1.2
for side, sel in (("+", P[:, ax] > P[:, ax].max() - depth), ("-", P[:, ax] < P[:, ax].min() + depth)):
    u, c = np.unique(top[sel], return_counts=True)
    print(f" hand {side} ({sel.sum()} verts, axis {'xyz'[ax]}):", {names[a]: int(b) for a, b in zip(u, c)})
