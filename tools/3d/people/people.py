"""people.py : the people who walk through the town. Real body shapes (MakeHuman), clothes of Bahawalpur, 13 bones that take a recorded human walk.
   python people.py            -> out/people.npz + out/atlas.png
   python people.py m_kameez   -> only that one (quick look)"""
import sys,time; from lib import *
ONLY=set(a for a in sys.argv[1:]); K=0.0435 # decimetres to town units
t0=time.time(); y0=C0[:,1]; LEG=W0[:,[3,4,5,8,9,10]].sum(1); ARM=W0[:,[6,7,11,12]].sum(1)
def grp(n): k=GR==GN.index(n); return FV[k],TC[FU[k]]
TI,TU=grp('helper-tights'); SK,SU=grp('helper-skirt'); HH,HU=grp('helper-hair'); BO,BU=grp('body')
rs=np.random.RandomState(4)
# ---------------------------------------------------------------- cloth folds: the same numbers move the cloth and shade its picture
def folds(C,kind):
    x,y,z=C.T
    if kind=='skirt': a=np.arctan2(x,z-.15); f=.5*np.sin(9*a+1.3+.22*y)+.33*np.sin(16*a+2-.15*y)+.3*np.sin(5*a+.5*y); return f,.10*np.clip((1.2-y)/4.5,0,1)
    if kind=='legs': s=np.sign(x); cx=np.interp(y,[-8,-3.7,.5],[2.2,1.58,1.1])*s; a=np.arctan2(x-cx,z-.15); f=.5*np.sin(5*a+1+.9*y*s)+.35*np.sin(8*a-1.1*y+s)+.25*np.sin(2.2*y+3*a); return f,.085*np.clip((.2-y)/2.5,0,1)
    if kind=='scarf': a=np.arctan2(x,z-.2); f=.5*np.sin(7*a+1.6*y)+.4*np.sin(11*a-2.2*y+1)+.2*np.sin(3.1*y); return f,.05*np.clip((7.6-y)/2,0,1)
    r=np.abs(x); s=np.hypot(r-1.7,5.25-y); arm=r>2.2; f=np.where(arm,.6*np.sin(3.4*s+2*z)+.5*np.sin(5.6*s-3*z+1),.5*np.sin(2.1*y+1.6*x+1.2*z)+.4*np.sin(3.2*y-2.4*x+2)); return f,np.where(arm,.045,.022*np.clip((5.2-y)/1.5,0,1))
CELL={} # name -> picture (numbers 0..255, 4 channels)
def cloth(name,F,U,kind,w,h,paint=None):
    """a neutral cloth picture; the colour is added in the browser, so one kurta can have many colours"""
    lo,hi=U.reshape(-1,2).min(0),U.reshape(-1,2).max(0); u=(U-lo)/(hi-lo)
    if name not in CELL:
        t=tris(F); pos,m=raster(t,tri_uv(u),C0[t],w,h); C=pos.reshape(-1,3); f,a=folds(C,kind); k=np.clip(a/(a.max()+1e-9),.25,1); s=.87+.15*f*k+.05*np.minimum(0,f+.55)*k*3+rs.normal(0,.010,len(C))
        if paint: s=paint(C,s)
        s=spread(np.clip(s,.12,1).reshape(h,w,1),m); CELL[name]=np.dstack([np.repeat(s*255,3,2),np.full((h,w),255.)])
    return u,name
def edge(v,at,w,k): return 1-k*np.exp(-((v-at)/w)**2)
def paint_top(C,s):
    x,y,z=C.T; f=z>.3; neck=y>5.55
    s=np.where(f&(np.abs(x)<.16)&(y>2.9)&(y<5.7),s*1.05*edge(np.abs(x),.14,.022,.45),s); s=np.where(f&(y>2.84)&(y<2.96)&(np.abs(x)<.16),s*.7,s) # button strip
    for b in(5.35,4.7,4.05,3.4): s=np.where(f&(np.hypot(x,y-b)<.06),.42,s)
    r=np.abs(x); d=np.hypot(r-1.7,5.25-y); return np.where((r>3.9),s*edge(d,3.33,.03,.35),s)*np.where(neck&(r<1.0),edge(y,5.60,.03,.2),1)
def paint_skirt(C,s):
    x,y,z=C.T; a=np.arctan2(x,z-.15); s=s*edge(y,-3.72,.05,.28); return np.where(y<.2,s*edge(np.abs(np.abs(a)-1.57),0,.022,.5),s) # hem and side slits
