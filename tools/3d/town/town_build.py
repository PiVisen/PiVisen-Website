"""The little town: all still geometry. 1 unit = about 2.3 m. x = east, y = north, z = up."""
import random, math
from meshlib import *
import actors as A
H0=.10
PAL={ # name: (sRGB hex)
 'slab':'DCE4E4','slab2':'0F2438','road':'46525B','walk':'C3CBCB','tile':'B4BEBF','curb':'E3E8E7','lawn':'7FAE93','lawn2':'6B9C84','path':'D2CDBF','sand':'D8C9AC','court':'5F8F9E','line':'EEF3F2',
 'white':'EDF0EF','cool':'CBD4D6','grey':'A4B0B4','mid':'77858C','dark':'2C3942','navy':'14304A','cream':'E6DDCB','clay':'C99F7E','clay2':'B58460','brick':'BE8E72',
 'green':'17806F','green2':'22B394','mint':'A9D6C8','wood':'B58B61','card':'CBA67C','metal':'93A1A7','tank':'3E7F9C','soil':'8A6E55',
 'tree1':'3F9079','tree2':'5BAE91','tree3':'2E7565','tree4':'86B88A','trunk':'7D6450','palm':'4F9D7D','water':'79C3C6',
 'winD':'34505E','winL':'3E5865','winC':'40606C','frame':'F1F4F3','frameD':'33424C','lampH':'F6F1E2','ceil':'F4F4EE','sign':'17806F','signT':'F7FBFA','scr':'1C3A44','strip':'22B394','solar':'1D3F5E','fridge':'DDEBEC',
 'yellow':'E3B65A','red':'C4574A','blue':'4C86A8','skin':'C69673','hair':'2B2A2E'}
GLOW={'winL':0,'winC':0,'lampH':110,'ceil':120,'sign':130,'signT':131,'scr':140,'strip':150,'fridge':160}
R=random.Random(7)
gid=lambda: R.randint(1,99)
CAMS=[]; LAMPS=[]; TEXTS=[]
def win(m,x,z,w,h,lit=None,p=.55,panes=2,fr='frame',sill=True,cool=.25,ac=False,y=0):
    lit=(R.random()<p) if lit is None else lit; mt=('winC' if R.random()<cool else 'winL') if lit else 'winD'; g=gid() if lit else 0
    m.box(x,y-.015,z-.035,w+.07,.03,h+.07,fr,b=0,skip='bn'); pw=(w-.03*(panes-1))/panes
    for i in range(panes): m.pane(x-w/2+pw/2+i*(pw+.03),y-.032,z,pw,h,mt,g)
    if sill: m.box(x,y-.05,z-.075,w+.16,.1,.04,fr,b=0,skip='n')
def door(m,x,w=.46,h=.95,c='green',y=0,z=0):
    m.box(x,y-.02,z,w+.1,.04,h+.05,'frame',b=0,skip='bn'); m.box(x,y-.03,z,w,.04,h,c,b=.008,skip='bn'); m.box(x+w*.34,y-.055,z+h*.45,.03,.03,.09,'metal',b=0)
def ac(m,x,z,y=0): m.box(x,y-.13,z,.42,.24,.28,'white',b=.02,skip=''); 
def acfan(m,x,z,y=0):
    ac(m,x,z,y)
    with m.at(x-.06,y-.252,z+.14,rx=D(90)): m.cyl(0,0,0,.1,.006,'mid',n=12)
def tank(m,x,y,z,r=.3,h=.55,c='tank'):
    for a in(45,135,225,315): m.box(x+r*.7*math.cos(D(a)),y+r*.7*math.sin(D(a)),z,.05,.05,.22,'metal',b=0)
    m.lathe(x,y,z+.2,[(r*.96,0),(r,.03),(r,h*.45),(r*.965,h*.48),(r,h*.51),(r,h*.85),(r*.75,h*.97),(r*.3,h),(.29*r,h*1.08),(0,h*1.08)],c,n=16,sharp=(8,))
def dish(m,x,y,z,rz=0):
    with m.at(x,y,z,rz=rz):
        m.box(0,0,0,.04,.04,.3,'metal',b=0)
        with m.at(0,-.06,.34,rx=D(58)): m.lathe(0,0,0,[(0,0),(.12,.015),(.22,.06),(.225,.07),(.215,.07),(.12,.028),(0,.012)],'white',n=16,sharp=(3,4)); m.box(0,0,0,.02,.02,.17,'metal',b=0)
def tree(m,x,y,s=1,c='tree1',seed=0,z=H0,h=.62):
    r=random.Random(seed); m.cyl(x,y,z,.075*s,h*s+.15,'trunk',n=7,r2=.05*s,caps=''); m.blob(x,y,z+(h+.42)*s,.52*s,c,seed,sc=(1,1,.94+.2*r.random()))
    if s>.8: a=r.random()*6.3; m.blob(x+.33*s*math.cos(a),y+.33*s*math.sin(a),z+(h+.2)*s,.33*s,c,seed+50,sub=1,amp=.1)
def cypress(m,x,y,s=1,z=H0,c='tree3'): m.cyl(x,y,z,.05*s,.25*s,'trunk',n=6,caps=''); m.lathe(x,y,z+.16*s,[(0,0),(.2*s,.1*s),(.235*s,.32*s),(.2*s,.75*s),(.11*s,1.2*s),(0,1.5*s)],c,n=10)
def palm(m,x,y,h=2.2,seed=0,z=H0):
    r=random.Random(seed); bx,by=r.uniform(-.18,.18),r.uniform(-.18,.18)
    m.tube([(x+bx*(t*t),y+by*(t*t),z+h*t) for t in(0,.25,.5,.75,1)],.06,'trunk',n=7); tx,ty,tz=x+bx,y+by,z+h; m.sph(tx,ty,tz,.1,'trunk',n=8,m=5)
    for i in range(9):
        a=i/9*2*math.pi+r.uniform(-.15,.15); L=r.uniform(.8,1.0); up=r.uniform(.25,.5); V=[];N=[];F=[]; dx,dy=math.cos(a),math.sin(a); sx,sy=-dy,dx
        for k in range(6):
            t=k/5; d=L*t; zz=tz+up*math.sin(t*2.1)*1.0-.75*t*t; w=.125*math.sin(math.pi*min(1,.12+.88*t))+.012
            for q,dz in((-1,-.04),(0,.03),(1,-.04)): V.append([tx+dx*d+sx*w*q,ty+dy*d+sy*w*q,zz+dz*(1 if k else 0)]); N.append([-dx*.3*(t-.2)+sx*q*.4,-dy*.3*(t-.2)+sy*q*.4,1])
        for k in range(5):
            for q in range(2): F.append([k*3+q,(k+1)*3+q,(k+1)*3+q+1,k*3+q+1])
        m.add(V,N,F,'palm')
def lamp(m,x,y,rz,light=True):
    with m.at(x,y,H0,rz=rz):
        m.cyl(0,0,0,.07,.1,'dark',n=8); m.cyl(0,0,0,.032,2.25,'dark',n=7); m.tube([(0,0,2.2),(0,-.12,2.36),(0,-.34,2.42),(0,-.55,2.42)],.024,'dark',n=6); m.box(0,-.62,2.37,.16,.34,.06,'dark',b=.015,skip=''); m.box(0,-.62,2.352,.12,.27,.018,'lampH',b=0,skip='t',glow=110)
    c,s=math.cos(rz),math.sin(rz); LAMPS.append((x+s*.62,y-c*.62,H0+2.33))
