"""lib.py : reads the MakeHuman base body and makes bodies, fitted clothes and pictures from it."""
import json,os,numpy as np,bpy
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from PIL import Image
S=os.path.dirname(os.path.abspath(__file__)); M=S+'/mh/usr/share/makehuman/data'
B=np.load(M+'/3dobjs/base.npz',allow_pickle=True); C0=B['coord'].astype(float); FV=B['fvert'].astype(int); FU=B['fuvs'].astype(int); TC=B['texco'].astype(float); GR=B['group'].astype(int)
_s=b''.join(B['fgstr']).decode(); _g=B['fgidx']; GN=[_s[a:(_g[i+1] if i+1<len(_g) else None)] for i,a in enumerate(_g)]
T=np.load(M+'/targets.npz',allow_pickle=True); TF=set(T.files)
RIG=json.load(open(M+'/rigs/default.mhskel')); WD=json.load(open(M+'/rigs/default_weights.mhw'))['weights']
NB=13; NV=len(C0)
# ------------------------------------------------------------------ weights on the 13 bones of the recorded walk
def red(n):
    b=n.split('.')[0]; o=5 if n.endswith('.L') else 0
    if b in('root','pelvis','spine05','spine04'): return {0:1}
    if b=='spine03': return {0:.45,1:.55}
    if b in('spine02','spine01','breast','clavicle'): return {1:1}
    if b=='shoulder01': return {1:.55,6+o:.45}
    if b=='neck01': return {1:.5,2:.5}
    if b=='neck02': return {1:.2,2:.8}
    if b.startswith('upperarm'): return {6+o:1}
    if b.startswith(('lowerarm','wrist','metacarpal','finger')): return {7+o:1}
    if b.startswith('upperleg'): return {3+o:1}
    if b.startswith('lowerleg'): return {4+o:1}
    if b.startswith(('foot','toe')): return {5+o:1}
    return {2:1}
W0=np.zeros((NV,NB)); HAND=np.zeros(NV); FING=np.zeros((NV,24)); FINGN=[]
for n,l in WD.items():
    a=np.array(l,float).reshape(-1,2); i=a[:,0].astype(int); w=a[:,1]
    for b,k in red(n).items(): np.add.at(W0[:,b],i,w*k)
    if n.startswith(('wrist','metacarpal','finger')): np.add.at(HAND,i,w)
    if n.startswith('finger') and n[6] in '2345': FING[i,(12 if n.endswith('.L') else 0)+(int(n[6])-2)*3+int(n[8])-1]+=w
W0/=np.maximum(W0.sum(1,keepdims=True),1e-9)
def joints(P): return {k:P[v].mean(0) for k,v in RIG['joints'].items()}
def head(J,b): return J[RIG['bones'][b]['head']]
def tail(J,b): return J[RIG['bones'][b]['tail']]
# ------------------------------------------------------------------ body shapes
def add(P,n,w):
    n='targets/'+n
    if w>1e-6 and n+'.index' in TF: P[T[n+'.index']]+=w*T[n+'.vector']*1e-3
def tri3(x): return {'min':max(0,1-2*x),'average':1-abs(2*x-1),'max':max(0,2*x-1)}
def body(g,age,muscle=.5,weight=.5,height=.5,race=(.6,.15,.25),ideal=.4):
    P=C0.copy(); A=[('baby',1),('child',10.6),('young',25),('old',90)]; aw={}
    for (a,x),(b,y) in zip(A,A[1:]):
        if x<=age<=y: t=(age-x)/(y-x); aw={a:1-t,b:t}; break
    for a,wa in aw.items():
        for r,wr in zip(('caucasian','asian','african'),race): add(P,f'macrodetails/{r}-{g}-{a}',wa*wr)
        for m,wm in tri3(muscle).items():
            for k,wk in tri3(weight).items():
                q=wa*wm*wk; add(P,f'macrodetails/universal-{g}-{a}-{m}muscle-{k}weight',q)
                for h,wh in (('min',max(0,1-2*height)),('max',max(0,2*height-1))): add(P,f'macrodetails/height/{g}-{a}-{m}muscle-{k}weight-{h}height',q*wh)
                add(P,f'macrodetails/proportions/{g}-{a}-{m}muscle-{k}weight-idealproportions',q*ideal)
    return P
