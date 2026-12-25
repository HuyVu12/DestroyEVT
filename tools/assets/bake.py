import time, numpy as np
quick='quick' in mode
import bmesh
sc.render.threads_mode='FIXED'; sc.render.threads=5     # leave the computer usable
SH=512 if quick else 1024
S_DIR,S_IND,V_DIR,V_IND=(12,12,24,24) if quick else (8,20,48,72)
sc.cycles.use_denoising=False
objs=[o for o in parts if not o.name.startswith('glass')]
trim=[o for o in shell if o.name.startswith(('room_trim','room_door','room_window','room_sill'))]; flat=[o for o in shell if o not in trim]
print('TRIM',len(trim),'FLAT',[o.name for o in flat],flush=True)
for o in shell+parts:
    o.select_set(False)
    if o.matrix_world!=Matrix.Identity(4): o.data.transform(o.matrix_world); o.matrix_world=Matrix.Identity(4)
    uv=o.data.uv_layers
    while len(uv)>1: uv.remove(uv[1])
    if not len(uv): uv.new(name='UVMap')
    uv[0].name='UVMap'
    if o in flat: uv.new(name='LM')
    elif o in objs or o in trim:                    # light is stored per vertex: no triangle may be longer than a shadow is wide
        bm=bmesh.new(); bm.from_mesh(o.data)
        for _ in range(6):
            long=[e for e in bm.edges if e.calc_length()>.16]
            if not long: break
            bmesh.ops.subdivide_edges(bm,edges=long,cuts=1,use_grid_fill=False); bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
        bm.to_mesh(o.data); bm.free()
print('VERTS',sum(len(o.data.vertices) for o in objs),flush=True)
def unwrap(group,margin):
    bpy.ops.object.select_all(action='DESELECT')
    for o in group: o.select_set(True); o.data.uv_layers.active=o.data.uv_layers['LM']
    bpy.context.view_layer.objects.active=group[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=margin,scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=margin,rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
t0=time.time(); unwrap(flat,.004); print('UNWRAP',round(time.time()-t0),flush=True)
mats={s.material for o in shell+parts for s in o.material_slots if s.material}
saved={}
for m in mats:                         # a mirror-like metal has no diffuse light to store
    if not m.use_nodes: m.use_nodes=True
    b=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
    if not b: continue
    i=b.inputs['Metallic']; saved[m.name]=(i.default_value,i.links[0].from_socket if i.links else None)
    for l in list(i.links): m.node_tree.links.remove(l)
    i.default_value=0
def merged(group,name):               # one mesh = one scene sync per bake
    bm=bmesh.new(); me=bpy.data.meshes.new(name); slots=[]
    for o in group:
        n=len(bm.faces); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); idx=[]
        for sl in o.material_slots:
            if sl.material not in slots: slots.append(sl.material)
            idx.append(slots.index(sl.material))
        for f in bm.faces[n:]: f.material_index=idx[f.material_index] if f.material_index<len(idx) else 0
    bm.to_mesh(me); bm.free()
    for m in slots: me.materials.append(m)
    if 'LM' in me.uv_layers: me.uv_layers.active=me.uv_layers['LM']
    me.uv_layers['UVMap'].active_render=True
    r=bpy.data.objects.new(name,me); sc.collection.objects.link(r)
    for o in group: o.hide_render=True
    return [r]
def bake(group,size,kind,samples):
    im=bpy.data.images.new('bake',size,size,alpha=False,float_buffer=True); im.colorspace_settings.name='Non-Color'
    for m in mats:
        n=m.node_tree.nodes.get('BAKE') or m.node_tree.nodes.new('ShaderNodeTexImage'); n.name='BAKE'; n.image=im
        for k in m.node_tree.nodes: k.select=False
        n.select=True; m.node_tree.nodes.active=n
    bpy.ops.object.select_all(action='DESELECT')
    for o in group: o.select_set(True)
    bpy.context.view_layer.objects.active=group[0]
    sun.hide_render = kind=='DIRECT'
    sc.cycles.samples=samples; t=time.time()
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={kind},margin=6,use_clear=True)
    a=np.array(im.pixels[:],dtype=np.float32).reshape(size,size,4)[...,:3]; bpy.data.images.remove(im); print('BAKE',kind,size,round(time.time()-t),'s mean',a.mean(),flush=True); return a