def bench(m,x,y,rz=0,z=H0):
    with m.at(x,y,z,rz=rz):
        for i in range(3): m.box(0,-.09+i*.09,.2,.8,.075,.03,'wood',b=.006,skip='')
        for i in range(2): m.box(0,.17,.3+i*.1,.8,.03,.075,'wood',b=.006,skip='')
        for q in(-1,1): m.box(q*.32,0,0,.04,.28,.2,'dark',b=0,skip='bt'); m.box(q*.32,.185,.18,.035,.03,.3,'dark',b=0)
def binn(m,x,y,z=H0): m.cyl(x,y,z,.09,.26,'green',n=10,r2=.11,b=.012)
def planter(m,x,y,w=.6,seed=0,z=H0):
    m.box(x,y,z,w,.24,.2,'white',b=.02,top='soil'); r=random.Random(seed); n=max(2,int(w/.2))
    for i in range(n): m.blob(x-w/2+.12+i*(w-.24)/(n-1),y,z+.27,.13,r.choice(('tree2','tree4','tree1')),seed+i,sub=1,amp=.2)
def fence(m,x0,y0,x1,y1,h=.55,z=H0,c='dark',step=.17):
    L=math.hypot(x1-x0,y1-y0); a=math.atan2(y1-y0,x1-x0)
    with m.at((x0+x1)/2,(y0+y1)/2,z,rz=a):
        m.box(0,0,0,L,.1,.14,'cool',b=.012); m.box(0,0,h-.06,L,.03,.03,c,b=0,skip=''); m.box(0,0,.2,L,.03,.03,c,b=0,skip='')
        n=int(L/step)
        for i in range(n+1): m.box(-L/2+i*L/n,0,.12,.022,.022,h-.1,c,b=0,skip='b')
def text(m,s,x,y,z,size,mat='signT',glow=131): TEXTS.append((m,m.st[-1].copy(),s,x,y,z,size,mat,glow))
def shelf(m,x,y,z,w,rows,h,seed=0,rz=0,d=.24,cols=('mint','green','cream','card','blue','clay','white','yellow')):
    r=random.Random(seed)
    with m.at(x,y,z,rz=rz):
        m.box(0,d/2-.01,0,w,.02,h,'white',b=0,skip='bn')
        for q in(-1,1): m.box(q*(w/2-.012),0,0,.024,d,h,'white',b=0)
        for i in range(rows):
            zz=.05+i*(h-.06)/rows; m.box(0,0,zz,w-.03,d,.018,'white',b=0,skip='')
            u=-w/2+.03; hh=(h-.06)/rows-.05
            while u<w/2-.07:
                c=r.choice(cols); k=r.randint(1,3); bw=r.uniform(.055,.1); bh=hh*r.uniform(.55,.95)
                for _ in range(k):
                    if u+bw>w/2-.03: break
                    m.box(u+bw/2,-.03,zz+.018,bw-.012,d*.62,bh,c,b=0,skip='bn'); u+=bw
                u+=.012
def counter(m,x,y,z,w,d,h,rz=0,c='white',t='wood'):
    with m.at(x,y,z,rz=rz): m.box(0,0,0,w,d,h,c,b=.012); m.box(0,0,h,w+.06,d+.06,.04,t,b=.012,skip='')
def boxpile(m,x,y,z=H0,seed=0,n=6):
    r=random.Random(seed); L=[(0,0,0),(.36,.03,0),(.05,.36,0),(.4,.38,0),(.16,.18,.3),(.42,.2,.28)][:n]
    for i,(a,b_,c) in enumerate(L): q=r.uniform(.27,.34); m.box(x+a,y+b_,z+c,q,q*r.uniform(.85,1),.28,r.choice(('card','card','wood','clay')),b=.012,rz=0) if False else m.box(x+a,y+b_,z+c,q,q*.95,.28,r.choice(('card','card','wood','clay')),b=.012)
# ------------------------------------------------------------------ ground
def ground():
    g=Mesh('ground'); k=Mesh('marks')
    out=rrect(-15,-11,15,11,1.6,8); g.plate(out,-.95,.95,'road',side='slab',b=.05)
    g.plate(rrect(-15.06,-11.06,15.06,11.06,1.65,8),-.62,.07,'strip',b=.0001,glow=150)
    g.plate(rrect(-14.7,-10.7,14.7,10.7,1.5,8),-1.15,.2,'slab2',b=.02)
    e=.1
    for q in((-15+e,-.4,1.5,11-e,(.12,.75,.12,1.5)),(4.1,-.4,15-e,11-e,(.75,.12,1.5,.12)),(-15+e,-11+e,1.5,-3.2,(1.5,.12,.75,.12)),(4.1,-11+e,15-e,-3.2,(.12,1.5,.12,.75))):
        g.plate(rrect(*q[:4],q[4],6),0,H0,'walk',side='curb',b=.03)
    def lawn(x0,y0,x1,y1,r=.3,c='lawn'):
        g.plate(rrect(x0,y0,x1,y1,r,5),H0,.035,'curb',b=.012); g.plate(rrect(x0+.06,y0+.06,x1-.06,y1-.06,max(.05,r-.06),5),H0+.03,.03,c,b=.012)
    # north-west: school yard, lane strips
    g.plate(rrect(-14.2,.95,-8.4,5.0,.15,3),H0,.018,'sand',b=.006); g.plate(rrect(-13.8,1.35,-9.9,4.6,.1,3),H0+.016,.012,'court',b=.004)
    lawn(-14.3,8.9,-8.2,10.5,.5); lawn(-7.5,5.1,-6.75,10.4,.25,'lawn2'); lawn(.2,5.3,1.1,10.4,.25,'lawn2')
    # north-east
    lawn(4.7,5.9,9.5,10.5,.5); g.plate(rrect(9.9,-.1,14.7,2.5,.12,3),H0,.02,'tile',b=.006)
    # south-west: park and gardens
    lawn(-5.5,-10.5,1.1,-3.9,.6); lawn(-14.3,-5.0,-6.1,-3.9,.3,'lawn2'); lawn(-14.4,-10.5,-10.9,-9.35,.4); lawn(-9.7,-10.5,-6.2,-9.35,.4)
    zp=H0+.062
    for a,b_ in(((-5.4,-9.2),(-2.4,-7.1)),((-2.4,-7.1),(1.0,-5.0)),((-2.4,-7.1),(-1.4,-3.95)),((-2.4,-7.1),(-.6,-10.4))):
        L=math.hypot(b_[0]-a[0],b_[1]-a[1]); g.flat((a[0]+b_[0])/2,(a[1]+b_[1])/2,zp,L,.62,'path',rz=math.atan2(b_[1]-a[1],b_[0]-a[0]))
    g.plate([(-2.4+1.35*math.cos(t/28*6.2832),-7.1+1.35*math.sin(t/28*6.2832)) for t in range(28)],zp-.03,.036,'path',b=.004)
    # south-east
    lawn(4.6,-10.5,9.9,-9.5,.35); g.plate(rrect(10.3,-10.3,14.5,-4.0,.3,4),H0,.012,'road',b=.004)
    # --- paint
    def q(x,y,w,h,c='line',rz=0,z=.006): k.flat(x,y,z,w,h,c,rz=rz)
    for x in[-14.2+i*1.15 for i in range(13)]+[5.9+i*1.15 for i in range(8)]: q(x,-1.8,.62,.07)
    for y in[-10.2+i*1.15 for i in range(6)]+[2.0+i*1.15 for i in range(8)]: q(2.8,y,.07,.62)
    for i in range(7): q(.85,-2.98+i*.4,.62,.2); q(4.75,-2.98+i*.4,.62,.2)
    for i in range(7): q(1.72+i*.36,.25,.19,.62); q(1.72+i*.36,-3.85,.19,.62)
    q(.32,-1.1,.09,1.25); q(5.28,-2.5,.09,1.25); q(3.45,.78,1.2,.09); q(2.15,-4.38,1.2,.09)
    zc=H0+.034; cx,cy=-11.85,2.98
    for x,y,w,h in((cx,cy-1.5,3.5,.05),(cx,cy+1.5,3.5,.05),(cx-1.75,cy,.05,3.05),(cx+1.75,cy,.05,3.05),(cx,cy,.05,3.0)): q(x,y,w,h,z=zc)
    for i in range(20):
        a=i/20*6.2832; q(cx+.5*math.cos(a),cy+.5*math.sin(a),.05,.165,rz=a,z=zc)
    for i in range(5): q(10.75+i*.92,-5.2,.05,1.9,z=H0+.016); q(10.75+i*.92,-9.2,.05,1.7,z=H0+.016)
    for i in range(6): q(10.15+i*.32,.9,.12,.9,'yellow',rz=D(35),z=H0+.024)
    return g,k