def paint_legs(C,s): return s*edge(C[:,1],-7.05,.05,.3)*edge(C[:,1],-6.85,.03,.15)
# ---------------------------------------------------------------- skin: warm brown, brows, beard, dark scalp
NOISE=np.asarray(Image.fromarray((rs.rand(256,256)*255).astype(np.uint8)).resize((1024,1024),Image.BICUBIC),float)/255
def isl(U): c=U.mean(1); return (c[:,0]>.635)&(c[:,1]>.145)
HEADF=isl(BU); HB=np.array([[.635,.14],[1.,.86]])
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def skinpic(name,light,dark,k,beard=0,bcol=(30,22,18),hair=(24,19,17),brow=.62,w=190,h=374,tone=(1,.93,.86)):
    if name in CELL: return
    W,H=w*2,h*2; a=Image.open(f'{M}/skins/textures/{light}_diffuse.png').convert('RGB'); b=Image.open(f'{M}/skins/textures/{dark}_diffuse.png').convert('RGB'); q=a.size[0]; bx=(int(HB[0,0]*q),int((1-HB[1,1])*q),int(HB[1,0]*q),int((1-HB[0,1])*q)); rb=b.size[0]; by=(int(HB[0,0]*rb),int((1-HB[1,1])*rb),int(HB[1,0]*rb),int((1-HB[0,1])*rb))
    I=(1-k)*np.asarray(a.crop(bx).resize((W,H),Image.LANCZOS),float)+k*np.asarray(b.crop(by).resize((W,H),Image.LANCZOS),float); I*=np.array(tone)
    t=tris(BO[HEADF]); u=(tri_uv(BU[HEADF])-HB[0])/(HB[1]-HB[0]); pos,m=raster(t,u,C0[t],W,H); x,y,z=pos[...,0],pos[...,1],pos[...,2]; r=np.abs(x); n=NOISE[:H,:W]
    top=np.interp(r,[0,.26,.36,.55,.74,.86],[6.94,6.92,6.72,6.72,7.05,7.32]); B_=ss(.05,-.06,y-top)*ss(-.06,.10,y-np.interp(z,[.4,.7,1.0,1.3],[6.52,6.42,6.22,6.06]))*ss(.12,.42,z)*(1-ss(1.18,.95,np.hypot(x/.30,(y-6.65)/.135)))
    B_=np.where((r<.30)&(y>6.80)&(y<6.98),np.maximum(B_,.9*ss(.30,.22,r)),B_)*beard*(.86+.28*n)*m; bc=np.array(bcol,float); I=I*(1-np.clip(B_,0,1)[...,None])+bc*np.clip(B_,0,1)[...,None]
    yb=np.interp(r,[.08,.2,.36,.5,.64],[7.55,7.60,7.63,7.60,7.52]); e=np.exp(-((y-yb)/np.interp(r,[.08,.3,.64],[.036,.038,.02]))**2)*ss(.08,.16,r)*ss(.68,.56,r)*(z>.8)*brow; I=I*(1-e[...,None])+np.array(hair if beard<2 else bcol,float)*e[...,None]
    line=np.interp(r,[0,.4,.65,.8,1.],[8.02,7.98,7.8,7.4,7.1]); sc=np.maximum(ss(-.06,.10,y-line),ss(.55,.30,z)*ss(6.75,7.05,y))*(1-ss(.70,.78,r)*ss(7.45,7.3,y)*ss(6.8,6.9,y)*(z>.0)); sc=sc*.93*m; I=I*(1-sc[...,None])+np.array(hair,float)*sc[...,None]
    I=spread(I,m,6); im=Image.fromarray(np.clip(I,0,255).astype(np.uint8)).resize((w,h),Image.LANCZOS); CELL[name]=np.dstack([np.asarray(im,float),np.full((h,w),255.)])
    f=HAND[BO].min(1)>.5; lo,hi=BU[f].reshape(-1,2).min(0),BU[f].reshape(-1,2).max(0); bx=(int(lo[0]*q),int((1-hi[1])*q),int(hi[0]*q),int((1-lo[1])*q)); by=[int(v*rb/q) for v in bx]
    I=((1-k)*np.asarray(a.crop(bx).resize((120,60),Image.LANCZOS),float)+k*np.asarray(b.crop(by).resize((120,60),Image.LANCZOS),float))*np.array(tone); CELL[name+'_h']=np.dstack([I,np.full((60,120),255.)])
