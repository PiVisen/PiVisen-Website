"""Things that move: vehicles, people, camera heads, the PiLENS box. Forward is -y. Used for parked copies too."""
from meshlib import *
def tbox(m,x,y,z,sx,sy,sz,mat,tx=1,ty=1,b=.03,skip='b',dy=0,top=None,lm='V'):
    """rounded box whose top is smaller (car cabins)"""
    q=Mesh('q'); q.box(0,0,0,sx,sy,sz,mat,b=b,skip=skip,top=top); V=q.V[0].copy(); N=q.N[0].copy(); f=np.clip(V[:,2]/sz,0,1); V[:,0]*=1-f*(1-tx); V[:,1]=V[:,1]*(1-f*(1-ty))+dy*f
    N[:,2]+=np.abs(N[:,0])*(sx/2*(1-tx))/sz; fr=np.where(N[:,1]<0,(sy/2*(1-ty)+dy)/sz,(sy/2*(1-ty)-dy)/sz); N[:,2]+=np.abs(N[:,1])*fr
    N/=np.linalg.norm(N,axis=1,keepdims=True); m.add(V+[x,y,z],N,q.F,q.M,0,lm)
def wheel(m,x,y,r=.13,w=.09,hub='cool'):
    with m.at(x,y,r,ry=D(90)):
        m.lathe(0,0,-w/2,[(0,0),(r*.86,0),(r,w*.18),(r,w*.82),(r*.86,w),(0,w)],'dark',n=16,sharp=(1,4))
        for z in(-w/2-.004,w/2+.004): m.cyl(0,0,z-.003,r*.55,.006,hub,n=12,caps='tb')
def lights(m,w,yf,yr,z,s=.07):
    for q in(-1,1): m.box(q*w,yf,z,s*1.5,.02,s,'lampH',b=0,skip='',glow=170); m.box(q*w,yr,z,s*1.4,.02,s*.9,'red',b=0,skip='',glow=171)
def car(m,c='white'):
    m.box(0,0,.12,.70,1.62,.24,c,b=.05,skip=''); tbox(m,0,.06,.34,.66,1.12,.26,'winD',.80,.70,b=.03,dy=.05); tbox(m,0,.09,.585,.55,.80,.03,c,.94,.94,b=.012,skip='')
    for q in(-1,1):
        for y,w in((-.30,.035),(.14,.045),(.54,.045)): 
            with m.at(q*.312,y+.02,.35,ry=D(-14*q),rx=D(0)): m.box(0,0,0,.03,w,.25,c,b=.006,skip='b')
    for q in(-1,1):
        for y in(-.50,.52): wheel(m,q*.30,y,.13,.1)
        m.box(q*.40,-.36,.40,.08,.05,.055,c,b=.012,skip='')
    m.box(0,-.80,.13,.62,.05,.09,'mid',b=.012,skip=''); m.box(0,.80,.13,.62,.05,.09,'mid',b=.012,skip=''); lights(m,.24,-.812,.812,.25); m.box(0,-.815,.2,.2,.01,.05,'cream',b=0,skip='')
def rickshaw(m,c='green',r='cream'):
    tbox(m,0,.18,.10,.60,.78,.30,c,.96,.96,b=.05,skip=''); tbox(m,0,-.38,.12,.42,.42,.34,c,.62,.55,b=.06,skip='',dy=.05)
    m.box(0,-.10,.10,.52,.30,.05,'mid',b=.01,skip=''); m.box(0,.24,.38,.50,.30,.07,'dark',b=.025,skip=''); m.box(0,.43,.40,.52,.07,.28,'dark',b=.025,skip=''); m.box(0,-.09,.30,.26,.16,.07,'dark',b=.02,skip='')
    for q in(-1,1): m.box(q*.275,.53,.38,.035,.035,.42,'dark',b=0); m.box(q*.235,-.27,.42,.03,.03,.38,'dark',b=0)
    with m.at(0,-.265,.46,rx=D(-8)): m.box(0,0,0,.44,.012,.30,'winD',b=0,skip='')
    m.box(0,.56,.42,.56,.03,.34,r,b=.01,skip=''); tbox(m,0,.13,.80,.64,.98,.085,r,.86,.90,b=.03,skip='')
    m.box(0,-.30,.60,.03,.03,.02,'dark',b=0,skip=''); m.box(0,-.2,.52,.34,.025,.025,'dark',b=0,skip='')
    wheel(m,0,-.52,.115,.075); [wheel(m,q*.27,.42,.115,.075) for q in(-1,1)]; tbox(m,0,-.52,.20,.17,.32,.05,c,.8,.8,b=.02,skip='')
    m.box(0,-.60,.31,.09,.03,.09,'lampH',b=.0,skip='',glow=170); [m.box(q*.22,.585,.24,.07,.02,.06,'red',b=0,skip='',glow=171) for q in(-1,1)]; m.box(0,.60,.22,.22,.012,.07,'yellow',b=0,skip='')