# ------------------------------------------------------------------ buildings
def store(m,roof):
    W,Dp,H=3.9,3.4,1.95; t=.1
    with m.at(-1.38,1.1,H0):
        m.box(0,Dp/2,0,W-.02,Dp-.02,.05,'tile',b=0)
        m.box(0,Dp-t/2,0,W,t,H,'white',b=.015); m.box(-W/2+t/2,Dp/2+.03,0,t,Dp-.16,H,'cream',b=.012)
        # east wall with the store room door (y 2.35..2.95 local)
        m.box(W/2-t/2,1.17,0,t,2.14,H,'cream',b=.012); m.box(W/2-t/2,3.16,0,t,.32,H,'cream',b=.012); m.box(W/2-t/2,2.62,1.05,t,.78,H-1.05,'cream',b=.012)
        with m.at(W/2,2.62,0,rz=D(90)): m.box(0,-.012,0,.86,.03,1.1,'frame',b=0,skip='bn'); m.box(0,-.022,0,.7,.03,1.02,'green',b=.01,skip='bn'); m.box(.25,-.045,.45,.03,.03,.1,'metal',b=0); m.box(0,-.2,1.16,1.0,.42,.04,'green',b=.012,skip='')
        with m.at(W/2,1.1,0,rz=D(90)): win(m,0,.75,1.1,.55,True,panes=3,cool=0)
        # front
        m.box(-W/2+.15,.03,0,.34,.14,1.36,'white',b=.015); m.box(W/2-.15,.03,0,.34,.14,1.36,'white',b=.015); m.box(.78,.05,0,.12,.12,1.36,'white',b=.012); m.box(-.46,.055,0,2.40,.1,.28,'green',b=.012)
        m.box(-.46,.04,.28,2.42,.16,.04,'white',b=.01,skip='')
        r_=roof; r_.at(-1.38,1.1,H0); r_.box(0,.04,1.37,W+.02,.16,H-1.37,'white',b=.015,skip='')
        r_.box(0,-.07,1.47,W-.36,.1,.42,'sign',b=.02,skip='n',glow=130); text(r_,'GENERAL STORE',0,-.124,1.57,.29)
        n=11; sw=(W-.1)/n
        for i in range(n):
            c='green' if i%2==0 else 'line'; x=-W/2+.05+sw*(i+.5)
            with r_.at(x,-.05,1.44,rx=D(22)): r_.box(0,-.39,-.03,sw,.78,.03,c,b=.004,skip='')
            z0=1.44-.03-.78*math.sin(D(22)); y0=-.05-.78*math.cos(D(22)); r=sw/2
            with r_.at(x,y0,z0): r_.slab([(r,0),(r,.03),(-r,.03),(-r,0)]+[(-r*math.cos(math.pi*k/6),-.11*math.sin(math.pi*k/6)) for k in range(1,6)],.018,c)
        r_.st.pop()
        # inside
        shelf(m,-.62,Dp-.24,.05,2.3,4,1.35,1); shelf(m,-1.70,1.85,.05,1.9,4,1.25,2,rz=D(90)); 
        shelf(m,-.8,1.55,.05,1.35,3,.8,3); 
        with m.at(-.8,1.83,.05,rz=D(180)): shelf(m,0,0,0,1.35,3,.8,4)
        # store room
        m.box(1.2,2.1,0,1.3,.07,H-.2,'cool',b=.01); m.box(.58,2.73,0,.07,1.2,H-.2,'cool',b=.01); boxpile(m,.85,2.95,.05,3,4); boxpile(m,1.35,2.35,.05,4,1)
        # fridge + counter with the PiLENS place
        m.box(1.1,1.86,.05,.9,.34,1.25,'cool',b=.02); m.pane(.88,1.685,.15,.4,1.05,'fridge',160); m.pane(1.32,1.685,.15,.4,1.05,'fridge',160)
        counter(m,1.18,.86,.05,1.1,.36,.5); m.box(.86,.86,.59,.2,.16,.05,'dark',b=.01)
        with m.at(.86,.84,.64,rx=D(-18)): m.box(0,0,0,.24,.02,.17,'dark',b=.006,skip='')
        for i in range(3): m.box(-1.45+i*.33,.42,.05,.28,.24,.22,('card','wood','card')[i],b=.01); m.blob(-1.45+i*.33,.42,.31,.12,('tree4','yellow','clay')[i],i+3,sub=1,amp=.25,sc=(1,.85,.6))
    CAMS.append(('store',(.72,3.02,H0+1.62),90)); CAMS.append(('shopfront',(.35,1.02,H0+1.9),0))
    with roof.at(-1.38,1.1,H0+H):
        roof.box(0,Dp/2,0,W+.06,Dp+.06,.1,'cool',b=.02,skip='',top='grey')
        for x,y,w,d in((0,.02,W+.06,.1),(0,Dp-.02,W+.06,.1),(-W/2+.02,Dp/2,.1,Dp-.1),(W/2-.02,Dp/2,.1,Dp-.1)): roof.box(x,y,.08,w,d,.2,'white',b=.015)
        for x in(-1.0,0.2): roof.box(x,1.5,-.03,.16,1.7,.03,'ceil',b=0,skip='t',glow=120)
        tank(roof,-1.25,2.6,.1); roof.box(1.0,2.4,.1,.75,.5,.45,'white',b=.03); 
        with roof.at(1.0,2.145,.33,rx=D(90)): roof.cyl(0,0,0,.17,.01,'mid',n=14)
        dish(roof,1.45,1.0,.1,D(-30)); roof.box(-.2,2.7,.1,.9,.3,.05,'metal',b=.01)