def grey(I,a,keep):
    """turn a garment picture into neutral cloth: only its creases and seams stay"""
    L=I[...,:3]@np.array([.3,.59,.11]); m=I[...,3]>128 if I.shape[2]>3 else np.ones(L.shape,bool); v=np.percentile(L[m],70)+1e-6; L=.86*(1+keep*(L/v-1)); L=np.clip(L,.18,1.08)
    if a is not None: L=L*(.45+.55*a)
    return np.clip(L,0,1)
def garment(name,w,h,ucs,keep,useao=1):
    key='g_'+name
    if key in CELL: return key
    p=f'{M}/clothes/{name}/{name}'; I=np.asarray(Image.open(p+'_diffuse.png').convert('RGBA').resize((1024,1024),Image.LANCZOS),float); a=None
    if useao and os.path.exists(p+'_ao.png'): a=np.asarray(Image.open(p+'_ao.png').convert('L').resize((1024,1024),Image.LANCZOS),float)/255
    o=np.zeros((1024,1024))
    for (F,U,kp) in ucs: # each region gets its own neutral level
        t=np.arange(len(tri_uv(U))*3).reshape(-1,3); q,m=raster(t,tri_uv(U),np.zeros((len(t),3,1)),1024,1024); J=I.copy(); J[...,3]=m*255; g=grey(J,a,kp); o=np.where(m,g,o); mm=m if 'mm' not in locals() else mm|m
    o=spread(o[...,None],mm,8)[...,0]; im=Image.fromarray((o*255).astype(np.uint8)); CELL[key]=im; return key
# ---------------------------------------------------------------- the parts of one person: (points, faces, picture corners, weights, tint number, cell, triangles)
def off(P,F,d,n=0,keep=None):
    N=normals(P,F); V=P+N*(d[:,None] if np.ndim(d) else d); return smooth(V,F,n,.5,keep) if n else V
def sel(F,U,k): return F[k],U[k]
def part_tights(P,which,loose,tris_,tint,flat=0):
    if which=='top': k=((y0[TI].min(1)>.75)|(ARM[TI].min(1)>.5))&((np.hypot(np.abs(C0[TI][:,:,0])-1.7,5.25-y0[TI]).max(1)<3.62)|(ARM[TI].max(1)<.5))&(y0[TI].max(1)<5.98)
    elif which=='legs': k=(ARM[TI].max(1)<.3)&(y0[TI].max(1)<-2.3)&(y0[TI].min(1)>-7.42)
    elif which=='vest': k=(ARM[TI].max(1)<.30)&(y0[TI].min(1)>.4)&(y0[TI].max(1)<5.72)&~((C0[TI][:,:,2].mean(1)>.35)&(np.abs(C0[TI][:,:,0]).mean(1)<np.interp(y0[TI].mean(1),[.4,3.2,5.7],[.10,.16,.62])))
    F,U=sel(TI,TU,k); V=P.copy(); y=y0
    if which=='top': d=np.where(ARM>.5,np.interp(np.hypot(np.abs(C0[:,0])-1.7,5.25-y),[0,1.2,2.6,3.6],[.10,.20,.24,.20]),np.interp(y,[.7,1.1,1.7,2.6,4.2,5.4,6],[.10,.17,.215,.22,.17,.09,.035]))*loose; n=5
    elif which=='legs': d=np.interp(y,[-7.5,-7.1,-6.4,-5,-3.9,-2.3],[.30,.34,.40,.36,.26,.12])*loose; n=4
    else: d=np.interp(y,[.4,1.6,2.6,4.2,5.4,6],[.33,.31,.34,.29,.21,.11])*loose; n=4
    u,i=np.unique(F,return_inverse=True); i=i.reshape(F.shape); f,a=folds(C0[u],'top' if which!='legs' else 'legs'); full=off(P,TI,np.zeros(NV)); N=normals(P,TI)[u]; X=P[u]+N*d[u][:,None]; X=smooth(X,i,n,.5,None if which!='top' else y0[u]>5.6); X+=N*(f*a*(1 if which!='vest' else .4))[:,None]
    if which=='vest':
        r=rim(F,NV)[u]&(C0[u][:,2]>.35)&(y0[u]>.75)&(y0[u]<5.55)&(np.abs(C0[u][:,0])<1.1); X[r,0]=np.sign(C0[u][r,0])*np.interp(y0[u][r],[.4,3.1,4.6,5.6],[.07,.09,.34,.66])*np.abs(X[:,0]).max()/1.9
    uv,c=cloth({'top':'c_top','legs':'c_legs','vest':'c_vest'}[which],F,U,'legs' if which=='legs' else 'top',*{'top':(256,190),'legs':(170,150),'vest':(120,110)}[which],{'top':paint_top,'legs':paint_legs,'vest':None}[which]); return X,i,uv,W0[u],tint,c,tris_
