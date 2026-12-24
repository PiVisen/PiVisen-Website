import bpy, math, sys, os
from mathutils import Vector
def reset(w=1280,h=720,samples=24,transparent=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=samples; s.cycles.use_denoising=True
    try: s.cycles.denoiser='OPENIMAGEDENOISE'
    except Exception as e: print(e)
    s.cycles.max_bounces=4; s.cycles.diffuse_bounces=3; s.render.resolution_x=w; s.render.resolution_y=h; s.render.film_transparent=transparent
    s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA' if transparent else 'RGB'
    s.view_settings.view_transform='Standard'; s.view_settings.look='None'; s.render.threads_mode='FIXED'; s.render.threads=int(os.environ.get('TH','4')); s.render.use_persistent_data=True
    return s
def world(v=.55,c=(1,1,1)):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; n=w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); n.inputs[0].default_value=(*c,1); n.inputs[1].default_value=v
    o=w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(n.outputs[0],o.inputs[0])
_m={}
def mat(name,c,rough=.55,metal=0,emit=0,spec=.4,alpha=1):
    k=name
    if k in bpy.data.materials: return bpy.data.materials[k]
    m=bpy.data.materials.new(name); m.use_nodes=True; b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if 'Specular IOR Level' in b.inputs: b.inputs['Specular IOR Level'].default_value=spec
    if emit: b.inputs['Emission Color'].default_value=(*c,1); b.inputs['Emission Strength'].default_value=emit
    return m
CL=lambda:mat('clay',(.33,.34,.36)); LT=lambda:mat('light',(.62,.63,.65)); DK=lambda:mat('dark',(.06,.065,.075),.35); MD=lambda:mat('mid',(.27,.28,.3)); GR=lambda:mat('green',(.012,.32,.22),.4); GL=lambda:mat('glow',(.05,.9,.62),.4,emit=3.2); RD=lambda:mat('red',(.75,.05,.035),.45); GLS=lambda:mat('glass',(.012,.014,.02),.06,spec=.9)
def fin(o,m,bev=0,smooth=True,seg=4):
    o.data.materials.clear(); o.data.materials.append(m)
    if bev:
        b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=math.radians(40)
    if smooth:
        for p in o.data.polygons: p.use_smooth=True
        if bev or True:
            w=o.modifiers.new('wn','WEIGHTED_NORMAL'); w.keep_sharp=True
    return o
def box(x,y,z,sx,sy,sz,m,bev=.02,rot=(0,0,0),par=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z),rotation=rot); o=bpy.context.object; o.scale=(sx,sy,sz); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); fin(o,m,bev)
    if par: o.parent=par
    return o
def cyl(x,y,z,r,d,m,rot=(0,0,0),bev=.01,v=64,par=None,r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=v,radius=r,depth=d,location=(x,y,z),rotation=rot)
    else: bpy.ops.mesh.primitive_cone_add(vertices=v,radius1=r,radius2=r2,depth=d,location=(x,y,z),rotation=rot)
    o=bpy.context.object; fin(o,m,bev)
    if par: o.parent=par
    return o
def sph(x,y,z,r,m,par=None,s=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=r,location=(x,y,z)); o=bpy.context.object; o.scale=s; fin(o,m)
    if par: o.parent=par
    return o
def tor(x,y,z,R,r,m,rot=(0,0,0),par=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=72,minor_segments=16,location=(x,y,z),rotation=rot); o=bpy.context.object; fin(o,m)
    if par: o.parent=par
    return o
def empty(x=0,y=0,z=0):
    o=bpy.data.objects.new('e',None); bpy.context.collection.objects.link(o); o.location=(x,y,z); return o
def ground(z=0,size=60):
    bpy.ops.mesh.primitive_plane_add(size=size,location=(0,0,z)); o=bpy.context.object; o.is_shadow_catcher=True; return o
def area(x,y,z,size,power,target=(0,0,0),c=(1,1,1)):
    l=bpy.data.lights.new('a','AREA'); l.size=size; l.energy=power; l.color=c; o=bpy.data.objects.new('a',l); bpy.context.collection.objects.link(o); o.location=(x,y,z); o.rotation_euler=(Vector(target)-Vector((x,y,z))).to_track_quat('-Z','Y').to_euler(); return o