def pharmacy(m):
    W,Dp,H=3.25,3.4,3.55; t=.1
    with m.at(-5.12,1.1,H0):
        m.box(0,Dp/2,0,W,Dp,.05,'tile',b=0); m.box(0,Dp/2+.55,0,W-.02,Dp-1.1,1.95,'white',b=.015,skip='bt')
        for q in(-1,1): m.box(q*(W/2-.12),.55,0,.24,1.1,1.95,'cool',b=.015)
        m.box(0,.06,1.35,W-.4,.12,.6,'cool',b=.01); m.box(0,Dp/2,1.9,W+.04,Dp+.04,.1,'grey',b=.02,skip='')
        m.box(0,.55,1.86,W-.5,.9,.03,'ceil',b=0,skip='t',glow=120)
        shelf(m,-.72,1.0,.05,1.25,4,1.25,11,d=.18,cols=('white','mint','green2','white','blue','cream')); shelf(m,.62,1.0,.05,1.25,4,1.25,12,d=.18,cols=('white','mint','green2','white','blue','cream')); counter(m,-.2,.58,.05,1.5,.26,.42,c='mint',t='white')
        m.box(0,-.05,1.46,W-.3,.1,.36,'sign',b=.02,skip='n',glow=130); text(m,'PHARMACY',0,-.104,1.535,.26)
        # cross sign
        with m.at(W/2-.1,-.34,2.12,rz=D(90)):
            a,b_=.09,.25; P=[(a,-b_),(a,-a),(b_,-a),(b_,a),(a,a),(a,b_),(-a,b_),(-a,a),(-b_,a),(-b_,-a),(-a,-a),(-a,-b_)]; 
            m.n0=m.n; m.slab([(p[0],p[1]+.2) for p in P],.07,'sign',y=0); 
            for i in range(len(m.G)-1,-1,-1):
                if m.F[i][0]>=m.n0: m.G[i]=130
                else: break
        m.box(W/2-.1,-.09,2.29,.05,.16,.05,'metal',b=0)
        m.box(0,Dp/2,2.0,W,Dp,H-2.0,'cream',b=.02,skip='bt'); 
        with m.at(0,0,2.0):
            for i,x in enumerate((-1.05,0,1.05)): win(m,x,.45,.62,.72,(i!=1),panes=2,cool=.1)
            acfan(m,.52,.1)
        with m.at(-W/2,Dp/2,2.0,rz=D(-90)): win(m,-.8,.45,.6,.72); win(m,.7,.45,.6,.72)
        m.box(0,Dp/2,H,W+.06,Dp+.06,.1,'cool',b=.02,skip='',top='grey')
        for x,y,w,d in((0,.02,W+.06,.1),(0,Dp-.02,W+.06,.1),(-W/2+.02,Dp/2,.1,Dp-.1),(W/2-.02,Dp/2,.1,Dp-.1)): m.box(x,y,H+.08,w,d,.22,'white',b=.015)
        tank(m,.9,2.6,H+.1,c='white'); tank(m,.15,2.6,H+.1,c='white'); m.box(-.9,2.4,H+.1,1.0,1.1,.8,'cream',b=.02,top='grey')
        with m.at(-.9,1.85,H+.1): door(m,0,.4,.66,'green')
        dish(m,.8,1.0,H+.1,D(20))
def school(m):
    W,Dp=6.1,3.2; F1,F2=1.55,1.4; H=F1+F2
    with m.at(-11.3,5.3,H0):
        m.box(0,Dp/2+.35,0,W,Dp-.7,H,'cream',b=.025,skip='bt'); m.box(0,Dp/2,H,W+.2,Dp+.1,.12,'white',b=.025,skip='',top='grey'); m.box(0,.34,F1,W+.12,.75,.1,'white',b=.02,skip='')
        # verandah of pointed arches
        for q in(-1,1):
            for i in range(3):
                x=q*(1.22+i*.76)
                with m.at(x,.1,0): m.slab(arch(.52,1.3,.76,F1,n=6,point=.3),.16,'cream')
                win(m,x,F1+.42,.42,.62,panes=1,y=.7,p=.4)
            with m.at(q*1.98,.7,0): door(m,0,.42,.95,'green'); win(m,-.72,.5,.36,.5,panes=1,p=.8); win(m,.72,.5,.36,.5,panes=1,p=.8)
        for i in range(16): m.box(-W/2+.2+i*(W-.4)/15,.02,F1+.1,.03,.03,.24,'white',b=0) if abs(-W/2+.2+i*(W-.4)/15)>.78 else None
        for q in(-1,1): m.box(q*(W/2+.8)/2,.02,F1+.33,W/2-.8,.05,.04,'white',b=0,skip='')
        # clock tower
        TH=4.35; m.box(0,.71,0,1.55,1.68,TH,'white',b=.03,skip='bt'); 
        with m.at(0,-.17,0): m.slab(arch(.72,1.25,.95,1.42,n=7,point=.3),.06,'clay'); m.pane(0,.026,0,.74,1.24,'green')
        win(m,0,1.85,.5,.7,True,panes=2,y=-.13,cool=0)
        with m.at(0,-.12,3.45,rx=D(90)): m.cyl(0,0,0,.42,.05,'clay',n=24,b=.012); m.cyl(0,0,.045,.36,.012,'signT',n=24,glow=131)
        m.box(.0,-.195,3.44,.03,.02,.27,'dark',b=0); 
        with m.at(0,-.195,3.45,rz=0): m.box(.09,0,-.012,.19,.02,.03,'dark',b=0)
        m.box(0,.75,TH,1.75,1.8,.12,'clay',b=.025,skip=''); 
        with m.at(0,.75,TH+.12,rz=D(45)): m.cyl(0,0,0,1.12,.95,'green',n=4,r2=.02,caps='')
        m.sph(0,.75,TH+1.08,.08,'yellow',n=10,m=6)
        for q in(-1,1): m.box(q*2.0,2.0,H+.12,1.2,.7,.05,'solar',b=.01) if q<0 else tank(m,2.2,2.1,H+.12)
        for q in(-1,1):
            with m.at(q*W/2,Dp/2+.35,0,rz=D(90*q)):
                for i in range(3): win(m,-.8+i*.8,.5,.4,.62,panes=1); win(m,-.8+i*.8,F1+.42,.4,.62,panes=1)
    # yard wall and gate
    y=.55; fence(m,-14.35,y,-12.05,y); fence(m,-10.55,y,-8.25,y); fence(m,-14.35,y,-14.35,5.2); fence(m,-8.25,y,-8.25,5.2)
    for q in(-1,1): m.box(-11.3+q*.72,y,H0,.24,.24,1.05,'cream',b=.02); m.box(-11.3+q*.72,y,H0+1.05,.32,.32,.07,'clay',b=.015,skip='')
    with m.at(-11.3,y,H0+1.12):
        P=[(.8,0),(.8,.12)]+[(.8*math.cos(math.pi*i/10),.12+.42*math.sin(math.pi*i/10)) for i in range(1,10)]+[(-.8,.12),(-.8,0)]; m.slab(P,.09,'green'); text(m,'SCHOOL',0,-.05,.13,.3)
    # the two open gate leaves
    for q in(-1,1):
        with m.at(-11.3+q*.6,y+.06,H0,rz=D(90-q*12)):
            for i in range(5): m.box(.08+i*.11,0,.06,.022,.022,.75,'dark',b=0)
            for z in(.08,.45,.8): m.box(.3,0,z,.56,.03,.03,'dark',b=0,skip='')
    CAMS.append(('school',(-10.58,.32,H0+1.42),0))
    for i in range(3): bench(m,-9.1,1.7+i*1.1,D(90),H0+.02)
    with m.at(-13.5,4.55,H0): m.cyl(0,0,0,.035,1.5,'metal',n=7); m.box(0,-.1,1.2,.62,.04,.42,'white',b=.01,skip=''); 