def part_skirt(P,cut,loose,tris_,tint,name='c_skirt'):
    k=y0[SK].min(1)>cut; F,U=sel(SK,SU,k); u,i=np.unique(F,return_inverse=True); i=i.reshape(F.shape); y=y0[u]; f,a=folds(C0[u],'skirt'); N=normals(P,SK)[u]; N[:,1]*=.3; d=np.interp(y,[-7.4,-3.9,-1,.6],[.36,.30,.24,.20])*loose; X=P[u]+N*d[:,None]; ax=np.array([P[SK][:,:,0].mean(),0,np.median(P[u][y>1][:,2])]); tf=TI[(ARM[TI].max(1)<.3)]; bv=BVHTree.FromPolygons(P.tolist(),tf.tolist())
    for j in np.where(y>-.4)[0]: # near the waist: follow the body, just under the cloth of the upper part at the top
        q=X[j]-ax; q[1]=0; q/=np.linalg.norm(q); o=np.array([ax[0],P[u][j][1],ax[2]]); r=bv.ray_cast(o+q*4,-q,4)
        if r[0] is not None: b=o+q*((np.array(r[0])-o)@q+np.interp(y[j],[-.4,.5,1.1,1.84],[.24,.245,.22,.10])*loose); t=ss(-.4,.5,y[j]); X[j]=X[j]*(1-t)+b*t
    X=smooth(X,i,2,.5,rim(F,NV)[u]); X+=N*(f*a)[:,None]; uv,c=cloth(name,F,U,'skirt',170,130 if cut>-5 else 190,paint_skirt); W=W0[u].copy(); q=.12*ss(.5,-4,y); W=W*(1-q)[:,None]; W[:,0]+=q; return X,i,uv,W,tint,c,tris_
def part_scarf(P,tris_,tint,low=4.25):
    c=C0[BO].mean(1); face=((c[:,0]/.70)**2+((c[:,1]-7.13)/.93)**2<1)&(c[:,2]>np.interp(c[:,1],[6.2,6.55,6.9],[1.12,.95,.35])); k=(y0[BO].min(1)>5.75)&(ARM[BO].max(1)<.2)&(HEADF|(y0[BO].min(1)>5.75))&~face; F,U=sel(BO,BU,k); u,i=np.unique(F,return_inverse=True); i=i.reshape(F.shape); y=y0[u]; f,a=folds(C0[u],'scarf'); X0=smooth(P[u],i,8,.6,None); N=normals(P,BO)[u]; X=X0+N*np.interp(y,[5.7,6.1,6.5,7.2,7.9,8.4],[.62,.54,.40,.24,.24,.27])[:,None]; X=smooth(X,i,6,.5,rim(F,NV)[u]&(y>6.1)); N=normals(X,i); X+=N*(f*a)[:,None]
    t1=c_scarf(F,C0[BO[k]],u); A=(X,i,t1,W0[u],tint,'c_scarf',int(tris_*.6))
    k=(y0[TI].min(1)>3.15+.52*np.abs(C0[TI][:,:,0]).mean(1))&(np.abs(C0[TI][:,:,0]).max(1)<2.95); F,U=sel(TI,TU,k); u,i=np.unique(F,return_inverse=True); i=i.reshape(F.shape); y=y0[u]; f,a=folds(C0[u],'scarf'); N=normals(P,TI)[u]; X=smooth(P[u]+N*np.interp(y,[3.2,4.2,4.8,5.5,6.2],[.30,.32,.34,.36,.52])[:,None],i,5,.5); X+=N*(f*a*1.3)[:,None]; B_=(X,i,c_scarf(F,C0[F],u),W0[u],tint,'c_scarf',int(tris_*.4)); return [A,B_]
def c_scarf(F,C,u):
    """a plain soft cloth picture, wrapped round the head"""
    if 'c_scarf' not in CELL: g=np.arange(110); X,Y=np.meshgrid(g,np.arange(120)); f=.5*np.sin(X*.23+Y*.05)+.4*np.sin(X*.41-Y*.09+1)+.3*np.sin(Y*.17+X*.06); v=np.clip(.86+.13*f*.8+rs.normal(0,.01,f.shape),0,1)*255; CELL['c_scarf']=np.dstack([v,v,v,np.full(v.shape,255.)])
    a=np.arctan2(C[...,0],C[...,2]-.2)/(2*np.pi)+.5; a=np.where(np.ptp(a,axis=1)[:,None]>.5,np.where(a<.5,a+1,a),a); return np.stack([np.clip(a,0,1),np.clip((C[...,1]-4)/4.6,0,1)],-1)
