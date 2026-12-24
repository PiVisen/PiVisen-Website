"""read_cmu.py CLIP ... : reads walking and running clips (joint positions) from the CMU motion capture file that dm_control shares, without downloading all of it.
   pip install h5py fsspec aiohttp requests ; python read_cmu.py CMU_035_01 CMU_035_02 CMU_007_01 ; python read_cmu.py CMU_035_17 CMU_009_01 CMU_016_35"""
import fsspec,h5py,time,numpy as np,sys
fs=fsspec.filesystem('http'); f=fs.open('https://storage.googleapis.com/dm_control/cmu_2020_dfe3e9e0.h5',block_size=1<<18,cache_type='readahead'); h=h5py.File(f,'r')
out={}
for n in sys.argv[1:]:
    c=h[n]; 
    if n==sys.argv[1]:
        print(dict(c.attrs)); 
        def show(k,o):
            if hasattr(o,'shape'): print(k,o.shape)
        c.visititems(show)
    w=c['walkers/walker_0']; P=np.array(w['body_positions']); R=np.array(w['position']); q=np.array(w['quaternion']); BQ=np.array(w['body_quaternions'])
    out[n+'_P']=P; out[n+'_R']=R; out[n+'_q']=q; out[n+'_BQ']=BQ; out[n+'_dt']=c.attrs['dt']; print(n,P.shape,R.shape,float(c.attrs['dt']),np.round(R[:,0] if R.shape[0]==3 else R[0],2))
np.savez(sys.argv[1]+'_set.npz',**out)
