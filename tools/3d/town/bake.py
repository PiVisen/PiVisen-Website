"""bake.py d|n A|B|P|V size samples  ->  light only (no colour), saved as numpy arrays in bk/"""
import bpy, numpy as np, sys, time, os
import bl
from bl import T
t0=time.time(); mode,what,size,spp=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]); night=mode=='n'
s,O=bl.scene(night,64,64,spp); s.cycles.use_adaptive_sampling=False; s.cycles.max_bounces=6; s.cycles.diffuse_bounces=5; s.cycles.sample_clamp_indirect=6
os.makedirs('bk',exist_ok=True); uv=np.load('uv.npz'); b=s.render.bake; b.use_pass_color=False; b.use_pass_direct=True; b.use_pass_indirect=True
def sel(o):
    for q in bpy.context.selected_objects: q.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active=o
O['marks'].visible_shadow=False; O['marks'].visible_diffuse=False
if what in 'AB':
    objs=['ground','marks'] if what=='A' else ['townT','roofT']; im=bpy.data.images.new('bk',size,size,alpha=False,float_buffer=True); im.colorspace_settings.name='Non-Color'
    for i,k in enumerate(objs):
        o=O[k]; me=o.data; me.uv_layers.new(name='uv'); me.uv_layers[0].data.foreach_set('uv',uv[k].ravel())
        for m in me.materials:
            nt=m.node_tree; n=nt.nodes.get('bk') or nt.nodes.new('ShaderNodeTexImage'); n.name='bk'; n.image=im; nt.nodes.active=n
        sel(o); b.margin=max(2,size//256); b.margin_type='EXTEND'; bpy.ops.object.bake(type='DIFFUSE',use_clear=(i==0)); print(k,'baked %.1fs'%(time.time()-t0),flush=True)
    a=np.empty(size*size*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(size,size,4)[...,:3]; np.save(f'bk/{mode}{what}_raw.npy',a); print('mean',a.mean(),'max',a.max())
elif what=='P':
    w,h=size,round(size*22/30); bpy.ops.mesh.primitive_plane_add(size=1,location=(0,0,.5)); o=bpy.context.object; o.scale=(30,22,1); m=bpy.data.materials.new('p'); m.use_nodes=True; o.data.materials.append(m)
    for k in('visible_shadow','visible_diffuse','visible_glossy','visible_transmission'): setattr(o,k,False)
    im=bpy.data.images.new('bk',w,h,alpha=False,float_buffer=True); im.colorspace_settings.name='Non-Color'; n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=im; m.node_tree.nodes.active=n; sel(o); bpy.ops.object.bake(type='DIFFUSE'); a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(h,w,4)[...,:3]; np.save(f'bk/{mode}P.npy',a); print('probe',a.shape,a.mean(),a.max())
else:
    b.target='VERTEX_COLORS'
    for k in('townV','roofV'):
        o=O[k]; me=o.data; at=me.color_attributes.new('Lc','FLOAT_COLOR','POINT'); me.color_attributes.active_color=at; sel(o); bpy.ops.object.bake(type='DIFFUSE'); a=np.empty(len(me.vertices)*4,np.float32); me.color_attributes['Lc'].data.foreach_get('color',a); a=a.reshape(-1,4)[:,:3]; np.save(f'bk/{mode}V_{k}.npy',a); print(k,a.shape,a.mean(),a.max(),'%.1fs'%(time.time()-t0),flush=True)
print('total %.1fs'%(time.time()-t0))