def rot(axis,a):
    x,y,z=axis/np.linalg.norm(axis); c,s=np.cos(a),np.sin(a); C=1-c
    return np.array([[c+x*x*C,x*y*C-z*s,x*z*C+y*s],[y*x*C+z*s,c+y*y*C,y*z*C-x*s],[z*x*C-y*s,z*y*C+x*s,c+z*z*C]])
def between(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); v=np.cross(a,b); s=np.linalg.norm(v); return np.eye(3) if s<1e-8 else rot(v,np.arctan2(s,a@b))
def curl(P):
    """relaxed hands: bend the fingers a little"""
    J=joints(P); Q=P.copy()
    for side,o in (('R',0),('L',12)):
        ax=head(J,'finger5-1.'+side)-head(J,'finger2-1.'+side); thumb=tail(J,'finger1-3.'+side); tip=tail(J,'finger3-3.'+side); p=head(J,'finger3-1.'+side)
        if np.linalg.norm(rot(ax,.4)@(tip-p)+p-thumb)>np.linalg.norm(rot(ax,-.4)@(tip-p)+p-thumb): ax=-ax
        for f in range(4):
            A=np.eye(3); t=np.zeros(3)
            for s,a in enumerate((.42,.55,.35)):
                h=head(J,f'finger{f+2}-{s+1}.{side}'); R=rot(ax,a+.05*f); t=A@(h-R@h)+t; A=A@R
                w=FING[:,o+f*3+s][:,None]; Q+=w*((P@A.T+t)-P)
    return Q
def rest(P,abd=6):
    """joints of the 13 bones in the standing A pose, and the turn that brings each bone to the zero pose (arms and legs straight down)"""
    J=joints(P); H=np.zeros((NB,3)); E={}
    for o,s in ((0,'R'),(5,'L')):
        H[3+o]=head(J,'upperleg01.'+s); H[4+o]=head(J,'lowerleg01.'+s); H[5+o]=head(J,'foot.'+s); H[6+o]=head(J,'upperarm01.'+s); H[7+o]=head(J,'lowerarm01.'+s); E[s]=head(J,'wrist.'+s); E['toe'+s]=tail(J,'toe1-2.'+s); E['heel'+s]=head(J,'foot.'+s)
    H[0]=(H[3]+H[8])/2; H[1]=head(J,'spine02'); H[2]=head(J,'neck01'); A=np.stack([np.eye(3)]*NB); D=np.array([0,-1.,0])
    for o,s,g in ((0,'R',-1),(5,'L',1)):
        A[3+o]=between(H[4+o]-H[3+o],D); A[4+o]=between(H[5+o]-H[4+o],D)
        u=np.array([g*np.sin(np.radians(abd)),-np.cos(np.radians(abd)),0]); A[6+o]=between(H[7+o]-H[6+o],u); u2=np.array([g*np.sin(np.radians(abd*.4)),-1,.10]); A[7+o]=between(A[6+o]@(E[s]-H[7+o]),u2)@A[6+o]
    par=[-1,0,1,0,3,4,1,6,0,8,9,1,11]; h=np.zeros((NB,3)); h[0]=H[0]
    for b in range(1,NB): h[b]=h[par[b]]+A[par[b]]@(H[b]-H[par[b]])
    return H,h,A
def skin(V,W,H,h,A):
    out=np.zeros_like(V)
    for b in range(NB):
        w=W[:,b]; k=w>1e-5; out[k]+=w[k,None]*((V[k]-H[b])@A[b].T+h[b])
    return out
