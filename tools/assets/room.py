# blender --background --python room.py -- <src> <out> <mode: preview|bake>
import bpy, sys, math, os, random
from mathutils import Matrix, Vector
src, out, mode = sys.argv[sys.argv.index('--')+1:][:3]
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
V = lambda x,y,z: Vector((x,-z,y))          # layout is written in three.js axes (y up)
X0,X1,Z0,Z1,H = -3.4,3.4,-2.6,2.8,2.7
WINDOWS = [(-1.75,-0.35),(0.45,1.85)]; SILL,TOP,DEPTH = 0.9,2.35,0.24

# ---------- materials ----------
def pbr(name, tex=None, color=(1,1,1), rough=.5, metal=0., alpha=1., gain=1., sat=1.):
    m = bpy.data.materials.new(name); m.use_nodes=True
    b = m.node_tree.nodes['Principled BSDF']; nt=m.node_tree
    b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    b.inputs['Base Color'].default_value=(*color,1)
    if tex:
        def img(k,cs):
            n=nt.nodes.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(f'{src}/tex/{tex}_{k}.jpg'); n.image.colorspace_settings.name=cs; return n
        d=img('diff','sRGB'); h=nt.nodes.new('ShaderNodeHueSaturation'); h.inputs['Value'].default_value=gain; h.inputs['Saturation'].default_value=sat; nt.links.new(d.outputs[0],h.inputs['Color']); nt.links.new(h.outputs[0],b.inputs['Base Color'])
        a=img('arm','Non-Color'); s=nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(a.outputs[0],s.inputs[0]); nt.links.new(s.outputs[1],b.inputs['Roughness'])
        n=img('nor_gl','Non-Color'); nm=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs[0],nm.inputs[1]); nt.links.new(nm.outputs[0],b.inputs['Normal'])
    return m
M = dict(floor=pbr('floor','herringbone_parquet'), wall=pbr('wall','painted_plaster_wall',gain=1.75,sat=.55), ceiling=pbr('ceiling',color=(.82,.81,.79),rough=.95),
         trim=pbr('trim',color=(.80,.79,.76),rough=.35), rug=pbr('rug','poly_wool_herringbone',gain=1.3), curtain=pbr('curtain',color=(.72,.69,.63),rough=.95),
         metal=pbr('rod',color=(.05,.05,.05),rough=.35,metal=1.), door=pbr('door',color=(.76,.74,.70),rough=.4), brass=pbr('knob',color=(.8,.6,.3),rough=.25,metal=1.))
glass=pbr('glass',color=(1,1,1),rough=.02); 

def mesh(name, quads, mat, uvscale=1., uvs=None):
    """quads: lists of 4 three-axis points, each its own face; uv in metres"""
    vs=[];fs=[];uv=[]
    for q in quads:
        fs.append(tuple(range(len(vs),len(vs)+len(q)))); vs+= [V(*p) for p in q]
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); l=me.uv_layers.new(name='UVMap')
    for f in me.polygons:
        n=f.normal
        for li in f.loop_indices:
            p=me.vertices[me.loops[li].vertex_index].co
            a=(p.x,p.y) if abs(n.z)>.7 else ((p.x,p.z) if abs(n.y)>.7 else (p.y,p.z))
            l.data[li].uv=(a[0]/uvscale,a[1]/uvscale)
    me.materials.append(mat); o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); return o
def box(name,c,s,mat,bevel=.004,uvscale=1.):
    x,y,z=c; a,b,d=[v/2 for v in s]
    P=lambda i,j,k:(x+i*a,y+j*b,z+k*d)
    q=[[P(-1,-1,1),P(1,-1,1),P(1,1,1),P(-1,1,1)],[P(1,-1,-1),P(-1,-1,-1),P(-1,1,-1),P(1,1,-1)],[P(1,-1,1),P(1,-1,-1),P(1,1,-1),P(1,1,1)],
       [P(-1,-1,-1),P(-1,-1,1),P(-1,1,1),P(-1,1,-1)],[P(-1,1,1),P(1,1,1),P(1,1,-1),P(-1,1,-1)],[P(-1,-1,-1),P(1,-1,-1),P(1,-1,1),P(-1,-1,1)]]
    o=mesh(name,q,mat,uvscale)
    bpy.context.view_layer.objects.active=o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5)
    if bevel: bpy.ops.mesh.bevel(offset=min(bevel,min(s)*.3),segments=2)
    bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)
    for p in o.data.polygons: p.use_smooth=False
    return o
