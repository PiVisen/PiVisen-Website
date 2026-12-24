"""Four 3D scenes for the service cards: cloud, learning, backend, software. python scenes.py <name> [samples]"""
import sys, math, random; from lib import *
import bpy
n=sys.argv[1]; spp=int(sys.argv[2]) if len(sys.argv)>2 else 40
s=reset(1120,840,spp,True); world(.40,(.92,.98,1)); area(-5,-4,6.5,3,480,(0,0,.6)); area(6,-4,3,4,90,(0,0,.6),(.85,1,.96)); area(2,6,5,3,230,(0,0,.8)); ground(0)
W=mat('white',(.80,.84,.85),.42); M=mat('mist',(.42,.58,.60),.5); N=mat('navy',(.012,.035,.075),.34); G=mat('grn',(.008,.20,.145),.36); L=mat('lens',(.03,.52,.35),.33); E=mat('glo',(.05,.9,.62),.4,emit=2.6); C=mat('clayo',(.70,.36,.20),.5); Y=mat('cream',(.86,.70,.48),.5); K=mat('blk',(.02,.028,.04),.45)
R=math.radians
def curve(pts,r,m):
    c=bpy.data.curves.new('c','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=6; c.resolution_u=24; sp=c.splines.new('BEZIER'); sp.bezier_points.add(len(pts)-1)
    for b,p in zip(sp.bezier_points,pts): b.co=p; b.handle_left_type=b.handle_right_type='AUTO'
    o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o); o.data.materials.append(m); return o
def bead(p,r=.055): return sph(*p,r,E)
def plate(w,d,m=None,h=.09): return box(0,0,h/2,w,d,h,m or W,.045)
if n=='cloud':
    plate(4.3,2.5)
    for x in(-.98,.62):
        box(x,.15,.09+.83,1.02,.95,1.66,N,.05)
        for i in range(6):
            z=.33+i*.25; box(x,-.335,z,.86,.03,.17,K,.018); [sph(x-.34+j*.085,-.355,z,.02,E if (i*3+j*5)%4 else Y) for j in range(3)]; [box(x+.02+j*.075,-.352,z,.035,.012,.09,M,.004) for j in range(5)]
    b=[(-1.15,0,2.75,.62),(-.45,-.05,3.02,.80),(.42,.02,2.95,.74),(1.08,0,2.70,.55),(0,-.1,2.66,.72),(-.62,-.2,2.62,.55),(.68,-.18,2.62,.56),(-1.55,.05,2.58,.40),(1.48,.05,2.55,.38)]
    ob=[]
    for x,y,z,r in b: bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=r,location=(x,y,z)); ob.append(bpy.context.object)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ob]; bpy.context.view_layer.objects.active=ob[0]; bpy.ops.object.join(); o=bpy.context.object
    m=o.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.045; q=o.modifiers.new('s','SMOOTH'); q.iterations=14; q.factor=.6; o.data.materials.clear(); o.data.materials.append(mat('cloudm',(.74,.82,.84),.65)); m.use_smooth_shade=True
    for x0,x1,y in((-1.2,-.78,-.05),(-.78,-.40,.1),(.42,.10,.1),(.85,.55,-.05)):
        P=[(x0,y,1.74),(x0+.02,y-.05,1.98),(x1,y-.05,2.18),(x1,y,2.5)]; curve(P,.032,L); bead(((x0+x1)/2,y-.075,2.08),.06)
    h=bullet(1.78,-.62,1.02,.36); h.rotation_euler=(R(12),0,R(-38)); cyl(1.78,-.55,.5,.035,.9,W); cyl(1.78,-.55,.11,.14,.05,W); curve([(1.72,-.55,.86),(1.5,-.2,.5),(1.3,.05,.42),(1.1,.1,.5)],.022,L)
    cam((-2.8,-8.9,4.7),(.12,-.05,1.58),49)
