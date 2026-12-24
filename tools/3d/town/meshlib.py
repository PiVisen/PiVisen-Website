"""Small mesh builder: every primitive is made directly from numbers (fast, light, clean normals)."""
import math, random
import numpy as np
D=math.radians
FLATLIT={'winD','winL','winC','scr','fridge','lampH','ceil','sign','signT','strip'}
def rotz(a): c,s=math.cos(a),math.sin(a); return np.array([[c,-s,0,0],[s,c,0,0],[0,0,1,0],[0,0,0,1]],float)
def rotx(a): c,s=math.cos(a),math.sin(a); return np.array([[1,0,0,0],[0,c,-s,0],[0,s,c,0],[0,0,0,1]],float)
def roty(a): c,s=math.cos(a),math.sin(a); return np.array([[c,0,s,0],[0,1,0,0],[-s,0,c,0],[0,0,0,1]],float)
def tr(x,y,z): m=np.eye(4); m[:3,3]=(x,y,z); return m
def scl(x,y=None,z=None):
    y=x if y is None else y; z=x if z is None else z; return np.diag([x,y,z,1.0])
class Mesh:
    def __init__(s,name): s.name=name; s.V=[]; s.N=[]; s.F=[]; s.M=[]; s.G=[]; s.L=[]; s.n=0; s.st=[np.eye(4)]
    # --- transform stack
    def at(s,x=0,y=0,z=0,rz=0,rx=0,ry=0,sc=None):
        m=s.st[-1]@tr(x,y,z)@rotz(rz)@roty(ry)@rotx(rx)
        if sc is not None: m=m@(scl(*sc) if isinstance(sc,(tuple,list)) else scl(sc))
        s.st.append(m); return s
    def __enter__(s): return s
    def __exit__(s,*a): s.st.pop()
    def add(s,V,N,F,mat,glow=0,lm=None):
        T=s.st[-1]; V=np.asarray(V,float); N=np.asarray(N,float)
        W=V@T[:3,:3].T+T[:3,3]; NM=np.linalg.inv(T[:3,:3]).T; Q=N@NM.T; Q/=np.maximum(1e-9,np.linalg.norm(Q,axis=1,keepdims=True))
        s.V.append(W); s.N.append(Q); b=s.n
        flip=np.linalg.det(T[:3,:3])<0
        for i,f in enumerate(F):
            f=[b+k for k in f]; s.F.append(f[::-1] if flip else f); s.M.append(mat if isinstance(mat,str) else mat[i]); s.G.append(glow)
        # big faces get their light from a picture ('T'), small things from their corners ('V')
        if lm is None:
            A=0
            for f in F:
                P=W[f]; a=np.zeros(3)
                for i in range(1,len(f)-1): a+=np.cross(P[i]-P[0],P[i+1]-P[0])
                A=max(A,np.linalg.norm(a)/2)
            one=mat if isinstance(mat,str) else mat[0]
            lm='T' if A>=.30 and one not in FLATLIT else 'V'
        s.L+=[lm]*len(F)
        s.n+=len(V)
    def part(s,flag,name):
        o=Mesh(name); V=np.concatenate(s.V); N=np.concatenate(s.N); I=[i for i,l in enumerate(s.L) if l==flag]
        used=np.unique(np.concatenate([s.F[i] for i in I])); mp=np.full(len(V),-1); mp[used]=np.arange(len(used))
        o.V=[V[used]]; o.N=[N[used]]; o.n=len(used); o.F=[[int(mp[k]) for k in s.F[i]] for i in I]; o.M=[s.M[i] for i in I]; o.G=[s.G[i] for i in I]; o.L=[flag]*len(I); return o
    # --- box: base centre (x,y,z0), size; b = rounded edge; skip = faces left out ('b' bottom, 't' top, 'n','s','e','w')
    def box(s,x,y,z,sx,sy,sz,mat,b=.02,skip='b',glow=0,top=None):
        h=(sx/2,sy/2,sz/2); b=min(b,.49*min(sx,sy,sz)); c=(x,y,z+sz/2)
        fn={'e':(0,1),'w':(0,-1),'n':(1,1),'s':(1,-1),'t':(2,1),'b':(2,-1)}
        off={fn[k] for k in skip}
        V=[];N=[];ix={}
        for a in range(3):
            for sg in(-1,1):
                o=[k for k in range(3) if k!=a]
                for s1 in(-1,1):
                    for s2 in(-1,1):
                        p=[0,0,0]; p[a]=sg*h[a]
                        i1=0 if (o[0],s1) in off else b; i2=0 if (o[1],s2) in off else b
                        p[o[0]]=s1*(h[o[0]]-i1); p[o[1]]=s2*(h[o[1]]-i2)
                        n=[0,0,0]; n[a]=sg; g=[0,0,0]; g[a]=sg; g[o[0]]=s1; g[o[1]]=s2
                        ix[(a,tuple(g))]=len(V); V.append([p[k]+c[k] for k in range(3)]); N.append(n)
        F=[];FM=[]
        def quad(q,nv,m):
            a_,b_,c_=[np.array(V[q[k]]) for k in range(3)]
            nn=np.cross(b_-a_,c_-a_)
            F.append(q if np.dot(nn,nv)>0 else q[::-1]); FM.append(m)
        for a in range(3):
            for sg in(-1,1):
                if (a,sg) in off: continue
                o=[k for k in range(3) if k!=a]; q=[]
                for s1,s2 in((-1,-1),(1,-1),(1,1),(-1,1)):
                    g=[0,0,0]; g[a]=sg; g[o[0]]=s1; g[o[1]]=s2; q.append(ix[(a,tuple(g))])
                nv=[0,0,0]; nv[a]=sg; quad(q,nv,top if (top and a==2 and sg==1) else mat)
        if b>0:
            for a in range(3):          # edges run along axis a
                o=[k for k in range(3) if k!=a]
                for s1 in(-1,1):
                    for s2 in(-1,1):
                        if (o[0],s1) in off or (o[1],s2) in off: continue
                        q=[]
                        for sa,ax in((-1,o[0]),(1,o[0]),(1,o[1]),(-1,o[1])):
                            g=[0,0,0]; g[a]=sa; g[o[0]]=s1; g[o[1]]=s2; q.append(ix[(ax,tuple(g))])
                        nv=[0,0,0]; nv[o[0]]=s1; nv[o[1]]=s2
                        quad(q,nv,top if (top and 2 in o and (nv[2]==1)) else mat)
            for g in [(i,j,k) for i in(-1,1) for j in(-1,1) for k in(-1,1)]:
                if any((a,g[a]) in off for a in range(3)): continue
                quad([ix[(a,g)] for a in range(3)],g,mat)
        # drop vertices that no face uses
        used=sorted({i for f in F for i in f}); mp={k:i for i,k in enumerate(used)}
        s.add([V[i] for i in used],[N[i] for i in used],[[mp[i] for i in f] for f in F],FM,glow)
    # --- one flat rectangle standing upright, facing -y (local), centre bottom at (x,y,z)
    def pane(s,x,y,z,w,h,mat,glow=0): s.add([[x-w/2,y,z],[x+w/2,y,z],[x+w/2,y,z+h],[x-w/2,y,z+h]],[[0,-1,0]]*4,[[0,1,2,3]],mat,glow)
    def flat(s,x,y,z,w,h,mat,glow=0,rz=0):
        c,q=math.cos(rz),math.sin(rz); P=[(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]
        s.add([[x+c*a-q*b,y+q*a+c*b,z] for a,b in P],[[0,0,1]]*4,[[0,1,2,3]],mat,glow)
    # --- cylinder / cone, standing on (x,y,z); b = rounded rim
    def cyl(s,x,y,z,r,h,mat,n=14,r2=None,b=0,caps='t',glow=0,topmat=None):
        r2=r if r2 is None else r2; sl=(r-r2)/h; nz=sl/math.sqrt(1+sl*sl); nr=1/math.sqrt(1+sl*sl)
        V=[];N=[];F=[];FM=[]
        def ring(rr,zz,nn):
            i=len(V)
            for k in range(n):
                a=2*math.pi*k/n; V.append([x+rr*math.cos(a),y+rr*math.sin(a),z+zz]); N.append([nn[0]*math.cos(a),nn[0]*math.sin(a),nn[1]])
            return i
        def band(i,j,m):
            for k in range(n): F.append([i+k,i+(k+1)%n,j+(k+1)%n,j+k]); FM.append(m)
        lo=ring(r,b if (b and 'b' in caps) else 0,(nr,nz)); hi=ring(r2,h-(b if 't' in caps else 0),(nr,nz)); band(lo,hi,mat)
        tm=topmat or mat
        if 't' in caps and r2>1e-4:
            t=ring(max(r2-b,1e-3),h,(0,1))
            if b: band(hi,t,tm)
            F.append(list(range(t,t+n))); FM.append(tm)
        if 'b' in caps and r>1e-4:
            t=ring(max(r-b,1e-3),0,(0,-1))
            if b: band(t,lo,mat)
            F.append(list(range(t,t+n))[::-1]); FM.append(mat)
        s.add(V,N,F,FM,glow,'V')
    # --- surface of revolution: profile [(r,z),...] bottom to top, smooth
    def lathe(s,x,y,z,prof,mat,n=16,glow=0,sharp=()):
        P=[(max(r,1e-4),q) for r,q in prof]; V=[];N=[];F=[];rows=[]
        nrm=[]
        for i in range(len(P)-1):
            dr=P[i+1][0]-P[i][0]; dz=P[i+1][1]-P[i][1]; l=math.hypot(dr,dz) or 1; nrm.append((dz/l,-dr/l))
        def ring(i,nn):
            a0=len(V)
            for k in range(n):
                a=2*math.pi*k/n; V.append([x+P[i][0]*math.cos(a),y+P[i][0]*math.sin(a),z+P[i][1]]); N.append([nn[0]*math.cos(a),nn[0]*math.sin(a),nn[1]])
            return a0
        for i in range(len(P)-1):
            def vn(j):
                if j in sharp or j==0 or j==len(P)-1: return nrm[i]
                a,b_=nrm[j-1],nrm[j]; c=(a[0]+b_[0],a[1]+b_[1]); l=math.hypot(*c) or 1; return (c[0]/l,c[1]/l)
            if i==0 or i in sharp: lo=ring(i,vn(i))
            hi=ring(i+1,vn(i+1))
            for k in range(n): F.append([lo+k,lo+(k+1)%n,hi+(k+1)%n,hi+k])
            lo=hi
        s.add(V,N,F,mat,glow,'V')
    def sph(s,x,y,z,r,mat,n=14,m=9,sc=(1,1,1),glow=0,lo=0.0):
        with s.at(x,y,z,sc=sc): s.lathe(0,0,0,[(r*math.sin(math.pi*(lo+(1-lo)*i/m)),-r*math.cos(math.pi*(lo+(1-lo)*i/m))) for i in range(m+1)],mat,n,glow)
    def blob(s,x,y,z,r,mat,seed=0,amp=.16,sub=2,sc=(1,1,1)):
        """lumpy tree crown from an icosphere"""
        t=(1+5**.5)/2; V=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]]
        F=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]]
        V=[np.array(v,float)/np.linalg.norm(v) for v in V]
        for _ in range(sub):
            G=[];E={}
            def mid(a,b):
                k=(min(a,b),max(a,b))
                if k not in E: q=V[a]+V[b]; E[k]=len(V); V.append(q/np.linalg.norm(q))
                return E[k]
            for a,b,c in F: ab,bc,ca=mid(a,b),mid(b,c),mid(c,a); G+=[[a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]]
            F=G
        rnd=random.Random(seed); W=[np.array([rnd.gauss(0,1) for _ in range(3)]) for _ in range(7)]; W=[w/np.linalg.norm(w) for w in W]
        P=[v*r*(1+amp*(max(max(0,float(v@w))**6 for w in W)*1.6-.55)) for v in V]
        P=np.array(P); N=np.zeros_like(P)
        for f in F:
            q=np.cross(P[f[1]]-P[f[0]],P[f[2]]-P[f[0]])
            for i in f: N[i]+=q
        with s.at(x,y,z,sc=sc): s.add(P,N,F,mat,0,'V')
    # --- straight extrusion of a 2D outline. pts are (x,z) seen from the front (counter-clockwise), thickness along y, centred
    def slab(s,pts,t,mat,y=0,b=0,front=None,smooth=None,skip=()):
        n=len(pts); A=[[p[0],y-t/2,p[1]] for p in pts]; B=[[p[0],y+t/2,p[1]] for p in pts]
        s.add(A,[[0,-1,0]]*n,[list(range(n))],front or mat); s.add(B,[[0,1,0]]*n,[list(range(n))[::-1]],mat)
        for i in range(n):
            if i in skip: continue
            j=(i+1)%n; dx,dz=pts[j][0]-pts[i][0],pts[j][1]-pts[i][1]; l=math.hypot(dx,dz) or 1; nv=[dz/l,0,-dx/l]
            s.add([A[i],A[j],B[j],B[i]],[nv]*4,[[3,2,1,0]],mat)
    # --- flat plate from a plan outline (x,y), standing from z to z+h, rounded top edge
    def plate(s,pts,z,h,mat,side=None,b=.03,smooth=True,glow=0):
        P=np.array(pts,float); n=len(P); side=side or mat
        e=np.roll(P,-1,0)-P; en=np.stack([e[:,1],-e[:,0]],1); en/=np.linalg.norm(en,axis=1,keepdims=True); vn=en+np.roll(en,1,0); vn/=np.linalg.norm(vn,axis=1,keepdims=True)
        k=1/np.maximum(.4,(vn*en).sum(1)); I=P-vn*(b*k)[:,None]
        top=[[p[0],p[1],z+h] for p in I]; s.add(top,[[0,0,1]]*n,[list(range(n))],mat,glow)
        V=[];N=[];F=[];M=[]
        if smooth:
            for i in range(n): V+= [[P[i][0],P[i][1],z],[P[i][0],P[i][1],z+h-b],[I[i][0],I[i][1],z+h]]; N+=[[vn[i][0],vn[i][1],0]]*2+[[0,0,1]]
            for i in range(n):
                j=(i+1)%n; F.append([3*i,3*j,3*j+1,3*i+1]); M.append(side); F.append([3*i+1,3*j+1,3*j+2,3*i+2]); M.append(mat)
        else:
            for i in range(n):
                j=(i+1)%n; q=len(V); nv=[en[i][0],en[i][1],0]
                V+=[[*P[i],z],[*P[j],z],[*P[j],z+h-b],[*P[i],z+h-b],[*I[i],z+h],[*I[j],z+h]]; N+=[nv]*4+[[0,0,1]]*2
                F.append([q,q+1,q+2,q+3]); M.append(side); F.append([q+3,q+2,q+5,q+4]); M.append(mat)
        s.add(V,N,F,M,glow)
    def tube(s,pts,r,mat,n=6,glow=0):
        P=[np.array(p,float) for p in pts]; V=[];N=[];F=[]
        up=np.array([0,0,1.0])
        for i,p in enumerate(P):
            d=(P[min(i+1,len(P)-1)]-P[max(i-1,0)]); d/=np.linalg.norm(d); u=np.cross(d,up); u=u/np.linalg.norm(u) if np.linalg.norm(u)>1e-6 else np.array([1.0,0,0]); w=np.cross(u,d)
            for k in range(n):
                a=2*math.pi*k/n; q=u*math.cos(a)+w*math.sin(a); V.append(p+q*r); N.append(q)
        for i in range(len(P)-1):
            for k in range(n): F.append([i*n+k,(i+1)*n+k,(i+1)*n+(k+1)%n,i*n+(k+1)%n])
        s.add(V,N,F,mat,glow,'V')
