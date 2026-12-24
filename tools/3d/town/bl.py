"""Blender side: turn the builder meshes into objects, light them, render previews."""
import bpy, math, os, sys, json
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
from mathutils import Vector, Matrix
import town_build as T
from meshlib import Mesh
D=math.radians
def lin(h):
    c=[int(h[i:i+2],16)/255 for i in(0,2,4)]; return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)
def reset(w=960,h=600,spp=32):
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=spp; s.cycles.use_denoising=True; s.cycles.denoiser='OPENIMAGEDENOISE'
    s.cycles.max_bounces=5; s.cycles.diffuse_bounces=4; s.cycles.glossy_bounces=2; s.cycles.use_adaptive_sampling=True; s.cycles.adaptive_threshold=.03; s.cycles.sample_clamp_indirect=4; s.cycles.use_light_tree=True
    s.render.resolution_x=w; s.render.resolution_y=h; s.view_settings.view_transform='Standard'; s.render.threads_mode='FIXED'; s.render.threads=int(os.environ.get('TH','4')); s.render.image_settings.file_format='PNG'; s.render.use_persistent_data=True
    return s
# night strength of each glowing colour: (r,g,b,strength)
EMN={'winL':(1,.66,.32,5.0),'winC':(.82,.9,1,3.2),'lampH':(1,.76,.45,22),'ceil':(1,.86,.66,11),'sign':(.10,.62,.46,1.6),'signT':(1,1,.96,3.2),'scr':(.22,.9,.74,3.0),'strip':(.13,.85,.62,2.4),'fridge':(.8,.95,1,4.0)}
EMD={'ceil':(1,.93,.82,3.0),'scr':(.22,.9,.74,.9),'fridge':(.85,.95,1,1.2)}
def mats(night):
    M={}
    for k,h in T.PAL.items():
        m=bpy.data.materials.new(k); m.use_nodes=True; b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value=(*lin(h),1); b.inputs['Roughness'].default_value=.62; b.inputs['Specular IOR Level'].default_value=.25
        e=(EMN if night else EMD).get(k)
        if e: b.inputs['Emission Color'].default_value=(*e[:3],1); b.inputs['Emission Strength'].default_value=e[3]
        M[k]=m
    return M
_txt={}
def text_poly(s,size):
    k=s
    if k not in _txt:
        c=bpy.data.curves.new('t','FONT'); c.body=s; c.font=bpy.data.fonts.load(os.path.join(HERE,'fira700.ttf'),check_existing=True); c.align_x='CENTER'; c.resolution_u=2; o=bpy.data.objects.new('t',c); bpy.context.collection.objects.link(o)
        me=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); V=np.array([v.co[:] for v in me.vertices]); F=[list(p.vertices) for p in me.polygons]; up=sum(p.normal.z*p.area for p in me.polygons); 
        if up<0: F=[f[::-1] for f in F]
        _txt[k]=(V,F); bpy.data.objects.remove(o)
    V,F=_txt[k]; return V*size,F
def add_texts():
    for m,X,s,x,y,z,size,mat,glow in T.TEXTS:
        V,F=text_poly(s,size); m.st.append(X); m.add([[x+v[0],y,z+v[1]] for v in V],[[0,-1,0]]*len(V),F,mat,glow); m.st.pop()
    T.TEXTS.clear()
def obj(m,M):
    V=np.concatenate(m.V); N=np.concatenate(m.N); me=bpy.data.meshes.new(m.name); me.from_pydata(V.tolist(),[],m.F); names=sorted(set(m.M)); ix={n:i for i,n in enumerate(names)}
    for n in names: me.materials.append(M[n])
    me.polygons.foreach_set('material_index',[ix[x] for x in m.M]); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); me.update()
    assert len(me.polygons)==len(m.F),(m.name,len(me.polygons),len(m.F))
    me.normals_split_custom_set_from_vertices(N.tolist())
    a=me.attributes.new('glow','INT','FACE'); a.data.foreach_set('value',m.G)
    o=bpy.data.objects.new(m.name,me); bpy.context.collection.objects.link(o); return o
def world(c,v):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; n=w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); n.inputs[0].default_value=(*c,1); n.inputs[1].default_value=v
    o=w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(n.outputs[0],o.inputs[0])
def sun(az,el,power,c,angle):
    l=bpy.data.lights.new('sun','SUN'); l.energy=power; l.color=c; l.angle=D(angle); o=bpy.data.objects.new('sun',l); bpy.context.collection.objects.link(o)
    v=Vector((math.cos(D(el))*math.sin(D(az)),math.cos(D(el))*math.cos(D(az)),math.sin(D(el)))); o.rotation_euler=v.to_track_quat('Z','Y').to_euler(); return o   # az: compass direction the light comes from
def light(night):
    if night:
        world((.10,.22,.42),.13); sun(-38,42,.30,(.45,.66,1),5)
        for x,y,z in T.LAMPS:
            l=bpy.data.lights.new('l','SPOT'); l.energy=95; l.color=(1,.70,.40); l.spot_size=D(150); l.spot_blend=.9; l.shadow_soft_size=.12; o=bpy.data.objects.new('l',l); bpy.context.collection.objects.link(o); o.location=(x,y,z-.06)
        for x,y,z,e,c in((2.8,7.9,.35,55,(1,.62,.3)),(.45,7.8,.4,26,(1,.62,.3)),(5.15,7.8,.4,26,(1,.62,.3)),(-1.6,3.2,1.75,30,(1,.86,.66)),(-5.1,1.7,1.7,22,(.9,.97,1)),(7.0,-7.6,1.85,42,(1,.88,.7)),(-11.3,5.7,1.45,26,(1,.72,.42)),(-2.4,-7.1,.9,16,(.4,1,.85)),(11.3,2.0,1.75,26,(1,.8,.55)),(-13.5,-9.55,1.2,10,(1,.75,.45)),(-7.2,-9.55,1.1,10,(1,.75,.45))):
            l=bpy.data.lights.new('p','POINT'); l.energy=e; l.color=c; l.shadow_soft_size=.18; o=bpy.data.objects.new('p',l); bpy.context.collection.objects.link(o); o.location=(x,y,z)
    else:
        world((.74,.86,1),.62); sun(-138,44,3.3,(1,.93,.82),7)
