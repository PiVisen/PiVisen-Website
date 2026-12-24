"""anim_cmu.py : recorded human walk and run (CMU Graphics Lab Motion Capture Database, as joint positions in the dm_control file) -> turns of our 13 bones, 32 steps per loop."""
import numpy as np,sys
N3=['root','lfemur','ltibia','lfoot','ltoes','rhip','rfemur','rtibia','rfoot','rtoes','lowerback','upperback','thorax','lowerneck','upperneck','head','nose','lclav','lhum','lrad','lwrist','lhand','lfing','lthumb','rclav','rhum','rrad','rwrist','rhand','rfing','rthumb']; I={n:i for i,n in enumerate(N3)}
nm=lambda v:v/np.linalg.norm(v,axis=-1,keepdims=True)
def qm(q):
    q=nm(q); w,x,y,z=np.moveaxis(q,-1,0); return np.stack([np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],-1),np.stack([2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],-1),np.stack([2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1)],-2)
def m2q(m):
    t=np.trace(m)
    if t>0: s=np.sqrt(t+1)*2; q=[.25*s,(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s]
    else:
        i=np.argmax(np.diag(m)); j,k=(i+1)%3,(i+2)%3; s=np.sqrt(1+m[i,i]-m[j,j]-m[k,k])*2; q=[0]*4; q[0]=(m[k,j]-m[j,k])/s; q[i+1]=.25*s; q[j+1]=(m[j,i]+m[i,j])/s; q[k+1]=(m[k,i]+m[i,k])/s
    return np.array(q)/np.linalg.norm(q)
def frame(x,y): # y stays exact, x is made square to it ; columns = our x (left), y (up), z (front)
    y=nm(y); x=nm(x-(x*y).sum(-1,keepdims=True)*y); return np.stack([x,y,np.cross(x,y)],-1)
def smooth(a,s=.7):
    k=np.exp(-.5*(np.arange(-3,4)/s)**2); k/=k.sum(); p=np.concatenate([a[:1]]*3+[a]+[a[-1:]]*3); return sum(k[i]*p[i:i+len(a)] for i in range(7))
def load(f,n,lo,hi,N=32):
    Z=np.load(f); P=Z[n+'_P'].T.reshape(-1,31,3); B=qm(Z[n+'_BQ'].T.reshape(-1,31,4)); dt=float(Z[n+'_dt']); T=len(P)
    b=P[-1,0]-P[0,0]; a=np.arctan2(b[1],b[0]) # the way they go ; new axes: left, up, front
    f=np.array([np.cos(a),np.sin(a),0]); u=np.array([0,0,1.]); l=np.cross(u,f); W=np.stack([l,u,f]); P=smooth(P@W.T); B=W@B
    p=lambda k:P[:,I[k]]; G=[]
    side=nm((p('lfemur')-p('rfemur'))*[1,0,1]); up=np.zeros_like(side); up[:,1]=1
    rel=lambda k:(lambda R:R@np.linalg.svd(R.mean(0))[0].dot(np.linalg.svd(R.mean(0))[2]).T)(B[:,I[k]]) # turn against its own average
    pel=rel('root'); chest=frame(p('lhum')-p('rhum'),p('lowerneck')-p('lowerback')); head=rel('head')
    G=[pel,chest,head]
    for s in 'rl':
        def hinge(a,b,c,body):
            R=B[:,I[body]]; v1=nm(p(b)-p(a)); v2=nm(p(c)-p(b)); v=np.concatenate([np.einsum('tji,tj->ti',R,v1),np.einsum('tji,tj->ti',R,v2)]); w,V=np.linalg.eigh(v.T@v); ax=R@V[:,0]; ax*=np.sign((ax*side).sum(-1).mean()); return v1,v2,ax,np.sqrt(w/len(v))
        t,k,ax,e=hinge(s+'femur',s+'tibia',s+'foot',s+'femur'); th=frame(ax,-t); sh=frame(ax,-k)
        d=p(s+'toes')-p(s+'foot'); z=p(s+'toes')[:,1]; sp=np.linalg.norm(np.gradient(p(s+'toes'),axis=0),axis=1); flat=(sp<np.percentile(sp,30)); pit=np.arctan2(d[:,1],np.hypot(d[:,0],d[:,2])); pit-=np.median(pit[flat]); pit=np.where(pit<0,np.minimum(pit*.95,1.0),np.maximum(pit*.75,-1)); pit=np.clip(pit,-1.1,.40); yaw=np.clip(np.arctan2(d[:,0],d[:,2]),-.35,.35)
        fz=np.stack([np.sin(yaw)*np.cos(pit),np.sin(pit),np.cos(yaw)*np.cos(pit)],-1); fx=nm(np.cross(up,fz)); ft=np.stack([fx,np.cross(fz,fx),fz],-1)
        t2,k2,ax2,e2=hinge(s+'hum',s+'rad',s+'wrist',s+'hum'); sg=1 if s=='l' else -1; la=lambda v:np.degrees(np.arcsin((v*side).sum(-1)*sg)); print('  ',s,'arm out',la(t2).mean().round(1),la(t2).max().round(1),'forearm out',la(k2).mean().round(1),la(k2).max().round(1)); cl=lambda v,k,o:nm(v+((k-1)*(v*side).sum(-1)+o*sg)[:,None]*side); t2=cl(t2,.35,.075); k2=cl(k2,.45,.02); ax2=nm(ax2-(ax2*t2).sum(-1,keepdims=True)*t2); ua=frame(ax2,-t2); fa=frame(ax2,-k2); G+=[th,sh,ft,ua,fa]; print(n,s,'hinge fit leg',e.round(3),'arm',e2.round(3))
    Q=np.array([[m2q(g[i]) for g in G] for i in range(T)])
    for i in range(1,T): Q[i]*=np.where((Q[i]*Q[i-1]).sum(1,keepdims=True)<0,-1,1)
    best=(9,)
    for i in range(3,T-4):
        for j in range(i+int(lo/dt),min(T-3,i+int(hi/dt)+1)):
            e=(1-np.abs((Q[i]*Q[j]).sum(1))).sum()+(1-np.abs((Q[i+1]*Q[j+1]).sum(1))).sum()+(1-np.abs((Q[i-1]*Q[j-1]).sum(1))).sum()+.002*(j-i)*0
            if e<best[0]: best=(e,i,j)
    e,i,j=best; n_=j-i; q=Q[i:j+1].copy(); er=q[-1]*np.where((q[-1]*q[0]).sum(1,keepdims=True)<0,-1,1); w=(np.arange(n_+1)/n_)[:,None,None]; q=q-w*(er-q[0]); q/=np.linalg.norm(q,axis=2,keepdims=True)
    t=np.arange(N)/N*n_; O=np.zeros((N,13,4)); at=lambda v:np.interp(t,np.arange(n_+1),v)
    for b in range(13):
        for k in range(4): O[:,b,k]=at(q[:,b,k])
    O/=np.linalg.norm(O,axis=2,keepdims=True); leg=np.linalg.norm(p('rtibia')-p('rfemur'),axis=1).mean()+np.linalg.norm(p('rfoot')-p('rtibia'),axis=1).mean(); sc=.8314/leg
    r=P[i:j+1,0]*sc; lin=r[0]+(r[-1]-r[0])*(np.arange(n_+1)/n_)[:,None]; d=r-lin; d-=d.mean(0); hy=r[:,1]-w[:,0,0]*(r[-1,1]-r[0,1])
    low=np.min([p(k)[i:j+1,1]-np.percentile(p(k)[:,1],4) for k in('lfoot','ltoes','rfoot','rtoes')],0)*sc; low=low-w[:,0,0]*(low[-1]-low[0]); low-=low.min()
    R=np.stack([at(d[:,0]),at(d[:,2]),at(low)*(1 if lo<.7 else 0)],1); print(n,'loop',i,j,'error',round(e,4),'leg',round(leg,3)); return O,R,(r[-1]-r[0])[2],n_*dt,at(hy)
if __name__=='__main__':
    o={}
    for n,c in(('walk',sys.argv[1]),('run',sys.argv[2])):
        fl='CMU_035_01_set.npz' if n=='walk' else 'CMU_035_17_set.npz'; O,R,L,T,hy=load(fl,c,*((.85,1.35) if n=='walk' else (.5,.9)))
        o[n+'.q']=O; o[n+'.r']=R; o[n+'.y']=hy; o[n+'.len']=np.array([L,T]); print(n,'step length for one loop',round(L,3),'m, time',round(T,3),'s, side sway',np.ptp(R[:,0]).round(3),'forward',np.ptp(R[:,1]).round(3),'flight',R[:,2].max().round(3),'hip height',hy.min().round(3),hy.max().round(3))
        d=lambda b:np.degrees(np.array([np.arctan2(-(2*(q[2]*q[3]-q[0]*q[1])),1-2*(q[1]**2+q[2]**2)) for q in O[:,b]]))
        for nn,b in(('chest',1),('thigh R',3),('shin R',4),('foot R',5),('arm R',6),('elbow R',7),('thigh L',8),('shin L',9),('foot L',10),('arm L',11),('elbow L',12)): print('  ',nn,d(b).min().round(),d(b).max().round(),end=';')
        print()
    np.savez(sys.argv[3],**o)
