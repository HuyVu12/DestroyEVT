import sys,os,shutil
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
S,src,out=sys.argv[1:4]; T=S+'/ph/tex/'
def w(i,o,size=None,q=82):
    im=Image.open(i).convert('RGB')
    if size: im=im.resize(size,Image.LANCZOS)
    im.save(f'{out}/{o}.webp',quality=q,method=5)
if not os.path.exists(f'{out}/garden.webp'):
    for n,t,s in(('floor','herringbone_parquet',2048),('wall','painted_plaster_wall',1024),('rug','poly_wool_herringbone',1024)):
        for k,f in(('col','diff'),('nor','nor_gl'),('arm','arm')): w(f'{T}{t}_{f}.jpg',f'{n}_{k}',(s,s),80 if k!='nor' else 86)
    w(T+'garden.jpg','garden',(4096,2048),80)
for l in('light_room','light_empty'): w(f'{S}/{src}/{l}.png',l,None,92)
print({f:round(os.path.getsize(f'{out}/{f}')/1e3) for f in sorted(os.listdir(out))})