def part_head(P,name,dele,tris_,low=5.72):
    dl=np.zeros(NV,bool); dl[dele]=True; k=HEADF&~dl[BO].all(1)&(y0[BO].min(1)>low); F,U=sel(BO,BU,k); u,i=np.unique(F,return_inverse=True); return P[u],i.reshape(F.shape),(U-HB[0])/(HB[1]-HB[0]),W0[u],0,name,tris_
def part_neck(P,name,dele,tris_,low=4.3):
    dl=np.zeros(NV,bool); dl[dele]=True; k=~HEADF&~dl[BO].all(1)&(y0[BO].min(1)>low)&(ARM[BO].max(1)<.3)
    if not k.any(): return None
    F=BO[k]; hv=np.unique(BO[HEADF]); uv=np.zeros((NV,2)); uv[BO[HEADF].ravel()]=BU[HEADF].reshape(-1,2); q=hv[np.argmin(np.linalg.norm(C0[hv]-np.array([.42,7.0,1.15]),axis=1))]; U=np.broadcast_to(uv[q],F.shape+(2,)).copy(); u,i=np.unique(F,return_inverse=True); return P[u],i.reshape(F.shape),(U-HB[0])/(HB[1]-HB[0]),W0[u],0,name,tris_
def part_hands(P,name,tris_,arm=None):
    k=HAND[BO].min(1)>.5; F,U=sel(BO,BU,k); lo,hi=U.reshape(-1,2).min(0),U.reshape(-1,2).max(0); u,i=np.unique(F,return_inverse=True); return P[u],i.reshape(F.shape),(U-lo)/(hi-lo),W0[u],0,name+'_h',tris_
def part_arms(P,name,dele,tris_):
    """bare arms under short sleeves"""
    dl=np.zeros(NV,bool); dl[dele]=True; k=(ARM[BO].min(1)>.5)&(HAND[BO].max(1)<.98)&~dl[BO].all(1); F=BO[k]; u,i=np.unique(F,return_inverse=True); uv=np.full((len(F),4,2),.5); uv[...,0]=.12+.02*rs.rand(*uv.shape[:2]); return P[u],i.reshape(F.shape),uv,W0[u],0,name+'_h',tris_
def part_clo(P,folder,name,tris_,tint,cell,pic,w,h):
    V,F,U,W,d=clo(folder,name,P); lo,hi=U.reshape(-1,2).min(0),U.reshape(-1,2).max(0); lo=np.maximum(lo,0); hi=np.minimum(hi,1)
    if cell not in CELL:
        im=Image.open(pic).convert('RGBA'); q,r=im.size; im=im.crop((int(lo[0]*q),int((1-hi[1])*r),int(hi[0]*q),int((1-lo[1])*r))).resize((w,h),Image.LANCZOS); CELL[cell]=np.asarray(im,float).copy()
    return (V,F,(U-lo)/(hi-lo),W,tint,cell,tris_),d
def part_garment(P,name,w,h,ttop,tbot,keep=(.5,.8),useao=1):
    V,F,U,W,d=clo('clothes',name,P); isle=islands(F,len(V)); isle=islands(clo.fu,clo.fu.max()+1) if len(np.unique(isle))==1 else isle; cy={}; yy=clo_y(name)
    for q in np.unique(isle): v=yy[np.unique(F[isle==q])]; cy[q]=np.median(v)>.75 and v.min()>-3
    up=np.array([cy[q] for q in isle]); key=garment(name,w,h,[(F[up],U[up],keep[0]),(F[~up],U[~up],keep[1])],keep,useao); lo,hi=np.maximum(U.reshape(-1,2).min(0),0),np.minimum(U.reshape(-1,2).max(0),1)
    if not isinstance(CELL[key],np.ndarray): im=CELL[key]; im=im.crop((int(lo[0]*1024),int((1-hi[1])*1024),int(hi[0]*1024),int((1-lo[1])*1024))).resize((w,h),Image.LANCZOS); g=np.asarray(im,float); CELL[key]=np.dstack([g,g,g,np.full(g.shape,255.)])
    o=[]
    for k,tint,n in ((up,1,ttop),(~up,2,tbot)):
        if k.any(): u,i=np.unique(F[k],return_inverse=True); o.append((V[u],i.reshape(F[k].shape),(U[k]-lo)/(hi-lo),W[u],tint,key,n))
    return o,d
