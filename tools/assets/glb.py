# geometry from Blender's GLB + the original Poly Haven material definitions with external webp textures
import json,struct,sys,os,glob
from PIL import Image
S,src,out=sys.argv[1:4]; tex=S+'/texcache'; os.makedirs(tex,exist_ok=True)
b=open(src,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; d=json.loads(b[20:20+n]); binary=bytearray(b[20+n+8:])
import numpy as np
def view(i):
    a=d['accessors'][i]; v=d['bufferViews'][a['bufferView']]; t={5126:np.float32,5123:np.uint16,5121:np.uint8,5125:np.uint32}[a['componentType']]; c={'VEC3':3,'VEC4':4,'SCALAR':1,'VEC2':2}[a['type']]
    return np.frombuffer(binary,t,a['count']*c,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,c)
# corners hidden inside or against something are black and would stain the whole face: they take the light of their neighbours
filled=0
for me in d['meshes']:
    for p in me['primitives']:
        A=p['attributes']
        if 'COLOR_0' not in A: continue
        C=view(A['COLOR_0']); assert C.dtype==np.uint16; lit=(C[:,:3]/65535.)**2; P=view(A['POSITION']); N=view(A['NORMAL']); ix=view(p['indices']).ravel().reshape(-1,3).astype(np.int64)
        _,inv=np.unique(np.concatenate([np.round(P/.002),np.round(N*2)],1),axis=0,return_inverse=True); inv=inv.ravel(); n=np.bincount(inv); M=len(n)
        g=np.stack([np.bincount(inv,lit[:,k])/n for k in range(3)],1); D=np.stack([np.bincount(inv,N[:,k])/n for k in range(3)],1)
        c=inv[ix]; a_,b_=np.concatenate([c[:,0],c[:,1],c[:,2]]),np.concatenate([c[:,1],c[:,2],c[:,0]]); k_=(a_!=b_)&((D[a_]*D[b_]).sum(1)>.6); a_,b_=np.concatenate([a_[k_],b_[k_]]),np.concatenate([b_[k_],a_[k_]])
        ok=g.mean(1)>.0009; filled+=(~ok).sum(); known=ok.copy()
        for it in range(14):
            w=np.bincount(a_,known[b_].astype(float),M); t=np.stack([np.bincount(a_,g[b_,k]*known[b_],M) for k in range(3)],1); new=(~ok)&(w>0); g[new]=t[new]/w[new][:,None]*(.96 if it else .9); known|=new
        for it in range(2):
            w=np.bincount(a_,minlength=M); t=np.stack([np.bincount(a_,g[b_,k],M) for k in range(3)],1); m_=w>0; g[m_]=.5*g[m_]+.5*t[m_]/w[m_][:,None]
        C[:,:3]=np.round(np.sqrt(np.clip(g[inv],0,1))*65535)
print('hidden corners filled',filled)
orig={}
for g in glob.glob(S+'/ph/src/*/*.gltf'):
    s=json.load(open(g,encoding='utf-8'))
    for m in s['materials']: orig[m['name']]=(m,s,os.path.dirname(g))
SMALL={'binder_notebook','gaming_console','wall_clock','potted_plant_04','ceramic_vase_03','classic_laptop_screen','desk_lamp_arm_01_light'}
BIG={'modern_wooden_cabinet','metal_office_desk','sofa_02','fancy_picture_frame_01_canvas'}
images=[];textures=[];index={}
def texture(s,i,folder,mat,kind):
    t=s['textures'][i]; uri=s['images'][t['source']]['uri']
    if uri not in index:
        name=os.path.basename(uri).rsplit('.',1)[0]; im=Image.open(f'{folder}/{uri}'); im=im.convert('RGBA' if im.mode in('RGBA','LA') and kind=='col' else 'RGB')
        size=512 if mat in SMALL else 1024 if mat in BIG or kind!='arm' else 512
        if kind=='col' and mat in('modern_wooden_cabinet','metal_office_desk','sofa_02'): size=2048
        if im.width>size: im=im.resize((size,round(size*im.height/im.width)),Image.LANCZOS)
        if not os.path.exists(f'{tex}/{name}.webp'): im.save(f'{tex}/{name}.webp',quality=84 if kind=='nor' else 80,method=5)
        images.append({'uri':f'tex/{name}.webp','mimeType':'image/webp'}); textures.append({'sampler':0,'extensions':{'EXT_texture_webp':{'source':len(images)-1}}}); index[uri]=len(textures)-1
    return {'index':index[uri]}
for m in d['materials']:
    base=m['name'].rsplit('.',1)[0] if m['name'].rsplit('.',1)[-1].isdigit() else m['name']
    if base not in orig:
        m.pop('normalTexture',None); [m.get('pbrMetallicRoughness',{}).pop(k,None) for k in('baseColorTexture','metallicRoughnessTexture')]; continue
    o,s,folder=orig[base]; new=json.loads(json.dumps(o)); new.pop('extensions',None); new.pop('occlusionTexture',None); p=new.get('pbrMetallicRoughness',{})
    if 'baseColorTexture' in p: p['baseColorTexture']=texture(s,p['baseColorTexture']['index'],folder,base,'col')
    if 'metallicRoughnessTexture' in p: p['metallicRoughnessTexture']=texture(s,p['metallicRoughnessTexture']['index'],folder,base,'arm')
    if 'normalTexture' in new: new['normalTexture']=texture(s,new['normalTexture']['index'],folder,base,'nor')
    if 'emissiveTexture' in new: new['emissiveTexture']=texture(s,new['emissiveTexture']['index'],folder,base,'col')
    if base=='wall_clock_glass': new['alphaMode']='BLEND'; p['baseColorFactor']=[1,1,1,.08]; p['roughnessFactor']=.05; p.pop('metallicRoughnessTexture',None)
    m.clear(); m.update(new)
d['images']=images; d['textures']=textures; d['samplers']=[{'magFilter':9729,'minFilter':9987}]
used={a for x in d['accessors'] for a in [x.get('bufferView')] if a is not None}; views=[];blob=bytearray();mp={}
for i in sorted(used):
    v=d['bufferViews'][i]; raw=binary[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]; blob+=b'\0'*(-len(blob)%4); mp[i]=len(views); views.append({**v,'byteOffset':len(blob)}); blob+=bytes(raw)
for x in d['accessors']:
    if 'bufferView' in x: x['bufferView']=mp[x['bufferView']]
d['bufferViews']=views; blob+=b'\0'*(-len(blob)%4); d['buffers']=[{'byteLength':len(blob)}]; d['extensionsUsed']=d['extensionsRequired']=['EXT_texture_webp']
j=json.dumps(d,separators=(',',':')).encode(); j+=b' '*(-len(j)%4)
open(S+'/raw.glb','wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(blob))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(blob),0x004E4942)+bytes(blob))
print('raw',round(os.path.getsize(S+'/raw.glb')/1e6,1),'tex',round(sum(os.path.getsize(f) for f in glob.glob(tex+'/*'))/1e6,1),'MB',len(images))