def flats(m):
    W,Dp,fh,nf=6.5,3.5,1.36,4; H=nf*fh
    with m.at(-3.3,6.4,H0):
        m.box(0,Dp/2,0,W,Dp,H,'white',b=.03,skip='bt')
        for q in(-1,1): m.box(q*1.62,-.04,0,.16,.08,H,'clay',b=.01,skip='bn')
        for f in range(nf):
            z=f*fh; m.box(0,Dp/2,z+fh-.05,W+.06,Dp+.06,.06,'cream',b=.012,skip='')
            for i,x in enumerate((-2.4,0,2.4)):
                if f>0:
                    m.box(x,-.3,z-.02,1.28,.6,.07,'cream',b=.012,skip=''); 
                    for q in(-1,1): m.box(x+q*.6,-.3,z+.05,.03,.55,.4,'cool',b=0)
                    m.box(x,-.58,z+.05,1.24,.04,.4,('green','clay','cool')[(i+f)%3],b=.01)
                win(m,x-.3,z+.1,.42,.95,panes=1,sill=False); win(m,x+.3,z+.42,.5,.62,sill=False,panes=1)
                if (i+f)%3==0: acfan(m,x+.84,z+.72)
            for q in(-1,1):
                with m.at(q*W/2,Dp/2,z,rz=D(90*q)): win(m,-.85,.42,.55,.65); win(m,.75,.42,.55,.65)
        m.box(0,Dp/2,H,W+.08,Dp+.08,.1,'cool',b=.02,skip='',top='grey')
        for x,y,w,d in((0,.02,W+.08,.1),(0,Dp-.02,W+.08,.1),(-W/2+.02,Dp/2,.1,Dp-.1),(W/2-.02,Dp/2,.1,Dp-.1)): m.box(x,y,H+.08,w,d,.26,'white',b=.015)
        m.box(1.9,2.3,H+.1,1.5,1.5,1.0,'cream',b=.025,top='grey')
        with m.at(1.9,1.55,H+.1): door(m,-.2,.42,.8,'green'); win(m,.4,.35,.3,.4,True,panes=1)
        tank(m,1.6,2.4,H+1.1); tank(m,2.3,2.4,H+1.1); tank(m,-2.6,2.7,H+.1,.34,.62)
        for x in(-1.9,.3): m.box(x,1.5,H+.1,.035,.035,.8,'metal',b=0)
        m.box(-.8,1.5,H+.84,2.2,.012,.012,'dark',b=0,skip='')
        for i,c in enumerate(('blue','white','clay','mint','white','yellow')): m.box(-1.6+i*.33,1.5,H+.46,.26,.014,.38,c,b=0,skip='')
        dish(m,-2.5,.8,H+.1,D(15)); dish(m,2.6,.7,H+.1,D(-25)); dish(m,-.3,2.7,H+.1,D(-5))
def office(m):
    W,Dp,H1,fh,nf=4.0,3.9,1.45,1.12,5; H=H1+nf*fh
    with m.at(7.35,1.3,H0):
        m.box(0,Dp/2,0,W-.3,Dp-.3,H1,'cool',b=.01,skip='bt'); 
        for q in(-1,0,1): m.box(q*(W/2-.12),.08,0,.18,.18,H1,'white',b=.015,skip='bt')
        for q in(-1,1): m.box(q*(W/2-.12),Dp-.1,0,.18,.18,H1,'white',b=.015,skip='bt'); m.box(q*(W/2-.12),Dp/2,0,.18,.18,H1,'white',b=.015,skip='bt')
        with m.at(0,.15,0): m.pane(-.95,-.012,.06,1.55,1.2,'winL',120); m.pane(.95,-.012,.06,1.55,1.2,'winL',120); m.box(0,-.02,0,.05,.03,1.25,'frame',b=0)
        for q in(-1,1): 
            with m.at(q*(W/2-.15),Dp/2,0,rz=D(90*q)): m.pane(-.9,-.012,.06,1.5,1.2,'winL',120); m.pane(.9,-.012,.06,1.5,1.2,'winL',120)
        m.box(0,-.45,1.12,1.7,.95,.07,'white',b=.02,skip=''); m.box(0,-.45,1.108,1.3,.6,.012,'lampH',b=0,skip='t',glow=110)
        m.box(0,Dp/2,H1-.06,W+.1,Dp+.1,.12,'white',b=.02,skip=''); m.f0=len(m.F)
        m.box(0,Dp/2,H1,W-.08,Dp-.08,H-H1,'navy',b=.02,skip='bt'); m.L[-(len(m.F)-m.f0):]=['V']*(len(m.F)-m.f0)
        for rz,w,cx,cy in((0,W-.08,0,.04),(D(90),Dp-.08,W/2-.04,Dp/2),(D(-90),Dp-.08,-W/2+.04,Dp/2)):
            with m.at(cx,cy,H1,rz=rz):
                n=6; cw=w/n
                for f in range(nf):
                    for i in range(n):
                        lit=R.random()<.5; m.pane(-w/2+cw*(i+.5),-.008,f*fh+.16,cw-.075,fh-.24,('winC' if R.random()<.65 else 'winL') if lit else 'winD',gid() if lit else 0)
                    m.box(0,-.03,f*fh+fh-.09,w+.02,.06,.1,'white',b=.01,skip='n')
                for i in range(n+1): m.box(-w/2+cw*i,-.045,0,.05,.1,H-H1,'white',b=.01,skip='bn')
        m.box(0,Dp/2,H,W+.06,Dp+.06,.14,'white',b=.025,skip='',top='grey')
        for x,y,w,d in((0,.02,W+.06,.1),(0,Dp-.02,W+.06,.1),(-W/2+.02,Dp/2,.1,Dp-.1),(W/2-.02,Dp/2,.1,Dp-.1)): m.box(x,y,H+.1,w,d,.26,'white',b=.015)
        m.box(-.7,2.4,H+.12,1.5,1.4,.6,'cool',b=.03); m.box(1.0,2.6,H+.12,.9,.9,.42,'white',b=.03); m.cyl(1.0,2.6,H+.54,.3,.05,'mid',n=16,b=.01); m.cyl(1.0,1.1,H+.12,.02,1.5,'metal',n=6); m.sph(1.0,1.1,H+1.64,.05,'red',n=8,m=5)
        for i in range(3): m.box(-1.2+i*.62,.9,H+.12,.56,.8,.05,'solar',b=.008)
    CAMS.append(('office',(5.3,1.05,H0+1.75),-20))
def factory(m):
    W,Dp,H=4.7,5.0,2.35
    with m.at(12.25,2.75,H0):
        m.box(0,Dp/2,0,W,Dp,H,'cool',b=.03,skip='bt'); m.box(0,-.02,0,W+.02,.06,.32,'mid',b=.01,skip='bn')
        for i in range(26): m.box(-W/2+.09+i*(W-.18)/25,-.012,.32,.05,.03,H-.36,'cool',b=0,skip='bn') if not(-1.75<-W/2+.09+i*(W-.18)/25<-.05) else None
        # roller door
        m.box(-.9,-.04,0,1.72,.08,1.62,'dark',b=.01,skip='bn')
        for i in range(9): m.box(-.9,-.09,.03+i*.165,1.5,.03,.15,'mint' if i%2 else 'white',b=.008,skip='n')
        m.box(-.9,-.32,1.68,2.0,.62,.06,'green',b=.015,skip=''); door(m,.5,.44,.92,'green',y=-.045); 
        for x in(1.2,1.85): win(m,x,.95,.5,.5,True,cool=.7)
        m.box(1.45,-.045,1.85,1.7,.06,.32,'white',b=.01,skip='n'); text(m,'WAREHOUSE',1.45,-.078,1.93,.23,'green',0)
        # saw-tooth roof with glass
        n=4; d=Dp/n
        for i in range(n):
            y=i*d; z=H; h=.75
            P=[(y,z),(y+d,z),(y+.16,z+h),(y,z+h)]
            V=[[-W/2,*P[0]],[W/2,*P[0]],[W/2,*P[1]],[-W/2,*P[1]],[-W/2,*P[3]],[W/2,*P[3]],[-W/2,*P[2]],[W/2,*P[2]]]
            s=math.hypot(d-.16,h); nr=[0,h/s,(d-.16)/s]
            m.add([V[0],V[1],V[5],V[4]],[[0,-1,0]]*4,[[0,1,2,3]],'white'); m.add([V[4],V[5],V[7],V[6]],[[0,0,1]]*4,[[0,1,2,3]],'white'); m.add([V[6],V[7],V[2],V[3]],[nr]*4,[[0,1,2,3]],'grey')
            m.add([V[0],V[4],V[6],V[3]],[[-1,0,0]]*4,[[0,1,2,3]],'cool'); m.add([V[1],V[2],V[7],V[5]],[[1,0,0]]*4,[[0,1,2,3]],'cool')
            for k in range(5): m.pane(-W/2+W/5*(k+.5),y-.006,z+.12,W/5-.12,.52,'winC',gid())
        for x,hh,r in((1.75,4.6,.24),(1.1,3.9,.19)): 
            m.cyl(x,Dp-.5,H,r,hh-H,'white',n=16,r2=r*.82,b=.02); 
            for z in(hh-.25,hh-.6): m.cyl(x,Dp-.5,z,r*.9+.012,.13,'green',n=16,caps='')
        with m.at(-W/2,Dp/2,0,rz=D(-90)):
            for i in range(4): win(m,-1.7+i*1.1,1.2,.6,.5,cool=.7)
            m.tube([(-2.2,-.08,.3),(-2.2,-.08,1.9),(1.9,-.08,1.9),(1.9,-.08,2.3)],.045,'green2',n=8)
        with m.at(W/2,Dp/2,0,rz=D(90)):
            for i in range(4): win(m,-1.7+i*1.1,1.2,.6,.5,cool=.7)
    # yard: pallets, boxes, bollards, fork lift
    for x,y,s in((13.4,1.25,21),(14.05,1.75,22)): 
        m.box(x+.2,y+.2,H0+.02,.9,.85,.07,'wood',b=.01); boxpile(m,x,y,H0+.09,s,6)
    for i in range(4): m.cyl(10.1+i*1.45,-.12,H0,.05,.34,'yellow',n=8,b=.015)
    with m.at(12.62,1.85,H0+.02,rz=D(-62)):
        m.box(0,0,.12,.36,.62,.24,'yellow',b=.03,skip=''); m.box(0,.2,.36,.34,.2,.14,'dark',b=.02); m.box(0,-.02,.86,.36,.42,.03,'dark',b=.01,skip='')
        for q in(-1,1): m.box(q*.16,-.2,.34,.025,.025,.52,'dark',b=0); m.box(q*.16,.16,.34,.025,.025,.52,'dark',b=0); m.box(q*.12,-.36,.05,.04,.05,1.05,'dark',b=0); m.box(q*.1,-.58,.05,.06,.46,.025,'metal',b=0,skip='')
        for q in(-1,1):
            for yy in(-.2,.2):
                with m.at(q*.19,yy,.1,ry=D(90)): m.cyl(0,0,-.04,.1,.08,'dark',n=12,caps='tb')
    CAMS.append(('factory',(9.82,2.62,H0+2.05),-35))