# ------------------------------------------------------------------ meshes
def tris(F):
    F=np.asarray(F); 
    if F.shape[1]==3: return F
    return np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]])
def tri_uv(U): return U if U.shape[1]==3 else np.concatenate([U[:,[0,1,2]],U[:,[0,2,3]]])
def normals(V,F):
    t=tris(F); n=np.cross(V[t[:,1]]-V[t[:,0]],V[t[:,2]]-V[t[:,0]]); o=np.zeros_like(V)
    for i in range(3): np.add.at(o,t[:,i],n)
    return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-12)
def compact(V,F,W,*more):
    u,i=np.unique(F,return_inverse=True); return (V[u],i.reshape(F.shape),W[u],*[m[u] for m in more])
def smooth(V,F,n,k=.5,keep=None):
    E=np.concatenate([F[:,[i,(i+1)%F.shape[1]]] for i in range(F.shape[1])]); E=np.unique(np.sort(E,1),axis=0); E=E[E[:,0]!=E[:,1]]; d=np.zeros(len(V)); np.add.at(d,E.ravel(),1); V=V.copy()
    for _ in range(n):
        s=np.zeros_like(V); np.add.at(s,E[:,0],V[E[:,1]]); np.add.at(s,E[:,1],V[E[:,0]]); q=V+k*(s/np.maximum(d,1)[:,None]-V)
        V=q if keep is None else np.where(keep[:,None],V,q)
    return V
def rim(F,n):
    """vertices on an open edge"""
    E=np.concatenate([F[:,[i,(i+1)%F.shape[1]]] for i in range(F.shape[1])]); E=np.sort(E,1); u,c=np.unique(E,axis=0,return_counts=True); r=np.zeros(n,bool); r[u[c==1].ravel()]=True; return r
def clo(folder,name,P,W=W0):
    """a piece of clothing fitted to body P (MakeHuman's own rule)"""
    p=f'{M}/{folder}/{name}/{name}.mhclo'; sc={}; rows=[]; dele=[]; mode=None
    for l in open(p,errors='replace'):
        s=l.split()
        if not s or s[0][0]=='#': continue
        if s[0]=='verts': mode='v'; continue
        if s[0]=='delete_verts': mode='d'; continue
        if mode=='v' and s[0][0] in '0123456789':
            if len(s)==1: rows.append([float(s[0])]*3+[1,0,0,0,0,0])
            else: rows.append([float(x) for x in s[:9]]+[0]*(9-len(s[:9])))
        elif mode=='d' and s[0][0] in '0123456789':
            i=0
            while i<len(s):
                if i+2<len(s) and s[i+1]=='-': dele+=range(int(s[i]),int(s[i+2])+1); i+=3
                else: dele.append(int(s[i])); i+=1
        elif s[0] in('x_scale','y_scale','z_scale'): sc[s[0][0]]=(int(s[1]),int(s[2]),float(s[3]))
    R=np.array(rows); I=R[:,:3].astype(int); w=R[:,3:6]; d=R[:,6:9]; k=np.array([abs(P[sc[a][0]][j]-P[sc[a][1]][j])/sc[a][2] if a in sc else 1. for j,a in enumerate('xyz')])
    V=(P[I]*w[:,:,None]).sum(1)+d*k; Wc=(W[I]*w[:,:,None]).sum(1); Wc=np.maximum(Wc,0); Wc/=np.maximum(Wc.sum(1,keepdims=True),1e-9)
    b=np.load(p[:-6]+'.npz',allow_pickle=True); clo.fu=b['fuvs'].astype(int); return V,b['fvert'].astype(int),b['texco'].astype(float)[b['fuvs'].astype(int)],Wc,np.array(dele,int)
def islands(F,n):
    """number of the connected piece of every face"""
    p=np.arange(n)
    def f(x):
        while p[x]!=x: p[x]=p[p[x]]; x=p[x]
        return x
    for q in F:
        a=f(q[0])
        for v in q[1:]: p[f(v)]=a
    return np.array([f(q[0]) for q in F])
