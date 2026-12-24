"""find faces that never get any light (inside walls, under roofs): nobody can see them"""
import bl, numpy as np
s,O=bl.scene(False,64,64,1); uv=np.load('uv.npz'); L=[np.load(f'bk/{m}B_raw.npy').max(2) for m in 'dn']; LV={k:np.maximum(np.load(f'bk/dV_{k}.npy').max(1),np.load(f'bk/nV_{k}.npy').max(1) if len(np.load(f'bk/nV_{k}.npy'))==len(np.load(f'bk/dV_{k}.npy')) else 0) for k in('townV','roofV')}
out={}; rng=np.random.default_rng(1); W=rng.dirichlet((1,1,1),10); W=np.concatenate([W,[[1/3]*3]])
for k in('townT','roofT','townV','roofV'):
    m=bl.PARTS[k]; keep=np.ones(len(m.F),bool)
    if k[-1]=='T':
        q=uv[k]; me=O[k].data; n=L[0].shape[0]; i=0
        for f,face in enumerate(m.F):
            c=q[i:i+len(face)]; i+=len(face); best=0
            for t in range(1,len(face)-1):
                p=W@np.stack([c[0],c[t],c[t+1]]); x=np.clip((p*n).astype(int),0,n-1); best=max(best,max(l[x[:,1],x[:,0]].max() for l in L))
                if best>2e-3: break
            keep[f]=best>2e-3
    else:
        l=LV[k]; keep=np.array([l[f].max()>1.5e-3 for f in m.F])
    out[k]=keep; print(k,'faces',len(keep),'hidden',(~keep).sum())
np.savez('cull.npz',**out)