def denoise(a,name):
    s=a.shape[0]; im=bpy.data.images.new('n',s,s,alpha=False,float_buffer=True); im.colorspace_settings.name='Non-Color'
    im.pixels=np.concatenate([a,np.ones((s,s,1),np.float32)],2).ravel(); im.filepath_raw=f'{out}/{name}_n.exr'; im.file_format='OPEN_EXR'; im.save()
    im=bpy.data.images.load(f'{out}/{name}_n.exr'); im.colorspace_settings.name='Non-Color'
    sc.use_nodes=True; t=sc.node_tree; t.nodes.clear(); i=t.nodes.new('CompositorNodeImage'); i.image=im; d=t.nodes.new('CompositorNodeDenoise'); c=t.nodes.new('CompositorNodeComposite')
    t.links.new(i.outputs[0],d.inputs[0]); t.links.new(d.outputs[0],c.inputs[0])
    r=sc.render; r.resolution_x=r.resolution_y=s; r.resolution_percentage=100; r.image_settings.file_format='OPEN_EXR'; r.image_settings.color_depth='32'; r.filepath=f'{out}/{name}.exr'
    if not sc.camera: co=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(co); sc.camera=co
    bpy.ops.render.render(write_still=True); sc.use_nodes=False
    e=bpy.data.images.load(f'{out}/{name}.exr'); e.colorspace_settings.name='Non-Color'; return np.array(e.pixels[:],dtype=np.float32).reshape(s,s,4)[...,:3]
MAX=4.0
def store(a,name):
    a=np.clip(a/MAX,0,1); a=np.where(a<=.0031308,a*12.92,1.055*np.power(np.maximum(a,1e-8),1/2.4)-.055); s=a.shape[0]
    im=bpy.data.images.new(name,s,s,alpha=False); im.colorspace_settings.name='Non-Color'; im.pixels=np.concatenate([a,np.ones((s,s,1),np.float32)],2).ravel().astype(np.float32); im.filepath_raw=f'{out}/{name}.png'; im.file_format='PNG'; im.save()
def light(group,size,sd,si,name): store(denoise(bake(group,size,'DIRECT',sd)+bake(group,size,'INDIRECT',si),name),name)
m_shell,m_objs=merged(flat,'m_shell'),merged(objs,'m_objs'); m_trim=merged(trim,'m_trim')
light(m_shell,SH,S_DIR,S_IND,'light_room')
def corners(me):
    nl=len(me.loops); vi=np.empty(nl,np.int64); me.loops.foreach_get('vertex_index',vi)
    co=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co)
    no=np.empty(nl*3,np.float32); me.corner_normals.foreach_get('vector',no)
    me.calc_loop_triangles(); l=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('loops',l)
    return co.reshape(-1,3)[vi],no.reshape(-1,3),l.reshape(-1,3)
