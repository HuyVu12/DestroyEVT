import json,struct,sys
b=open(sys.argv[1],'rb').read(); n=struct.unpack('<I',b[12:16])[0]; g=json.loads(b[20:20+n])
for i,m in enumerate(g['materials']): 
    p=m.get('pbrMetallicRoughness',{}); print('M',i,m.get('name'),[k[14:] for k in m.get('extensions',{})],p.get('baseColorTexture',''),[round(x,2) for x in p.get('baseColorFactor',[])],p.get('metallicFactor'),p.get('roughnessFactor'),m.get('alphaMode',''))
print([(i,im.get('name') or im.get('uri'),g['bufferViews'][im['bufferView']]['byteLength']//1024 if 'bufferView' in im else '') for i,im in enumerate(g['images'])], [t.get('source') for t in g['textures']])
def w(i,d=0):
    o=g['nodes'][i]; s=''
    if 'mesh' in o:
        for p in g['meshes'][o['mesh']]['primitives']:
            a=g['accessors'][p['attributes']['POSITION']]; s+=f" t{g['accessors'][p['indices']]['count']//3} m{p.get('material')} {[round(y-x,2) for x,y in zip(a['min'],a['max'])]}"
    print(' '*d+str(o.get('name'))+s, [round(x,2) for x in o.get('translation',[])]); [w(c,d+1) for c in o.get('children',[])]
[w(i) for i in g['scenes'][g.get('scene',0)]['nodes']]
