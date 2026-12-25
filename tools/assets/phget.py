import json,sys,os,urllib.request
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from PIL import Image
S,OUT=sys.argv[1:3]
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'asset-fetch'}),timeout=60).read()
def files(a): return json.loads(get('https://api.polyhaven.com/files/'+a))
T={'asphalt':'asphalt_02','pave':'square_concrete_pavers','stucco':'white_plaster_02','precast':'precast_concrete_wall','facade':'red_brick_03','shutter':'painted_metal_shutter','grass':'leafy_grass'}
def tex(kv):
    k,a=kv; f=files(a); r=[]
    for out,key in (('col','Diffuse'),('nor','nor_gl'),('rough','Rough')):
        if key not in f: r.append('MISSING '+key); continue
        im=Image.open(BytesIO(get(f[key]['1k']['jpg']['url']))).convert('RGB'); im.save(f'{OUT}/{k}_{out}.webp',quality=82 if out!='nor' else 88); r.append(im.size)
    return k,r
M=['street_lamp_01','fire_hydrant','metal_trash_can','utility_box_02','modular_street_seating','exterior_aircon_unit','jacaranda_tree']
def model(a):
    f=files(a)['gltf']['1k']['gltf']; d=f'{S}/ph/{a}'; os.makedirs(d,exist_ok=True); open(f'{d}/{a}.gltf','wb').write(get(f['url']))
    for rel,x in f['include'].items():
        p=os.path.normpath(os.path.join(d,rel)); assert p.startswith(os.path.normpath(d)); os.makedirs(os.path.dirname(p),exist_ok=True); b=get(x['url'])
        if rel.lower().endswith(('jpg','png')):
            im=Image.open(BytesIO(b)); im=im.resize((512,512)); im.save(p,quality=85)
        else: open(p,'wb').write(b)
    g=json.load(open(f'{d}/{a}.gltf')); return a,[n['name'] for n in g['nodes']],[(m['name'],m.get('alphaMode')) for m in g['materials']],[(i['uri']) for i in g['images']]
with ThreadPoolExecutor(6) as ex:
    for r in list(ex.map(tex,T.items()))+list(ex.map(model,M)): print(r)