_cy={}
def clo_y(name):
    if name not in _cy: _cy[name]=clo('clothes',name,C0)[0][:,1]
    return _cy[name]
def ball(c,r,n=(10,7),p=2.6):
    """rounded box"""
    a=np.linspace(0,2*np.pi,n[0]+1); b=np.linspace(-np.pi/2,np.pi/2,n[1]); A,B_=np.meshgrid(a,b); s=lambda v:np.sign(v)*np.abs(v)**(2/p); V=np.stack([s(np.cos(B_))*s(np.sin(A)),s(np.sin(B_)),s(np.cos(B_))*s(np.cos(A))],2).reshape(-1,3)*r+c; w=n[0]+1; F=[]; U=[]
    for j in range(n[1]-1):
        for i in range(n[0]): F.append([j*w+i,j*w+i+1,(j+1)*w+i+1,(j+1)*w+i]); U.append([[i/n[0],j/(n[1]-1)],[(i+1)/n[0],j/(n[1]-1)],[(i+1)/n[0],(j+1)/(n[1]-1)],[i/n[0],(j+1)/(n[1]-1)]])
    return V,np.array(F),np.array(U,float)
def part_ball(c,r,bone,tint,cell,rgb,n=(10,7),p=2.6):
    V,F,U=ball(np.array(c,float),np.array(r,float),n,p)
    if cell not in CELL: I=np.ones((24,24,4))*255; I[...,:3]=rgb; I[10:13,:,:3]*=.8; CELL[cell]=I
    W=np.zeros((len(V),NB)); W[:,bone]=1; return V,F,U,W,tint,cell,9999
def part_cap(P,tris_,tint,low=7.98,out=.13):
    k=HEADF&(y0[BO].min(1)>low-(C0[BO][:,:,2].mean(1)<.2)*.35); F,U=sel(BO,BU,k); u,i=np.unique(F,return_inverse=True); i=i.reshape(F.shape); X=P[u]+normals(P,BO)[u]*out; X=smooth(X,i,3); X[:,1]+=.05*ss(low,low+.4,y0[u])
    if 'c_cap' not in CELL: I=np.ones((48,48,4))*255; I[...,:3]=232; I[::6,:,:3]=205; I[:,::6,:3]-=12; CELL['c_cap']=I
    U=(U-U.reshape(-1,2).min(0))/np.ptp(U.reshape(-1,2),0); return X,i,U,W0[u],tint,'c_cap',tris_
# ---------------------------------------------------------------- who is who
LM,LF='young_lightskinned_male','young_lightskinned_female'; DM,DF='young_darkskinned_male','young_darkskinned_female'
WHO={
 'm_kameez':dict(tall=1.75,g='male',age=29,muscle=.55,weight=.48,height=.58,skin=('s_m1',LM,DM,.34,1.0),wear='kameez',hair='short01',shoe='shoes01'),
 'm_vest':  dict(tall=1.72,g='male',age=46,muscle=.5,weight=.72,height=.5,skin=('s_m2','middleage_lightskinned_male','middleage_darkskinned_male',.36,1.15),wear='vest',hair='short04',shoe='shoes03'),
 'm_old':   dict(tall=1.68,g='male',age=66,muscle=.4,weight=.55,height=.42,skin=('s_m3','old_lightskinned_male','old_darkskinned_male',.30,2.2),wear='kameez',cap=1,shoe='shoes01'),
 'm_shirt': dict(tall=1.77,g='male',age=24,muscle=.52,weight=.42,height=.6,skin=('s_m4',LM,DM,.24,.45),wear='male_casualsuit01',hair='short04',shoe='shoes03'),
 'm_jacket':dict(tall=1.78,g='male',age=33,muscle=.58,weight=.5,height=.62,skin=('s_m1',LM,DM,.34,1.0),wear='male_casualsuit05',hair='short04',shoe='shoes01'),
 'm_tee':   dict(tall=1.74,g='male',age=22,muscle=.6,weight=.45,height=.55,skin=('s_m4',LM,DM,.24,.45),wear='male_casualsuit06',hair='short03',shoe='shoes05'),
 'm_work':  dict(tall=1.75,g='male',age=36,muscle=.66,weight=.52,height=.55,skin=('s_m2','middleage_lightskinned_male','middleage_darkskinned_male',.36,1.15),wear='male_worksuit01',cap=2,shoe='shoes01'),
 'f_scarf': dict(tall=1.61,g='female',age=27,muscle=.45,weight=.5,height=.5,skin=('s_f1',LF,DF,.26,0),wear='kameez',scarf=1,shoe='shoes03'),
 'f_hair':  dict(tall=1.63,g='female',age=24,muscle=.45,weight=.44,height=.55,skin=('s_f1',LF,DF,.26,0),wear='kameez',hair='long01',shoe='shoes03'),
 'f_abaya': dict(tall=1.6,g='female',age=38,muscle=.45,weight=.6,height=.48,skin=('s_f2','middleage_lightskinned_female','middleage_darkskinned_female',.28,0),wear='abaya',scarf=1,shoe='shoes03'),
 'b_school':dict(tall=1.38,g='male',age=10.6,muscle=.5,weight=.45,height=.5,skin=('s_b1',LM,DM,.28,0),wear='male_casualsuit01',hair='short01',shoe='shoes03',bag=1),
 'g_school':dict(tall=1.34,g='female',age=10.6,muscle=.5,weight=.45,height=.5,skin=('s_f1',LF,DF,.26,0),wear='kameez',hair='ponytail01',shoe='shoes03',bag=1)}
