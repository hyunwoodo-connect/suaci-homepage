"""몸 파일에서 뼈대를 떼고 정면(+z)을 맞춘 GLB 를 만든다 — 뼈대를 다시 입힐 입력.

몸 모델은 얼굴이 +x 를 보는데, 자동 뼈대 도구는 +z 를 정면으로 읽는다. 그대로 넣으면 옆모습에 뼈대를 입힌다.
꼭짓점 차례는 그대로 둔다(transplant.py 가 무게를 원래 몸에 옮길 수 있게).

차례: ① strip.py <base.glb> <body-front.glb> → ② 힉스필드 3d_rigging(height_meters 1.2, 움직임 없음)에 올린다
→ ③ transplant.py <base.glb> <뼈대를 입힌 glb> <새 base.glb> → ④ rigcheck.py <새 base.glb> 로 손 살이 손뼈에 묶였는지 본다
→ ⑤ 원본 나무의 avatar/body/ 에 넣고 tools/assets 로 빌드·올리기. numpy·pillow 가 필요하다.
"""
import io
import json
import struct
import sys

import numpy as np
from PIL import Image
SRC, OUT = sys.argv[1:3]
f=open(SRC,'rb').read()
l=struct.unpack('<I',f[12:16])[0]; j=json.loads(f[20:20+l]); B=f[20+l+8:]
def acc(i):
    a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]
    n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
    dt={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8}[a['componentType']]
    off=bv.get('byteOffset',0)+a.get('byteOffset',0); st=bv.get('byteStride'); w=np.dtype(dt).itemsize*n
    if st and st!=w:
        raw=np.frombuffer(B,np.uint8,st*a['count'],off).reshape(a['count'],st)[:,:w]
        return np.frombuffer(raw.tobytes(),dt).reshape(a['count'],n).copy()
    return np.frombuffer(B,dt,a['count']*n,off).reshape(a['count'],n).copy()
p=j['meshes'][0]['primitives'][0]
P=acc(p['attributes']['POSITION']); N=acc(p['attributes']['NORMAL']); UV=acc(p['attributes']['TEXCOORD_0']); I=acc(p['indices']).astype(np.uint32).reshape(-1)
node=[n for n in j['nodes'] if 'mesh' in n][0]; print('mesh node',{k:v for k,v in node.items() if k in('translation','rotation','scale','matrix')}, 'verts',len(P),'tris',len(I)//3)
rot=lambda V: np.stack([-V[:,2],V[:,1],V[:,0]],1).astype(np.float32)   # 옛 +x(정면) → 새 +z
P2,N2=rot(P),rot(N)
bv=j['bufferViews'][j['images'][1]['bufferView']]
img=Image.open(io.BytesIO(B[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']])).convert('RGB'); print('texture',img.size)
o=io.BytesIO(); img.save(o,'PNG',optimize=True); png=o.getvalue()
chunks=[]; views=[]; off=0
def add(data,target=None):
    global off
    pad=(-len(data))%4; views.append({'buffer':0,'byteOffset':off,'byteLength':len(data),**({'target':target} if target else {})}); chunks.append(data+b'\0'*pad); off+=len(data)+pad; return len(views)-1
vp=add(P2.tobytes(),34962); vn=add(N2.tobytes(),34962); vu=add(UV.astype(np.float32).tobytes(),34962); vi=add(I.tobytes(),34963); vt=add(png)
g={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':'body','mesh':0}],
 'meshes':[{'name':'body','primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],
 'materials':[{'name':'body','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':0.6}}],
 'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987}],'images':[{'bufferView':vt,'mimeType':'image/png'}],
 'accessors':[{'bufferView':vp,'componentType':5126,'count':len(P2),'type':'VEC3','min':P2.min(0).tolist(),'max':P2.max(0).tolist()},
              {'bufferView':vn,'componentType':5126,'count':len(N2),'type':'VEC3'},{'bufferView':vu,'componentType':5126,'count':len(UV),'type':'VEC2'},
              {'bufferView':vi,'componentType':5125,'count':len(I),'type':'SCALAR'}],
 'bufferViews':views,'buffers':[{'byteLength':off}]}
js=json.dumps(g,separators=(',',':')).encode(); js+=b' '*((-len(js))%4); bin_=b''.join(chunks)
out=b'glTF'+struct.pack('<II',2,12+8+len(js)+8+len(bin_))+struct.pack('<I',len(js))+b'JSON'+js+struct.pack('<I',len(bin_))+b'BIN\0'+bin_
open(OUT,'wb').write(out); print('wrote',len(out),'bytes; bbox',P2.min(0).round(3),P2.max(0).round(3))