def join(name,objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]; bpy.ops.object.join(); o=bpy.context.object; o.name=name; o.select_set(False); return o

# ---------- shell ----------
shell=[mesh('room_floor',[[(X0,0,Z1),(X1,0,Z1),(X1,0,Z0),(X0,0,Z0)]],M['floor'],1.6),
       mesh('room_ceiling',[[(X0,H,Z0),(X1,H,Z0),(X1,H,Z1),(X0,H,Z1)]],M['ceiling'])]
q=[[(X0,0,Z0),(X1,0,Z0),(X1,H,Z0),(X0,H,Z0)],[(X1,0,Z0),(X1,0,Z1),(X1,H,Z1),(X1,H,Z0)],[(X1,0,Z1),(X0,0,Z1),(X0,H,Z1),(X1,H,Z1)]]
zs=[Z0,*[v for w in WINDOWS for v in w],Z1]; ys=[0,SILL,TOP,H]
for i in range(len(zs)-1):
    for j in range(3):
        if i%2==1 and j==1: continue
        a,b,c,d=zs[i],zs[i+1],ys[j],ys[j+1]; q.append([(X0,c,b),(X0,c,a),(X0,d,a),(X0,d,b)])
for a,b in WINDOWS:
    XO=X0-DEPTH
    q+=[[(X0,SILL,a),(X0,SILL,b),(XO,SILL,b),(XO,SILL,a)],[(X0,TOP,b),(X0,TOP,a),(XO,TOP,a),(XO,TOP,b)],
        [(X0,SILL,a),(XO,SILL,a),(XO,TOP,a),(X0,TOP,a)],[(XO,SILL,b),(X0,SILL,b),(X0,TOP,b),(XO,TOP,b)]]
shell.append(mesh('room_walls',q,M['wall'],2.0))
bb=.012
trim=[box('t',(0,.05,Z0+.008),(X1-X0,.1,.016),M['trim']),box('t',(X1-.008,.05,(Z0+Z1)/2),(.016,.1,Z1-Z0),M['trim']),box('t',(X0+.008,.05,(Z0+Z1)/2),(.016,.1,Z1-Z0),M['trim']),
      box('t',((X0+.35)/2,.05,Z1-.008),(.35-X0,.1,.016),M['trim']),box('t',((1.45+X1)/2,.05,Z1-.008),(X1-1.45,.1,.016),M['trim'])]
for x,w in((.39,.08),(1.41,.08)): trim.append(box('t',(x,1.05,Z1-.015),(w,2.1,.03),M['trim']))
trim.append(box('t',(.9,2.13,Z1-.015),(1.1,.08,.03),M['trim']))
shell.append(join('room_trim',trim))
d=[box('d',(.9,1.045,Z1-.02),(.94,2.07,.03),M['door'])]
for y,h in((.52,.7),(1.5,.95)):
    for x in(.68,1.12): d.append(box('d',(x,y,Z1-.038),(.34,h,.012),M['door'],.006))