def cam(pos,tgt,lens=50):
    c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o); o.location=pos; o.rotation_euler=(Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.camera=o; return o
def look(o,pos,tgt):
    o.location=pos; o.rotation_euler=(Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
def studio(k=1):
    world(.36); area(-5,-3.2,6,3.2,560*k,(0,0,.6)); area(6,-4,3,4,50*k,(0,0,.6)); area(2,6,5,3,380*k,(0,0,.8))
def bullet(x=0,y=0,z=0,sc=1,wall=True,glow=True):
    """bullet CCTV: looks toward -Y; returns head empty"""
    h=empty(x,y,z); h.scale=(sc,)*3
    R=(math.pi/2,0,0)
    cyl(0,0,0,.42,1.7,LT(),R,.05,par=h); cyl(0,-.88,0,.44,.16,MD(),R,.03,par=h); cyl(0,-.965,0,.36,.03,GLS(),R,.008,par=h)
    cyl(0,-.985,0,.19,.03,DK(),R,.006,par=h); sph(0,-.97,0,.135,GLS(),h,(1,.5,1)); tor(0,-1.0,0,.215,.014,GL() if glow else MD(),R,h)
    for i in range(10):
        a=i/10*2*math.pi; cyl(.292*math.cos(a),-.983,.292*math.sin(a),.026,.02,MD(),R,.004,v=20,par=h)
    box(0,-.12,.45,.98,1.98,.05,LT(),.025,par=h)
    for sx in(-1,1): box(sx*.47,-.12,.36,.05,1.98,.2,LT(),.02,par=h)
    return h
def mannequin(x=0,y=0,rot=0,pose='stand',ph=0,m=None,sc=1,arms=None,hair=None):
    """smooth clay figure ~1.75 high built from capsules, voxel remeshed"""
    m=m or CL(); a=.42*math.sin(ph) if pose=='walk' else 0; b=-a
    H=.93; J=[]
    def cap(p,q,r1,r2):
        n=16
        for i in range(n+1):
            t=i/n; c=[p[k]+(q[k]-p[k])*t for k in range(3)]; J.append((c,r1+(r2-r1)*t))
    def leg(s,an):
        hip=(s*.09,0,H); kn=.16+.35*max(0,-math.sin(ph+(0 if s>0 else math.pi)+.6)) if pose=='walk' else .02
        k=(s*.095,-math.sin(an)*.44,H-math.cos(an)*.44); an2=an-kn; f=(s*.1,k[1]-math.sin(an2)*.42,k[2]-math.cos(an2)*.42)
        cap(hip,k,.098,.076); cap(k,f,.076,.062); cap((f[0],f[1]+.03,f[2]-.03),(f[0],f[1]-.15,f[2]-.045),.058,.048)
    leg(1,a); leg(-1,b)
    for k in range(20):
        t=k/19; z=.93+t*.47; w=.075+.045*t+(.02 if .55<t<.95 else 0); rr=.118-.012*t
        for q in(-1,-.75,-.5,-.25,0,.25,.5,.75,1): J.append(((q*w,0.0,z),rr))
    cap((-.17,0,1.395),(.17,0,1.395),.072,.072); cap((0,0,1.42),(0,-.012,1.54),.062,.058)
    def arm(s,an):
        sh=(s*.225,0,1.375); el=(s*.265,-math.sin(an)*.29,1.38-math.cos(an)*.29); an2=an+.28; ha=(s*.272,el[1]-math.sin(an2)*.27,el[2]-math.cos(an2)*.27)
        cap(sh,el,.07,.058); cap(el,ha,.058,.044); cap(ha,(ha[0],ha[1]-.01,ha[2]-.07),.046,.036)
    if arms=='front':
        for s in(-1,1): cap((s*.225,0,1.375),(s*.285,-.06,1.12),.07,.056); cap((s*.285,-.06,1.12),(s*.04,-.2,1.14),.054,.042)
    elif arms=='punch':
        cap((.225,0,1.375),(.24,-.3,1.42),.07,.056); cap((.24,-.3,1.42),(.12,-.62,1.5),.056,.05); J.append(((.12,-.66,1.5),.062)); cap((-.225,0,1.375),(-.3,-.12,1.12),.07,.056); cap((-.3,-.12,1.12),(-.16,-.32,1.3),.054,.046)
    elif arms=='guard':
        for s in(-1,1): cap((s*.225,0,1.375),(s*.34,-.2,1.3),.07,.056); cap((s*.34,-.2,1.3),(s*.16,-.36,1.62),.054,.046); J.append(((s*.16,-.37,1.64),.055))
    else: arm(1,b*.8 if pose=='walk' else .02); arm(-1,a*.8 if pose=='walk' else .02)
    J.append(((0,-.005,1.68),.115)); J.append(((0,-.03,1.66),.108)); J.append(((0,-.035,1.6),.088))
    me=bpy.data.metaballs.new('mb'); me.resolution=.035; me.render_resolution=.035; me.threshold=.05
    import bmesh
    bm=bmesh.new()
    from mathutils import Matrix
    for c,r in J: bmesh.ops.create_icosphere(bm,subdivisions=2,radius=r,matrix=Matrix.Translation(c))
    mesh=bpy.data.meshes.new('man'); bm.to_mesh(mesh); bm.free(); o=bpy.data.objects.new('man',mesh); bpy.context.collection.objects.link(o)
    r=o.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=.014; r.use_smooth_shade=True
    s=o.modifiers.new('s','SMOOTH'); s.factor=.5; s.iterations=5
    o.data.materials.append(m); o.location=(x,y,0); o.rotation_euler=(0,0,rot); o.scale=(sc,)*3
    lo=min(c[2]-r_ for c,r_ in J); o.location.z=-lo*sc
    h=sph(0,.018,1.7,.122,hair or MD()); h.scale=(1,1.02,1); h.parent=o
    import bmesh as B
    bb=B.new(); bb.from_mesh(h.data); B.ops.delete(bb,geom=[v for v in bb.verts if v.co.z<.012-(.09 if v.co.y>.02 else 0)-.0*v.co.x],context='VERTS'); bb.to_mesh(h.data); bb.free()
    return o
def render(path):
    bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