def make(n,c):
    P=curl(body(c['g'],c['age'],c['muscle'],c['weight'],c['height'])); parts=[]; sk,lt,dk,k,beard=c['skin']; old=c['age']>55; skinpic(sk,lt,dk,k,beard,(205,200,194) if old else (30,22,18),(190,186,180) if old else (24,19,17)); dele=np.array([],int); w=c['wear']; low=5.72; kid=c['age']<14
    if w in('kameez','vest','abaya'):
        man=c['g']=='male'; loose=1.15 if man else (1.25 if w=='abaya' else .95)
        if w=='abaya': parts+=[part_tights(P,'top',1.3,520,1),part_skirt(P,-7.35,1.35,560,1,'c_abaya')]
        else: parts+=[part_tights(P,'top',loose,560,1),part_skirt(P,-3.95 if man else -3.5,loose,380,1),part_tights(P,'legs',1.1 if man else .85,420,2)]
        if w=='vest': parts.append(part_tights(P,'vest',1.2,300,3))
    elif w=='male_worksuit01': o,dele=part_garment(P,w,220,220,300,760,(.4,.55)); parts+=o; low=5.0
    else:
        o,dele=part_garment(P,w,*{'male_casualsuit01':(300,250),'male_casualsuit05':(300,300),'male_casualsuit06':(250,270)}[w],760,520,{'male_casualsuit01':(.9,.5),'male_casualsuit05':(.5,.75),'male_casualsuit06':(0,.8)}[w]); parts+=o; low=5.0
    if c.get('scarf'): parts+=part_scarf(P,440,3)
    parts.append(part_head(P,sk,dele,620 if not c.get('scarf') else 420,low)); q=part_neck(P,sk,dele,60,4.3 if len(dele) else 5.5)
    if q: parts.append(q)
    parts.append(part_hands(P,sk,300))
    if w in('male_casualsuit06','male_worksuit01'): parts.append(part_arms(P,sk,dele,160))
    e,_=part_clo(P,'eyes','low-poly',40,0,'eye',M+'/eyes/materials/brown_eye.png',24,24); parts.append(e)
    s,_=part_clo(P,'clothes',c['shoe'],230,0,c['shoe'],f"{M}/clothes/{c['shoe']}/{c['shoe']}_diffuse.png",100,100); parts.append(s)
    if c.get('hair'): h,_=part_clo(P,'hair',c['hair'],420 if c['hair'] in('long01','ponytail01') else 300,4,c['hair'],f"{M}/hair/{c['hair']}/{c['hair']}_diffuse.png",150,150); parts.append(h)
    if c.get('hair') and c['hair'] not in HAIRED: q=CELL[c['hair']]; L=q[...,:3]@np.array([.3,.59,.11]); v=np.percentile(L[q[...,3]>128],75); L=np.clip(.62*(L/v)**.8,0,1)*255; m=q[...,3]>90; o=spread(L[...,None],m,10)[...,0]; q[...,:3]=o[...,None]; HAIRED.add(c['hair'])
    if c.get('cap'): parts.append(part_cap(P,110,0 if c['cap']==1 else 3))
    if c.get('bag'): parts.append(part_ball((P[:,0].mean(),P[:,1].min()+11.2*np.ptp(P[:,1])/17,-1.32*np.ptp(P[:,1])/17-.12),np.array([1.15,1.6,.62])*np.ptp(P[:,1])/17,1,3,'c_bag',(225,225,225)))
    H,h,A=rest(P,9 if w in('kameez','vest','abaya') else 7); OUT=[]; allV=[]; allF=[]; o=0
    for V,F,U,W,tint,cell,nt in parts:
        Z=skin(V,W,H,h,A); N=normals(Z,F); v,t,u=decimate(Z,F,U,nt); I,wk=near(Z,v); nn=(N[I]*wk[:,:,None]).sum(1); nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9); ww=(W[I]*wk[:,:,None]).sum(1); OUT.append([v,t,u,nn,ww,tint,cell]); allV.append(v); allF.append(t+o); o+=len(v)
    AV=np.concatenate(allV); AF=np.concatenate(allF); bv=BVHTree.FromPolygons(AV.tolist(),AF.tolist()); D=rs.normal(size=(40,3)); D/=np.linalg.norm(D,axis=1,keepdims=True); floor=AV[:,1].min(); res=[]
    for v,t,u,nn,ww,tint,cell in OUT:
        ao=np.zeros(len(v))
        for i in range(len(v)):
            hit=0; tot=0
            for d in D:
                c_=d@nn[i]; dd=d if c_>0 else -d; c_=abs(c_); tot+=c_; r=bv.ray_cast(v[i]+nn[i]*.05,dd,7.)
                if r[0] is not None: hit+=c_*(1-r[3]/9)
            ao[i]=1-hit/tot
        key=np.concatenate([t.reshape(-1,1),np.round(u.reshape(-1,2)*4096).astype(int)],1); q,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); vi=q[:,0]; uv=u.reshape(-1,2)[ix]; res.append(dict(v=v[vi],n=nn[vi],uv=uv,w=ww[vi],ao=ao[vi],t=inv.reshape(-1,3),tint=tint,cell=cell))
    foot=[]
    for a,sd in ((5,'R'),(10,'L')): # heel and toe under each ankle, to keep the feet on the ground
        sv=np.concatenate([r['v'][r['w'][:,a]>.6] for r in res if r['cell'].startswith('shoes')]); z=sv[:,2]; foot.append([[h[a][0],floor,z.min()+.25],[h[a][0],floor,z.max()-.45]])
    return res,h,np.array(foot),floor