def pickup(m,c='white'):
    tbox(m,0,-.52,.14,.66,.56,.36,c,1,1,b=.05,skip=''); tbox(m,0,-.49,.49,.64,.50,.27,'winD',.88,.78,b=.03,dy=.04); tbox(m,0,-.45,.75,.57,.40,.035,c,.95,.95,b=.012,skip='')
    m.box(0,.36,.20,.68,1.18,.06,c,b=.012,skip=''); [m.box(q*.325,.36,.26,.03,1.18,.2,c,b=.008,skip='') for q in(-1,1)]; m.box(0,.94,.26,.66,.03,.2,c,b=.008,skip=''); m.box(0,-.22,.26,.66,.03,.34,c,b=.008,skip='')
    for i,(x,y,z,s,k) in enumerate(((-.15,.02,.26,.27,'card'),(.16,.05,.26,.24,'clay'),(-.14,.36,.26,.28,'wood'),(.15,.37,.26,.27,'card'),(.0,.18,.54,.25,'card'),(-.05,.70,.26,.24,'mint'))): m.box(x,y,z,s,s,s*.95,k,b=.012,skip='')
    for q in(-1,1): [wheel(m,q*.29,y,.125,.09) for y in(-.52,.58)]
    lights(m,.23,-.805,.965,.27); m.box(0,-.80,.16,.62,.03,.07,'mid',b=.008,skip='')
def bike(m,c='green'):
    for y in(-.30,.28): wheel(m,0,y,.125,.045,'metal')
    tbox(m,0,-.02,.27,.10,.26,.10,c,.8,.8,b=.03,skip=''); m.box(0,.20,.31,.12,.32,.05,'dark',b=.02,skip=''); m.box(0,.02,.12,.09,.2,.14,'metal',b=.02,skip='')
    m.tube([(0,-.30,.125),(0,-.22,.42)],.014,'metal',n=6); m.tube([(-.15,-.17,.44),(0,-.22,.43),(.15,-.17,.44)],.012,'dark',n=6); m.tube([(0,.05,.16),(0,.28,.13)],.014,'metal',n=6); m.box(0,-.265,.36,.07,.05,.07,'lampH',b=0,skip='',glow=170); m.box(0,.37,.30,.06,.02,.04,'red',b=0,skip='',glow=171)
def truck(m):
    """the painted trucks of Pakistan"""
    tbox(m,0,-1.0,.20,.92,.56,.62,'green',1,.96,b=.04,skip=''); m.box(0,-1.285,.52,.76,.02,.26,'winD',b=0,skip=''); m.box(0,-1.29,.22,.80,.05,.13,'yellow',b=.015,skip='')
    for q in(-1,1): m.box(q*.463,-1.0,.52,.012,.30,.24,'winD',b=0,skip='')
    m.box(0,.42,.24,.98,2.2,.10,'dark',b=.015,skip=''); m.box(0,.42,.34,1.0,2.24,.86,'blue',b=.02,skip='')
    m.slab([(x,.80+z) for x,z in((.50,0),(.50,.30),(.34,.44),(.20,.40),(0,.60),(-.20,.40),(-.34,.44),(-.50,.30),(-.50,0))],.07,'yellow',y=-.92,front='clay')
    for q in(-1,1):
        with m.at(q*.502,.42,.34,rz=D(90*q)):
            m.box(0,-.006,.03,2.18,.012,.09,'yellow',b=0,skip='n'); m.box(0,-.006,.74,2.18,.012,.09,'yellow',b=0,skip='n')
            for i in range(6):
                x=-.90+i*.36; c=('white','yellow','green2')[i%3]; e=('clay','navy','white')[i%3]
                m.add([[x,-.010,.17],[x+.16,-.010,.43],[x,-.010,.69],[x-.16,-.010,.43]],[[0,-1,0]]*4,[[0,1,2,3]],c); m.add([[x,-.016,.29],[x+.085,-.016,.43],[x,-.016,.57],[x-.085,-.016,.43]],[[0,-1,0]]*4,[[0,1,2,3]],e)
    for i in range(3):
        with m.at(-.32+i*.32,-.965,1.0): m.add([[0,0,-.08],[.07,0,.02],[0,0,.12],[-.07,0,.02]],[[0,-1,0]]*4,[[0,1,2,3]],('white','green2','white')[i])
    for q in(-1,1): [wheel(m,q*.40,y,.17,.13) for y in(-1.0,.72,1.12)]
    lights(m,.33,-1.292,1.55,.36,.08)
