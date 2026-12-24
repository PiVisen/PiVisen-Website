"""dn.py name ... : clean the speckles of bk/<name>_raw.npy -> bk/<name>.npy (the picture is shown on a flat glowing card and rendered once, so Cycles' own denoiser does the work)"""
import bpy, numpy as np, sys, os, time
def denoise(a,tag):
    h,w,_=a.shape; bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; f=os.path.abspath(f'bk/_{tag}_out')
    im=bpy.data.images.new('raw',w,h,alpha=False,float_buffer=True); im.colorspace_settings.name='Non-Color'; q=np.ones((h,w,4),np.float32); q[...,:3]=a; im.pixels.foreach_set(q.ravel()); im.update()
    r=sc.render; r.engine='CYCLES'; r.resolution_x=w; r.resolution_y=h; r.resolution_percentage=100; r.image_settings.file_format='OPEN_EXR'; r.image_settings.color_depth='32'; r.image_settings.color_mode='RGB'; r.threads_mode='FIXED'; r.threads=int(os.environ.get('TH','4'))
    sc.view_settings.view_transform='Raw'; c=sc.cycles; c.samples=1; c.use_adaptive_sampling=False; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_input_passes='RGB'; c.denoising_prefilter='NONE'; c.pixel_filter_type='BOX'; c.filter_width=.01; c.max_bounces=0
    bpy.ops.mesh.primitive_plane_add(size=1); o=bpy.context.object; o.scale=(w/h,1,1); m=bpy.data.materials.new('m'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); t=nt.nodes.new('ShaderNodeTexImage'); t.image=im; t.interpolation='Closest'; e=nt.nodes.new('ShaderNodeEmission'); u=nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(t.outputs[0],e.inputs[0]); nt.links.new(e.outputs[0],u.inputs[0]); o.data.materials.append(m)
    k=bpy.data.cameras.new('c'); k.type='ORTHO'; k.sensor_fit='VERTICAL'; k.ortho_scale=1; co=bpy.data.objects.new('c',k); sc.collection.objects.link(co); co.location=(0,0,1); sc.camera=co; r.filepath=f
    bpy.ops.render.render(write_still=True); g=bpy.data.images.load(f+'.exr'); g.colorspace_settings.name='Non-Color'; q=np.empty(h*w*g.channels,np.float32); g.pixels.foreach_get(q); os.remove(f+'.exr'); return q.reshape(h,w,-1)[...,:3]
if __name__=='__main__':
    for n in sys.argv[1:]:
        t=time.time(); a=np.load(f'bk/{n}_raw.npy'); d=denoise(a,n); np.save(f'bk/{n}.npy',d); print(n,a.shape,'mean %.4f %.4f max %.2f %.2f'%(a.mean(),d.mean(),a.max(),d.max()),'%.1fs'%(time.time()-t))