def gate(m):
    """city gate in the style of the old gates of Bahawalpur"""
    with m.at(2.8,8.7,0):
        w=2.7
        with m.at(0,0,0): m.slab(arch(w,3.05,3.9,3.75,n=10,point=.32),.9,'clay'); 
        with m.at(0,-.47,0): m.slab([(x*1.0,z) for x,z in arch(w+.0,3.05,w+.5,3.45,n=10,point=.32)],.06,'cream')
        for q in(-1,1):
            x=q*2.35
            m.box(x,0,0,1.0,1.15,4.05,'clay',b=.03,skip='bt'); m.box(x,0,0,1.12,1.27,.3,'cream',b=.03); m.box(x,0,2.1,1.08,1.23,.1,'cream',b=.02,skip=''); m.box(x,0,4.0,1.16,1.3,.14,'cream',b=.025,skip='')
            for z,hh in((.5,1.35),(2.45,1.25)):
                with m.at(x,-.59,z): m.slab(arch(.5,hh-.12,.74,hh,n=6,point=.32),.05,'cream'); m.pane(0,.0,0,.5,hh-.3,'winL' if z>2 else 'brick',gid() if z>2 else 0)
            for a in range(6): t=a/6*6.2832; m.cyl(x+.36*math.cos(t),.36*math.sin(t),4.14,.04,.52,'cream',n=7,caps='')
            m.cyl(x,0,4.64,.52,.07,'cream',n=18,b=.02); m.lathe(x,0,4.71,[(.43,0),(.46,.1),(.42,.27),(.28,.45),(.1,.55),(.035,.6),(.05,.66),(0,.78)],'green',n=18)
        m.box(0,0,3.72,3.8,1.0,.12,'cream',b=.02,skip='')
        m.box(0,-.50,3.28,2.5,.08,.42,'green',b=.015,skip='n'); text(m,'BAHAWALPUR',0,-.545,3.39,.28)
        for i in range(9):
            with m.at(-1.6+i*.4,-.4,3.84): m.slab([(.15,0),(.15,.2),(.075,.31),(0,.36),(-.075,.31),(-.15,.2),(-.15,0)],.12,'clay')
        for i in range(9):
            with m.at(-1.6+i*.4,.4,3.84): m.slab([(.15,0),(.15,.2),(.075,.31),(0,.36),(-.075,.31),(-.15,.2),(-.15,0)],.12,'clay')
def watertower(m,x,y):
    with m.at(x,y,H0+.06):
        for a in range(6): t=a/6*6.2832; m.tube([(.62*math.cos(t),.62*math.sin(t),0),(.5*math.cos(t),.5*math.sin(t),2.6)],.055,'white',n=7)
        for z in(.9,1.8): m.cyl(0,0,z,.6-.045*z,.06,'white',n=6,caps='tb')
        m.cyl(0,0,0,.14,2.6,'cool',n=10); m.lathe(0,0,2.5,[(.3,0),(.62,.12),(.98,.48),(1.02,.6),(1.02,1.05),(.98,1.12),(.5,1.34),(.1,1.42),(.08,1.55),(0,1.58)],'white',n=22); m.cyl(0,0,3.28,1.03,.12,'green',n=22,caps='')
