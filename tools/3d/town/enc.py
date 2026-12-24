"""enc.py dA dB nA nB : light arrays -> WebP pictures for the page (light stored as a square root, first row = bottom)"""
import numpy as np, sys, os
from PIL import Image
SD,SN=2.0,6.0
for n in sys.argv[1:]:
    S=SD if n[0]=='d' else SN; a=np.load(f'bk/{n}.npy')[...,:3]; e=np.clip(np.sqrt(np.clip(a,0,None)/S)*255+.5,0,255).astype(np.uint8); im=Image.fromarray(e); print(n,a.shape,'clipped %.4f'%(e==255).mean())
    for size,tag,q in((2048,'2k',86),(1024,'1k',84)):
        (im if im.width==size else im.resize((size,size),Image.LANCZOS)).save(f'web/{n}-{tag}.webp',quality=q,method=5); print('  ',tag,os.path.getsize(f'web/{n}-{tag}.webp'))