def keep(m,mask):
    V=m.V[0]; N=m.N[0]; I=np.nonzero(mask)[0]; used=np.unique(np.concatenate([m.F[i] for i in I])); mp=np.full(len(V),-1); mp[used]=np.arange(len(used))
    o=Mesh(m.name); o.V=[V[used]]; o.N=[N[used]]; o.n=len(used); o.F=[[int(mp[k]) for k in m.F[i]] for i in I]; o.M=[m.M[i] for i in I]; o.G=[m.G[i] for i in I]; o.L=[m.L[i] for i in I]; return o
def rrect(x0,y0,x1,y1,r,n=6):
    """rounded rectangle outline, counter-clockwise. r may be one number or (sw,se,ne,nw)"""
    R=r if isinstance(r,(tuple,list)) else (r,)*4; o=[]
    for (cx,cy,a0),q in zip(((x0,y0,180),(x1,y0,270),(x1,y1,0),(x0,y1,90)),R):
        if q<=0: o.append((cx,cy)); continue
        ox=cx+q if cx==x0 else cx-q; oy=cy+q if cy==y0 else cy-q
        for i in range(n+1):
            a=D(a0+90*i/n); o.append((ox+q*math.cos(a),oy+q*math.sin(a)))
    return o
def arch(w,h,W,H,n=9,point=.0,x=0):
    """wall W x H with a doorway w x h (h = top of the arch). point>0 gives a pointed (Mughal) arch"""
    r=w/2; spring=h-r*(1+point); P=[(x+W/2,0),(x+W/2,H),(x-W/2,H),(x-W/2,0),(x-r,0)]
    for i in range(2*n+1):
        t=i/(2*n); a=math.pi*(1-t); u=math.cos(a); v=math.sin(a)*(1+point*(1-abs(u))**1.2); P.append((x+r*u,spring+r*v))
    P.append((x+r,0)); return P