def homes(m):
    # house A
    with m.at(-12.45,-9.2,H0):
        m.box(0,1.85,0,3.8,3.5,1.45,'white',b=.03,skip='bt'); m.box(0,1.85,1.45,3.95,3.7,.1,'cool',b=.02,skip='',top='grey'); m.box(-.55,2.15,1.55,2.6,2.7,1.35,'cream',b=.03,skip='bt'); m.box(-.55,2.15,2.9,2.8,2.9,.1,'white',b=.02,skip='',top='grey')
        for x,y,w,d in((-.55,.72,2.8,.08),(-.55,3.58,2.8,.08),(-1.94,2.15,.08,2.8),(.84,2.15,.08,2.8)): m.box(x,y,2.98,w,d,.2,'white',b=.012)
        with m.at(0,.1,0): door(m,-.2,.5,1.0,'green'); win(m,-1.15,.45,.9,.65,True,panes=2,cool=0); m.box(-.2,-.34,1.14,1.1,.7,.06,'clay',b=.015,skip=''); 
        with m.at(1.15,.1,0): m.box(0,-.02,0,1.35,.05,1.12,'frameD',b=0,skip='bn'); [m.box(0,-.05,.03+i*.18,1.25,.02,.165,'cool',b=.006,skip='n') for i in range(6)]
        with m.at(-.55,.8,1.55): win(m,-.65,.35,.75,.7,True,cool=0); win(m,.6,.35,.75,.7,panes=2,lit=False); acfan(m,0,.15)
        for i in range(12): m.box(.95+i*.09,.2,1.55,.025,.025,.36,'dark',b=0)
        m.box(1.44,.2,1.9,1.02,.04,.04,'dark',b=0,skip=''); [m.box(1.92,.25+i*.28,1.55,.025,.025,.36,'dark',b=0) for i in range(12)]; m.box(1.92,1.8,1.9,.04,3.2,.04,'dark',b=0,skip='')
        with m.at(1.9,1.85,0,rz=D(90)): win(m,-.8,.45,.6,.65); win(m,.5,.45,.6,.65,True)
        with m.at(-1.9,1.85,0,rz=D(-90)): win(m,-.6,.45,.6,.65); win(m,.8,.45,.6,.65,True)
        with m.at(.75,2.15,1.55,rz=D(90)): win(m,.2,.35,.6,.7,True)
        tank(m,-1.2,2.8,3.0); dish(m,.3,1.4,3.0,D(10)); planter(m,1.45,.75,.7,3,1.55); 
        for i in range(2): m.box(-1.0+i*.75,1.6,3.0,.68,1.0,.05,'solar',b=.008)
    fence(m,-14.3,-10.62,-10.95,-10.62,.42)
    # house B: single storey with a roof terrace
    with m.at(-7.95,-9.1,H0):
        m.box(0,1.65,0,3.3,3.1,1.45,'clay',b=.03,skip='bt'); m.box(0,1.65,1.45,3.45,3.25,.1,'white',b=.02,skip='',top='tile')
        for x,y,w,d in((0,.08,3.45,.08),(0,3.22,3.45,.08),(-1.68,1.65,.08,3.1),(1.68,1.65,.08,3.1)): m.box(x,y,1.53,w,d,.26,'white',b=.012)
        with m.at(0,.1,0): door(m,.75,.48,1.0,'wood'); win(m,-.65,.42,1.1,.68,True,panes=3,cool=0); m.box(.75,-.3,1.14,.95,.62,.05,'white',b=.012,skip='')
        with m.at(1.65,1.65,0,rz=D(90)): win(m,-.7,.45,.55,.62,True); win(m,.6,.45,.55,.62)
        with m.at(-1.65,1.65,0,rz=D(-90)): win(m,-.6,.45,.55,.62); win(m,.7,.45,.55,.62,True)
        m.box(-.85,2.35,1.55,1.3,1.3,.95,'white',b=.025,top='grey'); 
        with m.at(-.85,1.7,1.55): door(m,0,.42,.78,'green')
        for i in range(2): m.box(.65+.0,1.0+i*.9,1.55,.03,.03,.7,'metal',b=0)
        m.box(.65,1.45,2.2,.012,1.0,.012,'dark',b=0,skip=''); [m.box(.65,1.15+i*.24,1.86,.014,.2,.34,c,b=0,skip='') for i,c in enumerate(('white','blue','clay'))]
        tank(m,-.85,2.4,2.5,.27,.5); 
        with m.at(1.1,.75,1.55): m.box(0,0,.18,.4,.4,.03,'wood',b=.01,skip=''); m.cyl(0,0,0,.02,.95,'metal',n=6); m.lathe(0,0,.72,[(.5,0),(.48,.03),(.02,.27)],'green',n=10); [m.box(.3*math.cos(a),.3*math.sin(a),0,.16,.16,.13,'white',b=.02) for a in(0.6,3.7)]
    fence(m,-9.6,-10.62,-6.3,-10.62,.42); CAMS.append(('home',(-10.45,-9.25,H0+1.75),10))
def studio(m):
    """PiVisen's own studio: a glass room with four people at work"""
    W,Dp,H=4.7,3.6,2.05
    with m.at(7.2,-9.2,H0):
        m.box(0,Dp/2,0,W,Dp,.06,'wood',b=0); m.box(0,Dp-.06,0,W,.12,H,'navy',b=.015); m.box(W/2-.06,Dp/2,0,.12,Dp-.1,H,'navy',b=.015); m.box(-W/2+.06,Dp-.75,0,.12,1.4,H,'navy',b=.015)
        for x in(-W/2+.05,-W/6,W/6,W/2-.05): m.box(x,.05,0,.08,.1,H,'frameD',b=0)
        m.box(-W/2+.05,1.1,0,.1,.08,H,'frameD',b=0); m.box(0,.05,H-.26,W,.12,.26,'navy',b=.01,skip=''); m.box(-W/2+.06,Dp/2,H-.26,.12,Dp,.26,'navy',b=.01,skip='')
        text(m,'PiVisen',-1.25,-.02,H-.215,.27,'signT',131)
        m.box(0,Dp/2,H,W+.3,Dp+.3,.12,'white',b=.03,skip='',top='grey'); [m.box(x,Dp/2-.1,H-.03,.12,2.4,.03,'ceil',b=0,skip='t',glow=120) for x in(-1.2,.2,1.5)]
        # desks and screens
        for x,y in((-1.25,1.55),(.75,1.55)):
            m.box(x,y,.5,1.55,.62,.04,'white',b=.01,skip=''); [m.box(x+q*.7,y,.06,.05,.5,.44,'metal',b=0) for q in(-1,1)]
            for q in(-.38,.38):
                m.box(x+q,y+.12,.54,.05,.05,.14,'dark',b=0); m.box(x+q,y+.13,.64,.5,.03,.31,'dark',b=.008,skip=''); m.pane(x+q,y+.112,.66,.46,.27,'scr',140); m.box(x+q,y-.12,.54,.3,.1,.012,'dark',b=0)
        m.box(0,Dp-.14,.62,1.9,.04,1.02,'dark',b=.012,skip='n'); m.pane(0,Dp-.163,.66,1.82,.94,'scr',140)
        shelf(m,1.95,Dp-.3,.06,.65,4,1.4,33,d=.24); counter(m,-1.75,2.95,.06,.6,.42,.62,c='green'); m.blob(-1.75,2.95,.95,.2,'tree2',9,sub=1,amp=.25)
        # roof: solar panels, plants, ac
        for i in range(4):
            with m.at(-1.4+i*.82,2.1,H+.12,rx=D(16)): m.box(0,0,.12,.76,1.15,.04,'solar',b=.006,skip='')
            m.box(-1.4+i*.82,2.55,H+.12,.6,.04,.26,'metal',b=0)
        planter(m,-1.3,.35,1.6,41,H+.12); planter(m,.9,.35,1.6,44,H+.12); m.box(1.85,2.6,H+.12,.55,.42,.4,'white',b=.02)
    CAMS.append(('studio',(9.75,-9.45,H0+1.85),25))
    planter(m,5.35,-9.95,.9,51,H0+.06); planter(m,9.0,-9.95,.9,55,H0+.06)
def park(m):
    zp=H0+.06
    with m.at(-2.4,-7.1,zp+.004):
        m.lathe(0,0,0,[(.86,0),(.88,.2),(.86,.23),(.74,.23),(.72,.2),(.72,.12)],'white',n=26,sharp=(1,2,3,4)); m.plate([(.725*math.cos(t/26*6.28319),.725*math.sin(t/26*6.28319)) for t in range(26)],.10,.03,'water',b=.004); m.cyl(0,0,.1,.1,.4,'white',n=12,r2=.07); m.lathe(0,0,.48,[(.06,0),(.3,.09),(.33,.13),(.3,.13),(0,.08)],'white',n=18,sharp=(2,3)); m.cyl(0,0,.6,.045,.2,'white',n=10); m.sph(0,0,.84,.07,'green2',n=10,m=6)
    for x,y,rz in((-4.0,-7.0,D(100)),(-1.2,-8.75,D(200)),(-.55,-6.9,D(-70)),(-3.4,-5.5,D(20))): bench(m,x,y,rz,zp)
    T=((-4.9,-10.0,1.15,'tree1'),(-4.6,-4.6,1.1,'tree2'),(-3.2,-10.1,.9,'tree2'),(.55,-9.9,1.1,'tree3'),(.6,-8.2,.95,'tree2'),(.5,-6.7,1.05,'tree1'),(-2.7,-4.45,.85,'tree3'),(-4.95,-6.0,1.0,'tree3'),(-4.9,-7.9,.85,'tree4'),(-1.9,-9.5,.7,'tree4'))
    for i,(x,y,s,c) in enumerate(T): tree(m,x,y,s,c,i*3+1,zp)
    # tea cart
    with m.at(-.25,-4.6,zp,rz=D(8)):
        m.box(0,0,.28,1.0,.5,.32,'green',b=.02,skip=''); m.box(0,0,.6,1.08,.58,.035,'wood',b=.01,skip='')
        for q in(-1,1):
            m.box(q*.48,-.22,.62,.03,.03,.72,'white',b=0); m.box(q*.48,.22,.62,.03,.03,.72,'white',b=0)
            with m.at(q*.32,-.27,.2,rx=D(90)): m.cyl(0,0,0,.2,.04,'dark',n=16,caps='tb'); m.cyl(0,0,.035,.07,.02,'cream',n=10)
            with m.at(q*.32,.31,.2,rx=D(90)): m.cyl(0,0,0,.2,.04,'dark',n=16,caps='tb')
        for i in range(7):
            with m.at(-.525+i*.175,0,1.36): m.slab([(.0875,0),(.0875,.03),(-.0875,.03),(-.0875,0)],.76,'line' if i%2 else 'clay')
        m.lathe(.25,0,.635,[(.1,0),(.13,.06),(.11,.15),(.05,.18),(.05,.21),(0,.22)],'metal',n=12); [m.cyl(-.3+i*.09,-.12,.635,.026,.06,'cream',n=8) for i in range(4)]; m.box(-.25,.1,.635,.3,.16,.12,'card',b=.01)
    for x,y in((-1.15,-4.75),(-1.35,-5.2)): m.cyl(x,y,zp,.12,.2,'blue',n=10,r2=.1,b=.015)
