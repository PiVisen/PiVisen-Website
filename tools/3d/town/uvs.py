"""Unwrap once and save: UVs + everything the web page needs. Atlas A = ground + road paint, atlas B = buildings."""
import bpy, numpy as np, time, sys, os
import bl
def unwrap(objs,margin,scale=None):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True); 
    bpy.context.view_layer.objects.active=objs[0]
    for o in objs:
        if not o.data.uv_layers: o.data.uv_layers.new(name='uv')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=bl.D(66),island_margin=margin,area_weight=0,correct_aspect=True,scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
if __name__=='__main__':
    s,O=bl.scene(False,64,64,1); out={}
    for grp,mg in((('ground','marks'),.0012),(('townT','roofT'),.0011)):
        t=time.time(); objs=[O[g] for g in grp]; unwrap(objs,mg)
        for o in objs:
            me=o.data; n=len(me.loops); uv=np.empty(n*2,np.float32); me.uv_layers[0].data.foreach_get('uv',uv); out[o.name]=uv.reshape(-1,2)
            # how much of the picture is used
            me.calc_loop_triangles(); T=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('loops',T); q=out[o.name][T.reshape(-1,3)]; d1=q[:,1]-q[:,0]; d2=q[:,2]-q[:,0]; a=abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0]).sum()/2; print(o.name,'loops',n,'tris',len(T)//3,'uv area %.3f'%a,'range',q.min(),q.max())
        print(grp,'%.1fs'%(time.time()-t))
    np.savez('uv.npz',**out)
