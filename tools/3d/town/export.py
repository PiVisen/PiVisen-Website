"""Pack the town for the web page: town.bin (gzip) + light pictures. Runs in Blender's Python because of the sign text."""
import os; os.environ['CULL']='1'
import bl, numpy as np, json, gzip, sys, struct
from bl import T, np
from meshlib import Mesh
import actors as A
s,O=bl.scene(False,64,64,1); uv=np.load('uv.npz'); P=bl.PARTS
SD,SN=2.0,6.0; Q=2047
def glow_id(mat,g):
    if mat=='winL': return 50 if g==120 else (1+g%50 if g else 0)
    if mat=='winC': return 51+g%50 if g else 0
    if mat=='tint': return 255
    return g
def rgb(m): 
    h='FFFFFF' if m=='tint' else T.PAL[m]; return [int(h[i:i+2],16) for i in(0,2,4)]
def tri(f): return [(f[0],f[i],f[i+1]) for i in range(1,len(f)-1)]
def lightfix(L,F):
    L=L.copy()
    for _ in range(3):
        bad=L.max(1)<1e-3; add=np.zeros_like(L); cnt=np.zeros(len(L))
        for f in F:
            b=bad[f]
            if b.any() and not b.all():
                g=[i for i,q in zip(f,b) if not q]; mv=L[g].mean(0)
                for i,q in zip(f,b):
                    if q: add[i]+=mv; cnt[i]+=1
        k=cnt>0; L[k]=add[k]/cnt[k,None]
    return L
enc=lambda L,S:np.clip(np.sqrt(np.clip(L,0,None)/S)*255+.5,0,255).astype(np.uint8)
def pack(m,kind,UV=None,LD=None,LN=None,concave=None):
    V=np.concatenate(m.V); N=np.concatenate(m.N); key={}; idx=[]; vi=[]; col=[]; uvs=[]; k=0; mesh=O[m.name].data if m.name in O else None
    tris=None
    if mesh is not None:
        mesh.calc_loop_triangles(); n=len(mesh.loop_triangles); lt=np.empty(n*3,np.int32); mesh.loop_triangles.foreach_get('loops',lt); pt=np.empty(n,np.int32); mesh.loop_triangles.foreach_get('polygon_index',pt); lv=np.empty(len(mesh.loops),np.int32); mesh.loops.foreach_get('vertex_index',lv); it=[(pt[i],[(lv[l],l) for l in lt[3*i:3*i+3]]) for i in range(n)]
    else:
        it=[(fi,[(v,0) for v in t]) for fi,f in enumerate(m.F) for t in tri(f)]
    for fi,t in it:
        c=tuple(rgb(m.M[fi]))+(glow_id(m.M[fi],m.G[fi]),)
        for v,l in t:
            u=(round(float(UV[l][0])*65535),round(float(UV[l][1])*65535)) if UV is not None else (0,0); q=(int(v),c,u)
            if q not in key: key[q]=len(vi); vi.append(int(v)); col.append(c); uvs.append(u)
            idx.append(key[q])
    vi=np.array(vi); pos=np.round(V[vi]*Q).astype(np.int32); assert abs(pos).max()<32767,(m.name,abs(pos).max()); pos=np.stack([pos[:,0],pos[:,2],-pos[:,1],0*pos[:,0]],1).astype(np.int16)
    nn=N[vi]; nr=np.round(np.stack([nn[:,0],nn[:,2],-nn[:,1],0*nn[:,0]],1)*127).astype(np.int8); a=dict(pos=pos,nor=nr,col=np.array(col,np.uint8))
    if UV is not None: a['uv']=np.array(uvs,np.uint16)
    if LD is not None: a['ld']=np.concatenate([enc(LD[vi],SD),np.zeros((len(vi),1),np.uint8)],1); a['ln']=np.concatenate([enc(LN[vi],SN),np.zeros((len(vi),1),np.uint8)],1)
    a['idx']=np.array(idx,np.uint32 if len(vi)>65535 else np.uint16); return a
parts={}
for k in('ground','marks','townT','roofT'): parts[k]=pack(P[k],'T',UV=uv[k])
def vl(m,k): return np.load(f'bk/{m}V_{k}.npy')
for k in('townV','roofV'): parts[k]=pack(P[k],'V',LD=lightfix(vl('d',k),P[k].F),LN=lightfix(vl('n',k),P[k].F))
parts['glass']=pack(T.GLASS,'A')
def act(name,fn,*a):
    m=Mesh(name); fn(m,*a); parts['a_'+name]=pack(m,'A')
T.PAL['tint']='FFFFFF'
act('car',A.car,'tint'); act('rickshaw',A.rickshaw); act('pickup',A.pickup,'tint'); act('bike',A.bike,'tint'); act('camhead',A.camhead); act('pilens',A.pilens); act('cat',A.cat)
for n,m in A.person_parts().items(): m.M=['tint' if x=='white' else x for x in m.M]; parts['p_'+n]=pack(m,'A')
b=Mesh('puff'); b.blob(0,0,0,.2,'grey',3,sub=2,amp=.2); parts['a_puff']=pack(b,'A')
b=Mesh('ball'); b.sph(0,0,0,.05,'yellow',n=10,m=6); parts['a_ball']=pack(b,'A')
head={'q':Q,'sd':SD,'sn':SN,'parts':{},'cams':[[n,[round(x,3),round(z,3),round(-y,3)],r] for n,(x,y,z),r in T.CAMS],'lamps':[[round(x,3),round(z,3),round(-y,3)] for x,y,z in T.LAMPS]}
blob=b''
for k,a in parts.items():
    d={'v':len(a['pos']),'i':len(a['idx']),'i32':int(a['idx'].dtype==np.uint32)}
    for n,x in a.items():
        blob+=b'\0'*(-len(blob)%4); d[n]=len(blob); blob+=x.tobytes()
    head['parts'][k]=d
def small(m,S):
    a=np.load(f'bk/{m}P.npy'); h,w=a.shape[0]//2*2,a.shape[1]//2*2; a=a[:h,:w].reshape(h//2,2,w//2,2,3).mean((1,3)); return enc(a,S)
pd,pn=small('d',SD),small('n',SN); pr={'w':pd.shape[1],'h':pd.shape[0]}
for n,x in(('d',pd),('n',pn)): blob+=b'\0'*(-len(blob)%4); pr[n]=len(blob); blob+=x.tobytes()
head['probe']=pr
js=json.dumps(head,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); raw=struct.pack('<II',0x4E575450,len(js))+js+blob; gz=gzip.compress(raw,9)
os.makedirs('web',exist_ok=True); open('web/town.bin','wb').write(gz); print('vertices',sum(d['v'] for d in head['parts'].values()),'raw',len(raw),'gz',len(gz)); print({k:d['v'] for k,d in head['parts'].items()}); print('probe',pr)
from PIL import Image
if len(sys.argv)<2 or sys.argv[1]!='nopic':
    for n,S in(('dA',SD),('dB',SD),('nA',SN),('nB',SN)):
        a=enc(np.load(f'bk/{n}.npy')[...,:3],S); im=Image.fromarray(a); print(n,a.shape,'clipped %.4f'%(a==255).mean())
        for size,tag,q in((2048,'2k',86),(1024,'1k',84)):
            (im if im.width==size else im.resize((size,size),Image.LANCZOS)).save(f'web/{n}-{tag}.webp',quality=q,method=6); print('  ',tag,os.path.getsize(f'web/{n}-{tag}.webp'))

