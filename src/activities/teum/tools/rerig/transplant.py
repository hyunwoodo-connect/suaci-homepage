"""원래 몸 파일(살·그림·재질 그대로)에 새로 입힌 뼈대와 무게만 옮겨 심는다.

사용: python -I transplant.py <원래 base.glb> <뼈대를 입힌 glb> <나올 glb>
뼈대를 입힐 때 몸을 돌려 넣었으므로(옛 +x 정면 → 새 +z), 뼈대를 반대로 돌린 틀 아래에 두고 역바인드 행렬에 그 돌림을 곱한다.
꼭짓점 차례가 같아야 한다 — 다르면 멈춘다.
"""
import copy
import json
import struct
import sys

import numpy as np

SRC, RIG, OUT = sys.argv[1:4]
COMP = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def read(path):
    f = open(path, "rb").read()
    assert f[:4] == b"glTF"
    n = struct.unpack("<I", f[12:16])[0]
    return json.loads(f[20 : 20 + n]), f[20 + n + 8 :]


def acc(j, B, i):
    a = j["accessors"][i]
    bv = j["bufferViews"][a["bufferView"]]
    n = WIDTH[a["type"]]
    dt = COMP[a["componentType"]]
    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    st = bv.get("byteStride")
    w = np.dtype(dt).itemsize * n
    if st and st != w:
        raw = np.frombuffer(B, np.uint8, st * a["count"], off).reshape(a["count"], st)[:, :w]
        return np.frombuffer(raw.tobytes(), dt).reshape(a["count"], n).copy()
    return np.frombuffer(B, dt, a["count"] * n, off).reshape(a["count"], n).copy()


sj, sB = read(SRC)
rj, rB = read(RIG)
sp = sj["meshes"][0]["primitives"][0]
rp = rj["meshes"][0]["primitives"][0]
P = acc(sj, sB, sp["attributes"]["POSITION"])
RP = acc(rj, rB, rp["attributes"]["POSITION"])
turned = np.stack([-P[:, 2], P[:, 1], P[:, 0]], 1)
drift = float(np.abs(turned - RP).max())
assert len(P) == len(RP) and drift < 1e-4, f"꼭짓점이 다르다: {len(P)} / {len(RP)}, 차이 {drift}"
print("꼭짓점 차례 같음, 가장 큰 차이", drift)

J = acc(rj, rB, rp["attributes"]["JOINTS_0"]).astype(np.uint16)
W = acc(rj, rB, rp["attributes"]["WEIGHTS_0"]).astype(np.float32)
W = W / W.sum(1, keepdims=True)
skin = rj["skins"][0]
IBM = acc(rj, rB, skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)  # 진짜 행렬
R = np.array([[0, 0, -1, 0], [0, 1, 0, 0], [1, 0, 0, 0], [0, 0, 0, 1]], np.float32)  # 옛 → 새
IBM2 = (IBM @ R).transpose(0, 2, 1).astype(np.float32)  # 다시 열 우선으로

# 새 파일: 원래 파일의 살·그림·재질을 그대로 두고 노드·스킨만 갈아 끼운다
out = copy.deepcopy(sj)
chunks = [sB + b"\0" * ((-len(sB)) % 4)]
size = len(chunks[0])


def add(data, acc_def):
    global size
    out["bufferViews"].append({"buffer": 0, "byteOffset": size, "byteLength": len(data)})
    chunks.append(data + b"\0" * ((-len(data)) % 4))
    size += len(data) + ((-len(data)) % 4)
    out["accessors"].append({"bufferView": len(out["bufferViews"]) - 1, **acc_def})
    return len(out["accessors"]) - 1


a_j = add(J.tobytes(), {"componentType": 5123, "count": len(J), "type": "VEC4"})
a_w = add(W.tobytes(), {"componentType": 5126, "count": len(W), "type": "VEC4"})
a_m = add(IBM2.tobytes(), {"componentType": 5126, "count": len(IBM2), "type": "MAT4"})

# 노드: 뼈대 쪽 노드를 그대로 옮기고(애니메이션·메시 노드는 빼고) 반대로 돌린 틀 아래에 둔다
keep = {}
nodes = []


def carry(i):
    if i in keep:
        return keep[i]
    n = rj["nodes"][i]
    new = {k: n[k] for k in ("name", "translation", "rotation", "scale") if k in n}
    keep[i] = len(nodes)
    nodes.append(new)
    kids = [carry(c) for c in n.get("children", []) if "mesh" not in rj["nodes"][c]]
    if kids:
        new["children"] = kids
    return keep[i]


parent = {c: i for i, n in enumerate(rj["nodes"]) for c in n.get("children", [])}
root = skin["joints"][0]
while root in parent:
    root = parent[root]
rig_root = carry(root)
mesh_name = [n for n in sj["nodes"] if "mesh" in n][0].get("name", "body")
nodes.append({"name": mesh_name, "mesh": 0, "skin": 0})
mesh_node = len(nodes) - 1
h = float(np.sqrt(0.5))
nodes.append({"name": "rig", "rotation": [0, h, 0, h], "children": [rig_root]})  # 새 → 옛(y 축 +90도)
turn = len(nodes) - 1
out["nodes"] = nodes
out["scenes"] = [{"nodes": [turn, mesh_node]}]
out["scene"] = 0
out["skins"] = [{"joints": [keep[i] for i in skin["joints"]], "inverseBindMatrices": a_m}]
out.pop("animations", None)
prim = out["meshes"][0]["primitives"][0]
prim["attributes"]["JOINTS_0"] = a_j
prim["attributes"]["WEIGHTS_0"] = a_w
out["buffers"] = [{"byteLength": size}]

js = json.dumps(out, separators=(",", ":")).encode()
js += b" " * ((-len(js)) % 4)
blob = b"".join(chunks)
glb = b"glTF" + struct.pack("<II", 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack("<I", len(js)) + b"JSON" + js + struct.pack("<I", len(blob)) + b"BIN\0" + blob
open(OUT, "wb").write(glb)
print("나옴", OUT, len(glb), "바이트, 뼈", len(skin["joints"]))
