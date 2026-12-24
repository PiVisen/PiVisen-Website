"""look.py : a quick picture of the finished people (still, zero pose). python look.py out.png [names]"""
import sys,numpy as np,bpy,math
Z=np.load('out/people.npz'); names=sys.argv[2:] or sorted({k.split('.')[0] for k in Z.files if '.' in k},key=lambda k:[f.split('.')[0] for f in Z.files].index(k))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
TINT={1:(.80,.78,.72),2:(.70,.70,.68),3:(.10,.30,.30),4:(.13,.11,.10)}; ov={'m_shirt':{1:(.35,.50,.66),2:(.10,.13,.20)},'m_jacket':{1:(.25,.30,.24),2:(.12,.18,.30)},'m_tee':{1:(.55,.16,.12),2:(.14,.22,.36)},'m_work':{1:(.75,.75,.72),2:(.09,.25,.30)},'f_scarf':{1:(.10,.42,.40),2:(.8,.8,.76),3:(.85,.80,.70)},'f_hair':{1:(.55,.16,.25),2:(.75,.7,.66)},'f_abaya':{1:(.035,.04,.055),3:(.05,.055,.075)},'b_school':{1:(.82,.85,.88),2:(.16,.19,.25),3:(.08,.35,.30)},'g_school':{1:(.45,.62,.78),2:(.85,.85,.85),3:(.6,.2,.2)},'m_vest':{1:(.72,.72,.70),2:(.72,.72,.70),3:(.06,.08,.11)}}
im=bpy.data.images.load(bpy.path.abspath('//out/atlas.png') if 0 else __import__('os').path.abspath('out/atlas.png')); mt=bpy.data.materials.new('m'); mt.use_nodes=True; nt=mt.node_tree; b=nt.nodes['Principled BSDF']; tx=nt.nodes.new('ShaderNodeTexImage'); tx.image=im; vc=nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name='c'; mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; nt.links.new(tx.outputs[0],mx.inputs[6]); nt.links.new(vc.outputs[0],mx.inputs[7]); nt.links.new(mx.outputs[2],b.inputs['Base Color']); nt.links.new(tx.outputs[1],b.inputs['Alpha']); b.inputs['Roughness'].default_value=.8
def add(n,x,z,back):
    V=Z[n+'.v']; T=Z[n+'.i']; U=Z[n+'.u']; c=np.ones((len(V),4)); t=dict(TINT); t.update(ov.get(n,{}))
    for k,q in t.items(): c[Z[n+'.t']==k,:3]=q
    c[:,:3]*=(.35+.65*Z[n+'.a'])[:,None]; P=np.stack([V[:,0],-V[:,2],V[:,1]],1)
    if back: P[:,:2]*=-1
    P+=np.array([x,0,z]); me=bpy.data.meshes.new(n); me.from_pydata(P.tolist(),[],T.tolist()); l=me.uv_layers.new(name='u'); q=U[T.ravel()].copy(); q[:,1]=1-q[:,1]; l.data.foreach_set('uv',q.ravel().astype(np.float32)); a=me.color_attributes.new('c','FLOAT_COLOR','POINT'); a.data.foreach_set('color',c.ravel().astype(np.float32)); me.materials.append(mt); me.shade_smooth(); me.normals_split_custom_set_from_vertices((np.stack([Z[n+'.n'][:,0],-Z[n+'.n'][:,2],Z[n+'.n'][:,1]],1)*(np.array([-1,-1,1]) if back else 1)).tolist()); o=bpy.data.objects.new(n,me); bpy.context.collection.objects.link(o)
for i,n in enumerate(names): add(n,i*.42,.95,0); add(n,i*.42,0,1)
sc=bpy.context.scene; cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; w=len(names)*.42; cam.ortho_scale=max(w,1.9); co=bpy.data.objects.new('c',cam); co.location=((len(names)-1)*.21,-6,.92); co.rotation_euler=(math.pi/2,0,0); sc.collection.objects.link(co); sc.camera=co
s=bpy.data.lights.new('s','SUN'); s.energy=3.2; s.angle=.3; so=bpy.data.objects.new('s',s); so.rotation_euler=(.9,-.3,-.5); sc.collection.objects.link(so); wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.75,.8,.85,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.75
sc.render.engine='CYCLES'; sc.cycles.samples=20; sc.cycles.use_denoising=False; px=260; sc.render.resolution_x=int(cam.ortho_scale/.42*px*.62); sc.render.resolution_y=int(1.9/.42*px*.62); 
if w<1.9: sc.render.resolution_x=int(1.9/.42*px*.62)
import os
if os.environ.get('FACE'):
    cam.ortho_scale=w; co.location=((len(names)-1)*.21,-6,.95+.70); co.rotation_euler=(math.pi/2,0,0); sc.render.resolution_x=min(1500,len(names)*330); sc.render.resolution_y=int(sc.render.resolution_x*.36/w)
sc.view_settings.view_transform='Standard'; sc.render.filepath=__import__('os').path.abspath(sys.argv[1]); bpy.ops.render.render(write_still=True)
