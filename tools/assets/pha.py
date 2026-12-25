import json,sys,urllib.request
from io import BytesIO
from PIL import Image
S=sys.argv[1]
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'asset-fetch'}),timeout=60).read()
f=json.loads(get('https://api.polyhaven.com/files/jacaranda_tree')); ks=[k for k in f if 'alpha' in k.lower() or 'opac' in k.lower() or 'leaves' in k.lower()]; print(list(f),ks)
t=S+'/ph/jacaranda_tree/textures/'; d=Image.open(t+'jacaranda_tree_leaves_diff_1k.jpg')
for k in ks:
    if 'alpha' in k.lower() or 'opac' in k.lower():
        a=Image.open(BytesIO(get(f[k]['1k'].get('png',f[k]['1k'].get('jpg'))['url']))).convert('L').resize(d.size); d.putalpha(a); print('alpha',k,a.getextrema())
W=Image.new('RGB',(1024,512),'magenta'); W.paste(d.convert('RGB'),(0,0)); 
if d.mode=='RGBA': W.paste(d,(512,0),d); d.save(t+'leaves.png')
W.save(S+'/ph/leaves.png')