shell.append(join('room_door',d))
# windows: wooden casement, two sashes with a glass pane each
parts=[]
for n,(a,b) in enumerate(WINDOWS):
    x=X0-.14; m=(a+b)/2; f=[]
    f+=[box('f',(x,SILL+.03,m),(.07,.06,b-a),M['trim']),box('f',(x,TOP-.03,m),(.07,.06,b-a),M['trim']),box('f',(x,(SILL+TOP)/2,a+.03),(.07,TOP-SILL-.12,.06),M['trim']),
        box('f',(x,(SILL+TOP)/2,b-.03),(.07,TOP-SILL-.12,.06),M['trim']),box('f',(x,(SILL+TOP)/2,m),(.07,TOP-SILL-.12,.07),M['trim'])]
    shell.append(join(f'room_window{n}',f))
    shell.append(box(f'room_sill{n}',(X0+.0,SILL+.0125,m),(.26,.025,b-a+.1),M['trim'],.008))
    for k,(za,zb) in enumerate(((a+.06,m-.035),(m+.035,b-.06))):
        parts.append(box(f'glass_{n}{k}',(x,(SILL+TOP)/2,(za+zb)/2),(.005,TOP-SILL-.12,zb-za),glass,0))
    # curtains gathered at both sides
    for k,(za,zb) in enumerate(((a-.28,a+.10),(b-.10,b+.28))):
        N,R=64,14; q=[]; P=[]
        for i in range(N+1):
            t=i/N; row=[]
            for j in range(R+1):
                s=j/R; sway=.018*math.sin(t*9+n*2+k)+.012*math.sin(s*5+k)
                row.append((X0+.10+.035*math.sin(t*math.pi*2*7+.5*math.sin(s*3+k))*(1-.35*s)+sway*(1-s),.04+s*2.42,za+(zb-za)*t+.01*math.sin(t*31+s*2)))
            P.append(row)
        q=[[P[i][j],P[i+1][j],P[i+1][j+1],P[i][j+1]] for i in range(N) for j in range(R)]
        o=mesh(f'curtain_{n}{k}',q,M['curtain'],.5); bpy.context.view_layer.objects.active=o; o.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
        for p in o.data.polygons: p.use_smooth=True
        o.select_set(False); parts.append(o)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=.012,depth=b-a+.75,location=V(X0+.1,2.47,m),rotation=(math.pi/2,0,0)); o=bpy.context.object; o.data.materials.append(M['metal']); o.name=f'rod_{n}'; o.select_set(False); parts.append(o)
shell.append(box('rug',(-1.15,.006,1.15),(1.9,.012,2.5),M['rug'],.004,.5))

# ---------- scanned furniture ----------
def place(model,x,y,z,rot=0,s=1.,keep=None,drop=(),label=None,ratio=None,tilt=0,split=()):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{src}/src/{model}/{model}.gltf')
    new=[o for o in bpy.data.objects if o not in before]
    T=Matrix.Translation(V(x,y,z))@Matrix.Rotation(math.radians(rot),4,'Z')@Matrix.Rotation(math.radians(tilt),4,'X')@Matrix.Scale(s,4)
    bpy.context.view_layer.update(); res=[]
    W={o:o.matrix_world.copy() for o in new}
    for o in new:
        o.parent=None
        if o.type=='MESH':
            if o.data.users>1: o.data=o.data.copy()
            o.data.transform(T@W[o]); o.data.update()
        o.matrix_world=Matrix.Identity(4)
    bpy.context.view_layer.update()
    for o in new:
        if o.type!='MESH' or any(k in o.name for k in drop) or (keep and not any(k in o.name for k in keep)): bpy.data.objects.remove(o); continue
        o.name=(label or model)+'__'+o.name.replace(model,'').strip('_').split('.')[0]
        r=ratio.get(o.name.split('__')[1],1) if isinstance(ratio,dict) else (ratio or 1)
        if r<1: md=o.modifiers.new('d','DECIMATE'); md.ratio=r; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='d')
        res.append(o)
    # one body per object; `split` names the nodes that stay separate
    whole=[o for o in res if not any(k in o.name.split('__')[1] for k in split)]
    if len(whole)>1:
        for o in whole:
            while len(o.data.uv_layers)>1: o.data.uv_layers.remove(o.data.uv_layers[1])
            o.data.uv_layers[0].name='UVMap'
        res=[o for o in res if o not in whole]+[join((label or model)+'__',whole)]
    parts.extend(res); return res
exec(open(os.path.join(os.path.dirname(__file__),'layout.py'),encoding='utf-8').read())