OUT={}; HAIRED=set()
for n,c in WHO.items():
    if ONLY and n not in ONLY: continue
    OUT[n]=make(n,c); print(n,'tris',sum(len(r['t']) for r in OUT[n][0]),'points',sum(len(r['v']) for r in OUT[n][0]),f'{time.time()-t0:.0f}s',flush=True)
# ---------------------------------------------------------------- one picture for everybody
SZ=1024; use=sorted({r['cell'] for o in OUT.values() for r in o[0]},key=lambda k:-CELL[k].shape[0]); AT=np.zeros((SZ*2,SZ,4)); pos={}; x=y=row=0
for k in use:
    h,w=CELL[k].shape[:2]
    if x+w>SZ: x=0; y+=row; row=0
    pos[k]=(x,y,w,h); AT[y:y+h,x:x+w]=CELL[k]; x+=w; row=max(row,h)
H=y+row; print('picture filled to',H); AH=int(np.ceil(H/64)*64); AT=AT[:AH]; Image.fromarray(np.clip(AT,0,255).astype(np.uint8)).save('out/atlas.png'); sv={'size':np.array([SZ,AH])}
for n,(res,h,foot,floor) in OUT.items():
    K=WHO[n]['tall']/2.3/(max(r['v'][:,1].max() for r in res if r['cell'] in(WHO[n]['skin'][0],WHO[n].get('hair')))-floor)
    V=[];N=[];U=[];W=[];A=[];TT=[];I=[];o=0
    for r in res:
        x,y,w,hh=pos[r['cell']]; uv=np.clip(r['uv'],0,1); U.append(np.stack([(x+1+uv[:,0]*(w-2))/SZ,(y+1+(1-uv[:,1])*(hh-2))/AH],1)); V.append(r['v']); N.append(r['n']); W.append(r['w']); A.append(r['ao']); TT.append(np.full(len(r['v']),r['tint'])); I.append(r['t']+o); o+=len(r['v'])
    V=np.concatenate(V); V=V-np.array([0,floor,0]); sv.update({n+'.v':V*K,n+'.n':np.concatenate(N),n+'.u':np.concatenate(U),n+'.w':np.concatenate(W),n+'.a':np.concatenate(A),n+'.t':np.concatenate(TT),n+'.i':np.concatenate(I),n+'.h':(h-np.array([0,floor,0]))*K,n+'.f':(foot-np.array([0,floor,0]))*K})
np.savez('out/people.npz',**sv); print('done',f'{time.time()-t0:.0f}s')