def camhead(m):
    """bullet camera, lens at the origin looking to -y"""
    with m.at(0,.02,0,rx=D(-90)): m.lathe(0,0,0,[(.052,0),(.058,.006),(.058,.24),(.05,.26),(0,.26)],'white',n=16,sharp=(1,2,3)); 
    with m.at(0,.022,0,rx=D(90)): m.cyl(0,0,0,.05,.004,'dark',n=16)
    with m.at(0,.012,0,rx=D(90)): m.cyl(0,0,0,.022,.008,'scr',n=12,glow=172)
    m.box(0,.12,.058,.14,.34,.014,'white',b=.005,skip=''); [m.box(q*.066,.12,.03,.01,.34,.04,'white',b=0,skip='') for q in(-1,1)]; m.box(0,.17,.07,.03,.05,.08,'white',b=0,skip='')
def pilens(m,s=1.0):
    """the PiLENS box: dark rounded case, round lens with a green ring"""
    with m.at(0,0,0,sc=s):
        m.box(0,0,.02,.42,.26,.25,'dark',b=.035,skip=''); m.box(0,-.128,.045,.36,.012,.20,'navy',b=.004,skip='n')
        for q in(-1,1): m.box(q*.14,0,0,.05,.18,.025,'dark',b=0)
        with m.at(-.07,-.134,.145,rx=D(90)):
            m.cyl(0,0,0,.070,.022,'mid',n=22,b=.005); m.lathe(0,0,.022,[(.062,0),(.062,.006),(.046,.006),(.046,0)],'strip',n=26,sharp=(1,2),glow=173); m.cyl(0,0,.02,.040,.010,'dark',n=18,b=.004); m.sph(0,0,.022,.022,'scr',n=10,m=5,sc=(1,1,.6),glow=0)
        m.box(.11,-.138,.075,.022,.01,.022,'strip',b=0,skip='',glow=173); [m.box(.15,-.138,.075+i*.02,.07,.008,.008,'mid',b=0,skip='') for i in range(5)]
# ---- people: separate parts so that the page can swing arms and legs. Height .74 for an adult
def person_parts():
    P={}
    def new(n): P[n]=Mesh(n); return P[n]
    b=new('body'); b.lathe(0,0,0,[(.060,.0),(.074,.02),(.078,.07),(.072,.13),(.083,.20),(.086,.245),(.066,.285),(.03,.300),(.026,.33)],'white',n=12)          # shirt, hips at z=0
    b=new('kurta'); b.lathe(0,0,0,[(.098,-.135),(.092,-.06),(.080,.03),(.074,.12),(.083,.20),(.086,.245),(.066,.285),(.03,.300),(.026,.33)],'white',n=12)      # long shirt
    h=new('head'); h.sph(0,0,.055,.062,'skin',n=12,m=8,sc=(.95,1,1.1))
    h=new('hair'); h.lathe(0,.006,.0,[(.056,.052),(.066,.072),(.062,.100),(.040,.124),(0,.132)],'hair',n=12)
    h=new('scarf'); h.lathe(0,.010,.0,[(.092,-.075),(.080,-.03),(.070,.02),(.074,.062),(.066,.104),(.040,.130),(0,.140)],'white',n=14)
    h=new('cap'); h.lathe(0,0,.0,[(.065,.070),(.066,.092),(.05,.118),(0,.126)],'yellow',n=12); h.cyl(0,-.03,.068,.066,.008,'yellow',n=12,caps='tb')
    a=new('arm'); a.lathe(0,0,-.235,[(0,-.02),(.018,-.012),(.022,.01),(.021,.10),(.026,.20),(.024,.235),(0,.25)],'white',n=8); 
    l=new('leg'); l.lathe(0,0,-.315,[(.030,0),(.033,.10),(.042,.24),(.040,.315),(0,.33)],'white',n=9); l.box(0,-.022,-.335,.056,.115,.035,'dark',b=.012,skip='')
    k=new('bag'); k.box(0,.085,.09,.115,.06,.15,'white',b=.02,skip='')
    k=new('parcel'); k.box(0,-.15,.10,.17,.14,.13,'card',b=.01,skip='')
    return P
def cat(m,c='clay'):
    with m.at(0,.03,.105,rx=D(90)): m.lathe(0,0,-.085,[(0,0),(.034,.012),(.042,.06),(.038,.13),(.026,.17),(0,.18)],c,n=10)
    m.sph(0,-.085,.150,.038,c,n=10,m=6); [m.lathe(q*.022,-.082,.176,[(.014,0),(0,.034)],c,n=6) for q in(-1,1)]; [m.box(q*.022,y,0,.016,.02,.085,c,b=0) for q in(-1,1) for y in(-.045,.085)]; m.tube([(0,.115,.115),(0,.165,.15),(0,.175,.215)],.010,c,n=6)