def decimate(V,F,U,target):
    """fewer triangles, same shape and same picture coordinates"""
    t=tris(F); u=tri_uv(U); k=(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2]); t=t[k]; u=u[k]
    if len(t)<=target: return V,t,u
    me=bpy.data.meshes.new('m'); me.from_pydata(V.tolist(),[],t.tolist()); l=me.uv_layers.new(name='u'); l.data.foreach_set('uv',u.reshape(-1).astype(np.float32)); ob=bpy.data.objects.new('o',me); bpy.context.collection.objects.link(ob)
    m=ob.modifiers.new('d','DECIMATE'); m.ratio=target/len(t); m.use_collapse_triangulate=True; e=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=e.to_mesh(); q.calc_loop_triangles()
    n=len(q.vertices); v=np.empty(n*3,np.float32); q.vertices.foreach_get('co',v); k=len(q.loops); lv=np.empty(k,np.int32); q.loops.foreach_get('vertex_index',lv); lu=np.empty(k*2,np.float32); q.uv_layers[0].data.foreach_get('uv',lu); lt=np.empty(len(q.loop_triangles)*3,np.int32); q.loop_triangles.foreach_get('loops',lt)
    lt=lt.reshape(-1,3); r=(v.reshape(-1,3).astype(float),lv[lt].astype(int),lu.reshape(-1,2)[lt].astype(float)); e.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return r
def near(src,dst,k=3):
    kd=KDTree(len(src)); [kd.insert(p,i) for i,p in enumerate(src)]; kd.balance(); I=np.zeros((len(dst),k),int); D=np.zeros((len(dst),k))
    for i,p in enumerate(dst):
        for j,(c,q,d) in enumerate(kd.find_n(p,k)): I[i,j]=q; D[i,j]=d
    w=1/(D+1e-4); return I,w/w.sum(1,keepdims=True)
# ------------------------------------------------------------------ pictures
def raster(t,uv,A,w,h):
    """draw values A (per corner: triangles x 3 x k) into a picture; uv 0..1, v up"""
    o=np.zeros((h,w,A.shape[2])); m=np.zeros((h,w),bool); X=uv[:,:,0]*w-.5; Y=(1-uv[:,:,1])*h-.5
    for i in range(len(t)):
        x,y=X[i],Y[i]; x0,x1=max(0,int(np.floor(x.min()))),min(w-1,int(np.ceil(x.max()))); y0,y1=max(0,int(np.floor(y.min()))),min(h-1,int(np.ceil(y.max()))); d=(y[1]-y[2])*(x[0]-x[2])+(x[2]-x[1])*(y[0]-y[2])
        if x1<x0 or y1<y0 or abs(d)<1e-12: continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); a=((y[1]-y[2])*(gx-x[2])+(x[2]-x[1])*(gy-y[2]))/d; b=((y[2]-y[0])*(gx-x[2])+(x[0]-x[2])*(gy-y[2]))/d; c=1-a-b; k=(a>-.02)&(b>-.02)&(c>-.02)
        if not k.any(): continue
        o[gy[k],gx[k]]=a[k][:,None]*A[i,0]+b[k][:,None]*A[i,1]+c[k][:,None]*A[i,2]; m[gy[k],gx[k]]=True
    return o,m
def spread(o,m,n=6):
    """fill the empty picture dots next to a drawn part, so nothing bleeds in at the edges"""
    o=o.copy(); m=m.copy()
    for _ in range(n):
        s=np.zeros_like(o); c=np.zeros(m.shape)
        for dy,dx in ((0,1),(0,-1),(1,0),(-1,0),(1,1),(-1,-1),(1,-1),(-1,1)):
            r=np.roll(np.roll(m,dy,0),dx,1); s+=np.roll(np.roll(o,dy,0),dx,1)*r[...,None]; c+=r
        k=(~m)&(c>0); o[k]=s[k]/c[k][:,None]; m|=k
    return o