def street(m):
    for x in(-13.6,-8.0,-3.4,8.8,14.3): lamp(m,x,-.12,0)
    for x in(-11.2,-5.75,.1,6.6,11.6): lamp(m,x,-3.48,D(180))
    lamp(m,1.22,5.9,D(90)); lamp(m,4.38,6.6,D(-90)); lamp(m,1.22,-7.6,D(90)); lamp(m,4.38,-6.4,D(-90))
    # camera poles
    def pole(name,x,y,rz,h=2.0):
        with m.at(x,y,H0,rz=rz): m.cyl(0,0,0,.075,.12,'dark',n=8); m.cyl(0,0,0,.04,h,'white',n=8); m.box(0,-.12,h-.09,.05,.28,.05,'white',b=.008,skip=''); m.box(0,.03,h*.5,.16,.12,.24,'white',b=.015)
        c,s=math.cos(rz),math.sin(rz); CAMS.append((name,(x+s*.26,y-c*.26,H0+h-.04),math.degrees(rz)))
    pole('cross1',1.2,-.05,D(35),2.15); pole('cross2',4.4,-3.55,D(215),2.15); pole('park',-5.75,-6.4,D(80),1.95); pole('north',1.15,7.2,D(60),2.0); pole('parking',10.05,-7.2,D(80),1.95); pole('west',-7.55,-.1,D(-20),2.0)
    # street trees and planters
    for i,(x,y,s,c) in enumerate(((-6.85,-.02,.8,'tree2'),(5.35,.2,.85,'tree1'),(9.55,.1,.8,'tree3'),(-9.6,-3.55,.85,'tree1'),(-7.4,-3.55,.75,'tree4'),(8.1,-3.65,.85,'tree2'),(9.75,-3.7,.8,'tree1'),(13.6,-3.6,.85,'tree3'),(1.05,4.95,.7,'tree2'),(4.6,-5.0,.8,'tree1'),(4.65,-8.1,.8,'tree3'))): tree(m,x,y,s,c,200+i)
    for i,(x,y,s,c) in enumerate(((5.3,7.0,1.0,'tree2'),(5.6,9.6,1.15,'tree1'),(8.9,9.8,1.05,'tree3'),(9.0,6.6,.9,'tree2'),(6.0,8.3,.8,'tree4'),(-13.6,9.8,1.1,'tree1'),(-12.0,9.9,.9,'tree2'),(-10.3,9.8,1.1,'tree3'),(-8.9,9.7,.95,'tree1'),(-7.1,6.0,.75,'tree4'),(-7.1,7.6,.8,'tree1'),(-7.1,9.4,.8,'tree2'),(.65,6.2,.75,'tree1'),(.65,9.8,.8,'tree4'),(-13.6,-4.45,.75,'tree2'),(-11.9,-4.45,.7,'tree1'),(-10.2,-4.45,.8,'tree3'),(-8.6,-4.45,.7,'tree2'),(-6.8,-4.45,.75,'tree1'))): tree(m,x,y,s,c,300+i,H0+.06)
    for i in range(5): cypress(m,-14.5+.0,-9.0+i*.62,.8)
    for x,y,h,s in((-10.35,-8.0,2.9,1),(-10.25,-6.5,2.4,2),(10.0,8.3,3.0,3),(14.35,-10.0,2.7,5),(14.4,-6.9,2.3,6),(.9,10.35,2.6,7),(4.75,10.3,2.9,8)): palm(m,x,y,h,s)
    planter(m,-3.35,.05,.9,61); planter(m,.05,.2,.8,64); planter(m,6.1,.15,1.2,67); planter(m,8.0,.15,.9,70)
    for x,y in((-3.9,.2),(5.0,-3.75),(1.2,-4.0),(-8.0,.1)): binn(m,x,y)
    watertower(m,7.35,8.3); bench(m,-5.9,.12,0); bench(m,7.2,-3.7,D(180)); bench(m,-10.6,-3.7,D(180))
    # car park shade with solar panels
    for x in(10.9,13.9):
        for y in(-9.9,-8.5): m.cyl(x,y,H0,.045,1.25,'white',n=8)
    with m.at(12.4,-9.2,H0+1.22,rx=D(-6)):
        m.box(0,0,0,3.7,1.9,.05,'white',b=.012,skip='')
        for i in range(4):
            for j in range(2): m.box(-1.35+i*.9,-.45+j*.9,.05,.84,.84,.025,'solar',b=.005)
def parked(m):
    z=H0+.012
    for x,y,rz,c in((11.22,-5.2,180,'white'),(13.05,-5.25,180,'blue'),(12.12,-9.2,0,'cool'),(13.95,-9.15,0,'clay')):
        with m.at(x,y,z,rz=D(rz)): A.car(m,c)
    with m.at(-11.25,-10.05,H0+.07,rz=D(4)): A.car(m,'green')
    with m.at(11.75,.62,H0+.02,rz=D(-90)): A.truck(m)
    for x,y,rz,c in((-2.75,.62,158,'red'),(-2.35,.60,160,'navy'),(-5.9,.60,165,'green'),(8.55,.75,190,'blue')):
        with m.at(x,y,H0,rz=D(rz)): A.bike(m,c)
def build():
    g,k=ground(); t=Mesh('town'); r=Mesh('roof')
    store(t,r); pharmacy(t); school(t); flats(t); office(t); factory(t); gate(t); homes(t); studio(t); park(t); street(t); parked(t)
    gl=Mesh('glass')
    with gl.at(-1.38,1.1,H0): gl.pane(-.46,.03,.32,2.34,1.05,'winD'); 
    with gl.at(7.2,-9.2,H0): 
        for x in(-1,0,1): gl.pane(x*4.7/3,.05,.06,1.48,1.72,'winD')
        with gl.at(-2.3,.55,0,rz=D(-90)): gl.pane(0,0,.06,1.0,1.72,'winD'); gl.pane(-1.2,0,.06,1.3,1.72,'winD')
    global GLASS; GLASS=gl
    return dict(ground=g,marks=k,town=t,roof=r)
if __name__=='__main__':
    o=build(); 
    for k,v in o.items(): print(k,v.n,'verts',len(v.F),'faces')
    print(len(CAMS),'cams',len(LAMPS),'lamps',len(TEXTS),'texts')