def cam(pos,tgt,fov):
    c=bpy.data.cameras.new('c'); c.sensor_fit='VERTICAL'; c.angle=D(fov); c.clip_end=500; o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o); o.location=pos; o.rotation_euler=(Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.camera=o; return o
def orbit(tgt,az,el,dist): # az: compass bearing of the viewer seen from the target
    return (tgt[0]+dist*math.cos(D(el))*math.sin(D(az)),tgt[1]+dist*math.cos(D(el))*math.cos(D(az)),tgt[2]+dist*math.sin(D(el)))
def scene(night,w,h,spp,roof=True):
    s=reset(w,h,spp); parts=T.build(); add_texts(); M=mats(night); O={}; global PARTS; PARTS={}
    for k,m in parts.items():
        if k in('ground','marks'): PARTS[k]=m
        else:
            for f in 'TV': PARTS[k+f]=m.part(f,k+f)
    if os.environ.get('CULL')and os.path.exists(HERE+'/cull.npz'):
        z=np.load(HERE+'/cull.npz')
        for k in z:
            if len(z[k])==len(PARTS[k].F): PARTS[k]=T.keep(PARTS[k],z[k])
            else: print('CULL SIZE DIFFERS',k,len(z[k]),len(PARTS[k].F))
    for k,m in PARTS.items(): O[k]=obj(m,M)
    light(night)
    return s,O
VIEWS={'all':((0,.2,.6),-158,31,58,27),'all2':((0,.2,.6),158,31,58,27),'store':((-1.2,2.0,1.0),162,30,14,27),'shop_top':((-1.3,2.6,.6),166,50,11,27),'school':((-11.2,3.6,1.2),170,24,16,27),'studio':((7.2,-8.6,1),195,20,12,27),'gate':((2.8,7,1.6),182,14,17,27),'factory':((12,3,1.2),200,26,17,27),'home':((-10.3,-8.4,1.0),172,26,14,27),'park':((-2.2,-6.6,.8),190,26,14,27),'street':((1,0,1.1),205,16,20,30)}
VIEWS['actors']=((0,-20,.35),200,24,7.5,24)
def show_actors(M):
    m=Mesh('act'); x=-2.2
    from actors import car,rickshaw,pickup,bike,truck,camhead,pilens,person_parts,cat
    for f,a,dx in((car,('white',),0),(rickshaw,(),1.0),(pickup,(),1.0),(bike,(),.75)):
        x+=dx
        with m.at(x,-20,0,rz=D(-25)): f(m,*a)
    with m.at(2.2,-19.4,0,rz=D(-30)): truck(m)
    with m.at(-1.9,-21.4,0,rz=D(10),sc=1.6): pilens(m)
    with m.at(-1.0,-21.3,.3,rz=D(-30),sc=2.2): camhead(m)
    P=person_parts()
    def put(names,x,y,rz,sw):
        for n,c,(px,py,pz),rx in names:
            q=P[n]; V=np.concatenate(q.V); N=np.concatenate(q.N); mt=[c if u=='white' else u for u in q.M]
            with m.at(x,y,0,rz=rz):
                with m.at(px,py,pz,rx=rx): m.add(V,N,q.F,mt,0,'V')
    H=.335; sh=H+.25
    for i,(bd,top,bot,hd) in enumerate((('kurta','cream','cool',[('hair','hair')]),('body','blue','navy',[('cap','yellow')]),('kurta','clay','cream',[('scarf','mint')]),('body','green2','navy',[('hair','hair'),('bag','yellow')]))):
        L=[(bd,top,(0,0,H),0),('head','skin',(0,0,H+.33),0)]+[(n,c,(0,0,H if n=='bag' else H+.33),0) for n,c in hd]
        for s_ in(-1,1): L+=[('arm',top,(s_*.098,0,sh),D(22*s_)),('leg',bot,(s_*.040,0,H),D(-24*s_))]
        put(L,.1+i*.42,-21.3,D(-15),0)
    with m.at(1.9,-21.6,0,rz=D(-60)): cat(m)
    return obj(m,M)
if __name__=='__main__':
    a=sys.argv[1:]; night=a[0]=='n'; w,h,spp=int(a[1]),int(a[2]),int(a[3]); s,O=scene(night,w,h,spp)
    os.makedirs(HERE+'/o',exist_ok=True)
    if 'actors' in a: show_actors({m.name:m for m in bpy.data.materials})
    for v in a[4:]:
        nm=v; t,az,el,d,f=VIEWS[nm]; O['roofT'].hide_render=O['roofV'].hide_render=(nm=='shop_top'); cam(orbit(t,az,el,d),t,f); s.render.filepath=f'{HERE}/o/{a[0]}_{nm}.png'; bpy.ops.render.render(write_still=True); print('done',nm)