pos,no,loops=corners(m_objs[0].data); p2,n2,l2=corners(m_trim[0].data)
loops=np.concatenate([loops,l2+len(pos)]); pos=np.concatenate([pos,p2]); no=np.concatenate([no,n2]); nl=len(pos)
# corners within 2.5 cm that face the same way share one light sample
key=np.concatenate([np.round(pos/.025),np.round(no*1.5)],1).astype(np.int64)+400
h=key[:,0]
for k in range(1,6): h=h*1000+key[:,k] if k<3 else h*8+key[:,k]-398
_,inv=np.unique(h,return_inverse=True); n=np.bincount(inv); N=len(n)
mean=lambda a: np.stack([np.bincount(inv,a[:,k])/n for k in range(3)],1)
P=mean(pos); D=mean(no); D/=np.maximum(np.linalg.norm(D,axis=1,keepdims=True),1e-6)
# one millimetre-sized square per sample, one pixel of the image each, invisible to all light paths
side=int(np.ceil(np.sqrt(N))); T=np.cross(D,np.where(np.abs(D[:,:1])<.8,[[1,0,0]],[[0,1,0]])); T/=np.linalg.norm(T,axis=1,keepdims=True); B=np.cross(D,T)
P=P+D*.004; q=.0008; V=np.stack([P-T*q-B*q,P+T*q-B*q,P+T*q+B*q,P-T*q+B*q],1).reshape(-1,3)
pm=bpy.data.meshes.new('points'); pm.from_pydata(V.tolist(),[],np.arange(N*4).reshape(-1,4).tolist()); uvp=pm.uv_layers.new(name='LM')
px=np.stack([np.arange(N)%side,np.arange(N)//side],1)[:,None,:]+np.array([[.05,.05],[.95,.05],[.95,.95],[.05,.95]])[None]
uvp.data.foreach_set('uv',(px/side).astype(np.float32).ravel())
white=bpy.data.materials.new('white'); white.use_nodes=True; mats.add(white); pm.materials.append(white)
po=bpy.data.objects.new('points',pm); sc.collection.objects.link(po)
for a in('visible_diffuse','visible_glossy','visible_transmission','visible_shadow','visible_volume_scatter'): setattr(po,a,False)
print('POINTS',N,'of',nl,flush=True)
got=(bake([po],side,'DIRECT',V_DIR)+bake([po],side,'INDIRECT',V_IND)).reshape(-1,3)[:N]
bpy.data.objects.remove(po); mats.discard(white)
# neighbours along the triangles even out the sampling noise
c=inv[loops]; a,b=np.concatenate([c[:,0],c[:,1],c[:,2]]),np.concatenate([c[:,1],c[:,2],c[:,0]]); keep=(a!=b)&((D[a]*D[b]).sum(1)>.85); a,b=a[keep],b[keep]
for _ in range(4):
    w=np.bincount(a,minlength=N)+np.bincount(b,minlength=N); t=np.stack([np.bincount(a,got[b,k],N)+np.bincount(b,got[a,k],N) for k in range(3)],1); got=np.where(w[:,None]>0,.5*got+.5*t/np.maximum(w,1)[:,None],got)
lit=got[inv]
print('percentiles',np.percentile(lit.mean(1),[5,25,50,75,95,99]))
code=np.sqrt(np.clip(lit/MAX,0,1)); at=0
for p in objs+trim:
    c=p.data.color_attributes.new('light','FLOAT_COLOR','CORNER'); k=len(p.data.loops); c.data.foreach_set('color',np.concatenate([code[at:at+k],np.ones((k,1))],1).astype(np.float32).ravel()); at+=k; p.data.color_attributes.active_color=c
assert at==len(lit)
m_objs[0].hide_render=True
light(m_shell,SH,S_DIR,S_IND,'light_empty')
for o in m_shell+m_objs+m_trim: bpy.data.objects.remove(o)
for o in shell+parts: o.hide_render=False
for m in mats:
    n=m.node_tree.nodes.get('BAKE'); 
    if n: m.node_tree.nodes.remove(n)
    if m.name in saved:
        b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'); v,l=saved[m.name]; b.inputs['Metallic'].default_value=v
        if l: m.node_tree.links.new(l,b.inputs['Metallic'])
for m in M.values():                   # room surfaces get their textures in the game
    for n in list(m.node_tree.nodes):
        if n.type!='BSDF_PRINCIPLED' and n.type!='OUTPUT_MATERIAL': m.node_tree.nodes.remove(n)
# joined and repeated materials: one of each name is enough
for o in shell+parts:
    for sl in o.material_slots:
        base=sl.material.name.rsplit('.',1)
        if len(base)==2 and base[1].isdigit() and base[0] in bpy.data.materials: sl.material=bpy.data.materials[base[0]]
bpy.ops.object.select_all(action='DESELECT')
for o in shell+parts: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=f'{out}/room.glb',export_format='GLB',use_selection=True,export_image_format='NONE',export_apply=False,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_animations=False,export_yup=True,export_tangents=False)
print('SUNDIR three',(sd.x,sd.z,-sd.y),'HDRI turn',phi-SUN_AZ,'DONE',flush=True)
