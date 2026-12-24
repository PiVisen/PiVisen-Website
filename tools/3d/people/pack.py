"""pack.py : out/people.npz + out/anim.npz + out/atlas.png -> people.bin (gzip) and people.webp for the website.
Every stream: one component after the other, each value minus the one before it; 16-bit values zig-zagged, low bytes then high bytes."""
import gzip,json,struct,sys,os,numpy as np
from PIL import Image
D=sys.argv[1]; Z=np.load('out/people.npz'); A=np.load('out/anim.npz'); out=b''; H={'q':15000,'men':{},'clips':{}}; size={}
def planes(V,bits,tag):
    global out; o=b''; at=len(out)
    for c in range(V.shape[1]):
        d=np.diff(np.concatenate([[0],V[:,c].astype(np.int64)]))
        if bits==8: o+=(d&255).astype(np.uint8).tobytes()
        else: d=((d+32768)&65535)-32768; z=((d<<1)^(d>>63))&65535; o+=(z&255).astype(np.uint8).tobytes()+(z>>8).astype(np.uint8).tobytes()
    size[tag]=size.get(tag,0)+len(gzip.compress(o,9)); out+=o; return at
for n in dict.fromkeys(k.split('.')[0] for k in Z.files if '.' in k):
    V,N,U,W,a,t,I,h,f=[Z[f'{n}.{c}'] for c in 'vnuwatihf']; I=I.reshape(-1); seen=np.full(len(V),-1); order=[]
    for q in I:
        if seen[q]<0: seen[q]=len(order); order.append(q)
    o=np.array(order); I=seen[I]; V,N,U,W,a,t=V[o],N[o],U[o],W[o],a[o],t[o]; top=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,top,1); w/=w.sum(1,keepdims=True); w=np.round(w*255).astype(int); w[:,0]+=255-w.sum(1); top[w==0]=0
    hi=0; x=np.empty(len(I),np.int64)
    for i,q in enumerate(I): x[i]=hi-q; hi+=q==hi
    e={'v':len(V),'i':len(I),'pos':planes(np.round(V*H['q']).astype(int),16,'pos'),'nor':planes(np.concatenate([np.clip(np.round(N*31.75)*4,-127,127),t[:,None]],1).astype(int),8,'nor'),'uv':planes((np.round(U*8191)*8).astype(int),16,'uv'),'ao':planes(np.round(np.clip(a,0,1)*63)[:,None].astype(int)*4,8,'ao'),'bone':planes(top,8,'bone'),'wei':planes(w,8,'wei'),'idx':len(out)}
    b=(x&255).astype(np.uint8).tobytes()+(x>>8).astype(np.uint8).tobytes(); out+=b; size['idx']=size.get('idx',0)+len(gzip.compress(b,9)); e['h']=np.round(h,4).ravel().tolist(); e['f']=np.round(f,4).ravel().tolist(); e['tall']=round(float(V[:,1].max()),3); H['men'][n]=e
for c in('walk','run'): H['clips'][c]={'n':len(A[c+'.q']),'q':planes(np.round(A[c+'.q'].reshape(-1,52)*32767).astype(int),16,'clip'),'r':np.round(A[c+'.r'],4).ravel().tolist(),'len':round(float(A[c+'.len'][0]),3)}
j=json.dumps(H,separators=(',',':')).encode(); gz=gzip.compress(struct.pack('<II',0x4E575450,len(j))+j+out,9); open(D+'/people.bin','wb').write(gz); im=Image.open('out/atlas.png'); im.save(D+'/people.webp',quality=82,method=6,alpha_quality=60,exact=True); print('people.bin',len(gz),size,'picture',im.size,os.path.getsize(D+'/people.webp'))