# ---------- light ----------
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; nt=w.node_tree
e=nt.nodes.new('ShaderNodeTexEnvironment'); e.image=bpy.data.images.load(f'{src}/tex/garden.hdr')
import numpy as np
W_,H_=e.image.size; px=np.array(e.image.pixels[:],dtype=np.float32).reshape(H_,W_,4)[...,:3]
lum=px.mean(2); j,i=np.unravel_index(lum.argmax(),lum.shape); 
az=(i+.5)/W_; el=((j+.5)/H_-.5)*math.pi
print('SUN u',az,'elev',math.degrees(el),'max',lum.max(),'median sky',np.median(lum[H_*3//4:]))
px=np.minimum(px,6.0); e.image.pixels=np.concatenate([px,np.ones((H_,W_,1),np.float32)],2).ravel()   # the sun itself becomes a lamp
SUN_AZ,SUN_EL=math.radians(200),math.radians(33)    # blender azimuth the light comes FROM (180 = -x)
# equirect u=.5 looks towards -y in blender; direction angle of u: phi = pi - 2*pi*u ... solved so the photo's sun sits at SUN_AZ
phi=math.pi*2*(.5-az)            # azimuth of the sun in the unrotated map (0 = +x, measured ccw), blender convention
tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,0,phi-SUN_AZ)
nt.links.new(tc.outputs['Generated'],mp.inputs[0]); nt.links.new(mp.outputs[0],e.inputs[0]); nt.links.new(e.outputs[0],nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value=4.5
print('PHI',phi,'ROT',phi-SUN_AZ)
sd=Vector((math.cos(SUN_AZ)*math.cos(SUN_EL),math.sin(SUN_AZ)*math.cos(SUN_EL),math.sin(SUN_EL)))
l=bpy.data.lights.new('sun','SUN'); l.energy=18; l.color=(1,.93,.82); l.angle=.01; sun=bpy.data.objects.new('sun',l); sc.collection.objects.link(sun); sun.rotation_euler=sd.to_track_quat('Z','Y').to_euler()
for a,b in WINDOWS:
    l=bpy.data.lights.new('portal','AREA'); l.shape='RECTANGLE'; l.size=b-a; l.size_y=TOP-SILL; l.cycles.is_portal=True
    o=bpy.data.objects.new('portal',l); sc.collection.objects.link(o); o.location=V(X0-DEPTH-.02,(SILL+TOP)/2,(a+b)/2); o.rotation_euler=Vector((-1,0,0)).to_track_quat('Z','X').to_euler()
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.max_bounces=8; sc.cycles.diffuse_bounces=6; sc.cycles.sample_clamp_indirect=6
for o in parts:
    if o.name.startswith('glass'): o.visible_shadow=False; o.visible_diffuse=False; o.hide_render=True
print('TRIS',sum(len(o.data.loop_triangles) or sum(len(p.vertices)-2 for p in o.data.polygons) for o in parts),len(parts))
if mode=='preview':
    for o in parts:
        if '__' in o.name:
            bb=[o.matrix_world@Vector(c) for c in o.bound_box]; P=[(v.x,v.z,-v.y) for v in bb]
            print('BB',o.name,[round(min(q[k] for q in P),2) for k in range(3)],[round(max(q[k] for q in P),2) for k in range(3)])
    c=bpy.data.cameras.new('c'); c.angle=math.radians(88); co=bpy.data.objects.new('c',c); sc.collection.objects.link(co); sc.camera=co
    sc.render.resolution_x,sc.render.resolution_y=768,448; sc.cycles.samples=14; sc.cycles.use_denoising=True; sc.view_settings.view_transform='AgX'; sc.view_settings.exposure=1.2
    ceil=bpy.data.objects['room_ceiling']
    for n,(p,t) in enumerate([((2.2,1.65,2.5),(-1.2,.9,-1.6)),((-2.4,1.6,-1.6),(2.6,.8,1.0)),((0,6,.1),(0,0,0))]):
        ceil.hide_render = n==2
        co.location=V(*p); co.rotation_euler=(V(*t)-V(*p)).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=f'{out}/preview{n}.png'; bpy.ops.render.render(write_still=True)
else: exec(open(os.path.join(os.path.dirname(__file__),'bake.py'),encoding='utf-8').read())
