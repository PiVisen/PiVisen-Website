"""The site's line icons as small 3D objects. Every row of the big picture is one icon, every column one turn of it.
   Run: <blender python> icons.py  ->  out/<name>.webp (13 turns side by side, 144 px each)"""
import bpy, addon_utils, math, os, re, sys
from mathutils import Vector
HERE=os.path.dirname(os.path.abspath(__file__)); REPO='/home/claude/pivisen-website'
NAMES='eye chip moon cloud brain code layers shield lock store pharmacy office home target zap clock server database rocket compass camera mail pin linkedin instagram facebook check'.split()
if len(sys.argv)>1: NAMES=sys.argv[1].split(',')
N=11; PX=int(os.environ.get('PX','128')); SPP=int(os.environ.get('SPP','56')); TURN=36; CELL=2.62
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable('io_curve_svg')
s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=SPP; s.cycles.use_denoising=True; s.cycles.denoiser='OPENIMAGEDENOISE'; s.cycles.max_bounces=4; s.render.film_transparent=True
s.render.resolution_x=N*PX; s.render.resolution_y=len(NAMES)*PX; s.view_settings.view_transform='Standard'; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
s.render.threads_mode='FIXED'; s.render.threads=int(os.environ.get('TH','4'))
def lin(h): return tuple((lambda x:x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4)(int(h[i:i+2],16)/255) for i in(0,2,4))
def mat(n,c,r,coat=0,metal=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=metal
    b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.12; return m
PLATE=mat('plate',lin('F1F7F6'),.42,.25); RIM=mat('rim',lin('BFE3DA'),.4,.2); INK=mat('ink',lin('12806D'),.28,.8)
w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; bg=w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value=(.86,.95,1,1); bg.inputs[1].default_value=.62
o=w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(bg.outputs[0],o.inputs[0])
def sun(v,p,a,c=(1,1,1)):
    l=bpy.data.lights.new('s','SUN'); l.energy=p; l.angle=math.radians(a); l.color=c; o=bpy.data.objects.new('s',l); bpy.context.collection.objects.link(o); o.rotation_euler=Vector(v).to_track_quat('Z','Y').to_euler()
sun((-.55,-1,.95),2.5,16,(1,.97,.93)); sun((1,-.35,.2),.5,40,(.8,.95,1))
# plate: a rounded square with soft edges, once
bpy.ops.mesh.primitive_cube_add(size=1); p=bpy.context.object; p.scale=(2.0,.34,2.0); bpy.ops.object.transform_apply(scale=True)
def edges(o,w,seg,sel):
    b=o.modifiers.new('b','BEVEL'); b.width=w; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=math.radians(50)
import bmesh
bm=bmesh.new(); bm.from_mesh(p.data); long=[e for e in bm.edges if abs((e.verts[0].co-e.verts[1].co).y)>.1]; bmesh.ops.bevel(bm,geom=long,offset=.56,segments=14,affect='EDGES',profile=.5); bm.to_mesh(p.data); bm.free(); edges(p,.085,5,None)
for q in p.data.polygons: q.use_smooth=True
wn=p.modifiers.new('n','WEIGHTED_NORMAL'); wn.keep_sharp=False
p.data.materials.append(PLATE); plate=p; dg=bpy.context.evaluated_depsgraph_get(); pm=bpy.data.meshes.new_from_object(plate.evaluated_get(dg)); bpy.data.objects.remove(plate)
sprite=open(REPO+'/assets/images/icons.svg').read(); os.makedirs(HERE+'/tmp',exist_ok=True); K=1.5/24
def icon_mesh(name):
    a,body=re.search(r'<symbol id="%s"([^>]*)>(.*?)</symbol>'%name,sprite,re.S).groups(); body=re.sub(r'\sopacity="[^"]*"','',body)
    f=f'{HERE}/tmp/{name}.svg'; open(f,'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">{body}</svg>'); solid='fill="currentColor"' in a
    before=set(bpy.data.objects); bpy.ops.import_curve.svg(filepath=f); new=[o for o in bpy.data.objects if o not in before]; allv=[]; M=[]
    size=None
    for o in new:
        c=o.data; c.dimensions='3D' if not solid else '2D'; c.resolution_u=14
        if not solid: c.fill_mode='FULL'; c.bevel_depth=1; c.bevel_resolution=5; c.use_fill_caps=True
    # the importer's unit: 1 svg px = 0.0254/96*... : measure it on a known point set instead
    bpy.context.view_layer.update(); return new,solid
ROOT=[]
def unit():
    f=HERE+'/tmp/unit.svg'; open(f,'w').write('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M0 0L24 24"/></svg>'); b=set(bpy.data.objects); bpy.ops.import_curve.svg(filepath=f); o=[x for x in bpy.data.objects if x not in b][0]
    pts=[o.matrix_world@q.co for sp in o.data.splines for q in sp.bezier_points]; bpy.data.objects.remove(o); return pts[0],pts[-1]
A,B=unit(); ux=(B.x-A.x)/24; uy=(B.y-A.y)/24; print('unit',A,B)
for r,name in enumerate(NAMES):
    new,solid=icon_mesh(name); meshes=[]
    for o in new:
        c=o.data; mw=o.matrix_world.copy()
        for sp in c.splines:
            old=[[(mw@getattr(q,h)).copy() for h in('co','handle_left','handle_right')] for q in sp.bezier_points]
            for q in sp.bezier_points: q.handle_left_type=q.handle_right_type='FREE'
            for q,v in zip(sp.bezier_points,old):
                for h,p in zip(('co','handle_left','handle_right'),v): setattr(q,h,(((p.x-A.x)/ux-12)*K,-((p.y-A.y)/uy-12)*K,0))
        for sp in c.splines:
            q=sp.bezier_points; n=len(q)
            for i in range(n):          # straight lines: give the handles a length, or the tube ends turn black
                for h,j in(('handle_right',i+1),('handle_left',i-1)):
                    if not sp.use_cyclic_u and not 0<=j<n: j=2*i-j if 0<=2*i-j<n else i; sgn=-1
                    else: sgn=1
                    j%=n; d=getattr(q[i],h)-q[i].co
                    if d.length<1e-5 and j!=i: setattr(q[i],h,q[i].co+(q[j].co-q[i].co)*sgn/3)
        o.matrix_world.identity(); dot=sum(1 for sp in c.splines for _ in sp.bezier_points)<=2
        if solid: c.extrude=.085; c.bevel_depth=.022; c.bevel_resolution=3; c.fill_mode='BOTH'
        else: c.bevel_depth=.062
        c.materials.clear(); c.materials.append(INK)
    bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get()
    for o in new:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); meshes.append(me)
        for q in me.polygons: q.use_smooth=not solid
    for o in new: bpy.data.objects.remove(o)
    for k in range(N):
        e=bpy.data.objects.new('e',None); bpy.context.collection.objects.link(e); e.location=((k-(N-1)/2)*CELL,0,((len(NAMES)-1)/2-r)*CELL); e.rotation_euler=(math.radians(13),0,math.radians(-TURN+2*TURN*k/(N-1)))
        q=bpy.data.objects.new('p',pm); bpy.context.collection.objects.link(q); q.parent=e
        for me in meshes:
            q=bpy.data.objects.new('i',me); bpy.context.collection.objects.link(q); q.parent=e; q.location=(0,-.17-(.13 if solid else .125),0); q.rotation_euler=(math.pi/2,0,0)
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.sensor_fit='HORIZONTAL' if N>=len(NAMES) else 'VERTICAL'; cam.ortho_scale=max(N,len(NAMES))*CELL; c=bpy.data.objects.new('c',cam); bpy.context.collection.objects.link(c); c.location=(0,-40,0); c.rotation_euler=(math.pi/2,0,0); cam.clip_end=200; s.camera=c
s.render.filepath=HERE+'/sheet.png'; bpy.ops.render.render(write_still=True)
from PIL import Image
im=Image.open(HERE+'/sheet.png'); os.makedirs(HERE+'/out',exist_ok=True)
for r,name in enumerate(NAMES):
    q=im.crop((0,r*PX,N*PX,(r+1)*PX)); q.save(f'{HERE}/out/{name}.webp',quality=74,method=6,alpha_quality=70); print(name,os.path.getsize(f'{HERE}/out/{name}.webp'),end=' ')
