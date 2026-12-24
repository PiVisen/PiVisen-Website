"""squeeze.py : web/town.bin (plain) -> web/town-1.bin.  Same data, stored as differences in byte planes so gzip makes it much smaller.
Every stream: components one after the other; each value minus the one before it; 16-bit differences are zig-zagged and split into low and high bytes.
Triangle corners are stored as "newest vertex so far minus this corner"."""
import gzip,struct,json,numpy as np,sys
r=gzip.open('web/town.bin').read(); n=struct.unpack('<II',r[:8])[1]; h=json.loads(r[8:8+n]); B=r[8+n:]
S={'pos':(4,3,np.int16),'nor':(4,3,np.int8),'col':(4,4,np.uint8),'uv':(2,2,np.uint16),'ld':(4,3,np.uint8),'ln':(4,3,np.uint8)}
def planes(V,bits):
    o=b''
    for c in range(V.shape[1]):
        v=V[:,c].astype(np.int64); d=np.diff(np.concatenate([[0],v]))
        if bits==8: o+=(d&255).astype(np.uint8).tobytes()
        else:
            d=((d+32768)&65535)-32768; z=((d<<1)^(d>>63))&65535; o+=(z&255).astype(np.uint8).tobytes()+(z>>8).astype(np.uint8).tobytes()
    return o
out=b''; H={k:h[k] for k in('cams','lamps')}; H['q']=h['q']/2; H['parts']={}; sizes={}
for k,d in h['parts'].items():
    e={'v':d['v'],'i':d['i']}; v=d['v']
    for name,(stride,c,t) in S.items():
        if name not in d: continue
        a=np.frombuffer(B,t,v*stride,d[name]).reshape(v,stride)[:,:c]; a=(np.round(a/2).astype(np.int16) if name=='pos' else np.minimum(255,np.round(a/4)*4).astype(np.uint8) if name in('ld','ln') else a); x=planes(a,16 if a.itemsize==2 else 8); e[name]=len(out); out+=x; sizes[name]=sizes.get(name,0)+len(gzip.compress(x,9))
    ix=np.frombuffer(B,np.uint32 if d['i32'] else np.uint16,d['i'],d['idx']).astype(np.int64); assert v<65536
    hi=0; w=np.empty(len(ix),np.int64)
    for i,q in enumerate(ix):
        w[i]=hi-q
        if q==hi: hi+=1
        assert w[i]>=0
    x=(w&255).astype(np.uint8).tobytes()+(w>>8).astype(np.uint8).tobytes(); e['idx']=len(out); out+=x; sizes['idx']=sizes.get('idx',0)+len(gzip.compress(x,9)); H['parts'][k]=e
p=h['probe']; H['probe']={'w':p['w'],'h':p['h']}
for m in 'dn':
    a=np.frombuffer(B,np.uint8,p['w']*p['h']*3,p[m]).reshape(-1,3); H['probe'][m]=len(out); out+=planes(a,8)
js=json.dumps(H,separators=(',',':')).encode(); raw=struct.pack('<II',0x4E575450,len(js))+js+out; gz=gzip.compress(raw,9); open('web/town-1.bin','wb').write(gz); print('raw',len(raw),'gz',len(gz),sizes)