if n=='learning':
    plate(5.6,3.0)
    box(0,.25,.62,5.0,.86,.16,W,.05); box(0,.25,.72,4.86,.70,.05,K,.02)
    for x in(-2.5,2.5): cyl(x,.25,.64,.13,.74,M,(R(90),0,0),.02)
    for x in(-1.9,0,1.9):
        for y in(-.08,.58): cyl(x,y,.3,.05,.46,M)
    for x in(-.52,.52): box(x,.25+.62,.98,.22,.2,1.75,N,.05); box(x,.25-.62,.98,.22,.2,1.75,N,.05)
    box(0,.25,1.92,1.4,1.55,.30,W,.09); box(0,.25,1.755,1.1,1.2,.03,E,.01); box(0,-.545,1.92,.62,.03,.16,N,.03); [sph(-.18+i*.18,-.57,1.92,.036,E) for i in range(3)]
    area(0,.25,1.7,.9,26,(0,.25,0),(.2,1,.75))
    z=.745; r=random.Random(3)
    cube=lambda x,y,z,m,a=0,k=.34: box(x,y,z+k/2,k,k,k,m,.04,(0,0,R(a)))
    cube(-2.15,.2,z,C,18); sph(-1.62,.42,z+.18,.18,W); cube(-1.18,.12,z,L,-12); cyl(-1.0,.48,z+.15,.15,.30,Y); cube(0,.25,z,L,0)
    cube(1.05,.25,z,L,0); sph(1.62,.25,z+.18,.18,W); cube(2.12,.25,z,L,0)
    for x,m,kind in((-.98,G,'c'),(.98,N,'s')):
        for dx,dy,w,d in((0,-.36,1.2,.06),(0,.36,1.2,.06),(-.57,0,.06,.78),(.57,0,.06,.78)): box(x+dx,-1.0+dy,.36,w,d,.52,m,.025)
        for i in range(8):
            px,py=x-.36+(i%4)*.24,-1.16+(i//4)*.32; pz=.42+.06*r.random()
            if kind=='c': cube(px,py,pz,L if i%3 else W,r.uniform(-30,30),.25)
            else: sph(px,py,pz+.14,.145,W if i%3 else Y)
    cam((-3.2,-8.2,5.1),(0,-.15,.86),50)
if n=='backend':
    plate(5.2,3.1)
    e=empty(-.95,.55,1.42); e.rotation_euler=(R(-7),0,R(9))
    box(0,0,0,2.75,.14,2.1,W,.06,par=e); box(0,-.075,.90,2.75,.06,.30,N,.03,par=e); [sph(-1.18+i*.17,-.12,.90,.045,m,e) for i,m in enumerate((C,Y,L))]
    rows=[(0,[(.5,L),(.75,M)]),(.22,[(.85,N),(.4,C)]),(.22,[(.35,M),(.9,L)]),(.44,[(.6,Y),(.45,N)]),(.44,[(1.05,M)]),(.22,[(.4,L),(.3,C),(.45,M)]),(0,[(.6,N)])]
    for i,(ind,seg) in enumerate(rows):
        x=-1.16+ind
        for w,m in seg: box(x+w/2,-.10,.58-i*.225,w,.07,.115,m,.03,par=e); x+=w+.1
    box(-.95,.62,.13,1.1,.55,.10,M,.03)
    for i in range(3): cyl(1.12,-.35,.30+i*.40,.60,.33,N,v=96,bev=.05); cyl(1.12,-.35,.50+i*.40,.55,.09,E if i==1 else L,v=96)
    cyl(1.12,-.35,1.285,.60,.05,W,v=96,bev=.02); [sph(.93+i*.12,-.93,.30+j*.40,.026,E) for i in range(3) for j in range(3)]
    p=empty(2.18,-.65,.86); p.rotation_euler=(R(-8),0,R(-18)); box(0,0,0,.74,.10,1.42,N,.075,par=p); box(0,-.05,0,.64,.03,1.28,W,.05,par=p); box(0,-.09,.36,.52,.05,.24,L,.04,par=p); box(-.03,-.09,.04,.44,.05,.13,M,.03,par=p); box(-.07,-.09,-.16,.36,.05,.13,M,.03,par=p); box(0,-.09,-.42,.5,.05,.17,G,.04,par=p)
    curve([(-.95,-.05,.14),(-.75,-.85,.15),(.1,-1.05,.15),(.7,-.75,.17)],.045,L); curve([(1.6,-.7,.17),(1.8,-1.15,.15),(2.1,-1.1,.15),(2.16,-.72,.2)],.045,L); curve([(-2.05,.55,.14),(-2.2,-.2,.15),(-1.6,-.95,.15),(-1.15,-1.05,.15)],.045,L)
    bead((-.35,-1.0,.2),.075); bead((1.9,-1.17,.2),.075); bead((-2.13,-.35,.2),.075)
    box(-1.05,-1.05,.24,.52,.40,.24,W,.05); box(-1.05,-1.26,.24,.34,.02,.10,N,.02); sph(-1.16,-1.275,.24,.026,E); sph(-1.05,-1.275,.24,.026,E)
    cam((-2.0,-8.4,4.0),(.12,-.05,1.02),50)
if n=='software':
    plate(5.0,3.2)
    box(-.35,-.35,.15,3.1,2.0,.12,W,.05); box(-.35,-.10,.215,2.8,1.0,.02,M,.02)
    for r_ in range(4):
        for c_ in range(11): box(-1.57+c_*.244,.24-r_*.225,.235,.20,.18,.045,N if (r_*c_+c_)%9 else L,.02)
    box(-.35,-1.0,.215,.9,.45,.02,M,.02)
    e=empty(-.35,.66,.22); e.rotation_euler=(R(-14),0,0); box(0,0,1.02,3.1,.10,2.0,W,.06,par=e); box(0,-.05,1.02,2.9,.03,1.8,N,.03,par=e)
    box(-.72,-.36,1.28,1.15,.07,.90,W,.05,par=e)
    for i,h in enumerate((.22,.38,.30,.52,.44)): box(-1.10+i*.19,-.42,.96+h/2,.125,.09,h,(M,L,M,L,G)[i],.02,par=e)
    box(.72,-.52,1.42,1.05,.07,.62,W,.05,par=e)
    for i in range(3): sph(.34,-.57,1.60-i*.18,.055,(L,Y,C)[i],e); box(.78,-.56,1.60-i*.18,.62-.1*i,.04,.075,M,.02,par=e)
    box(.62,-.24,.62,.82,.07,.62,L,.05,par=e); tor(.62,-.30,.62,.19,.05,W,(R(90),0,0),e); sph(.62,-.30,.62,.07,W,e)
    box(-.78,-.18,.50,1.0,.06,.34,G,.05,par=e); box(-.88,-.23,.55,.62,.04,.06,W,.015,par=e); box(-.98,-.23,.43,.42,.04,.05,M,.015,par=e)
    p=empty(1.92,-.62,.84); p.rotation_euler=(R(-9),0,R(-16)); box(0,0,0,.76,.10,1.46,N,.075,par=p); box(0,-.05,0,.66,.03,1.32,W,.05,par=p); box(0,-.05,.46,.66,.035,.36,G,.04,par=p); box(0,-.26,.18,.86,.07,.34,W,.06,par=p); sph(-.27,-.31,.18,.07,L,p); box(.09,-.305,.23,.42,.04,.06,N,.015,par=p); box(.03,-.305,.12,.30,.04,.05,M,.015,par=p)
    for i in range(2): box(0,-.09,-.17-i*.22,.52,.04,.15,M,.03,par=p)
    cam((-2.5,-8.2,4.3),(.12,-.05,.98),50)
s.render.filepath=f'{n}.png'; bpy.ops.render.render(write_still=True)
