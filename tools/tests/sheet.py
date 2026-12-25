import sys
from PIL import Image
S,o,*n=sys.argv[1:]; im=Image.new('RGB',(1920,480*((len(n)+1)//2)))
for i,x in enumerate(n): im.paste(Image.open(f'{S}/{x}.png').convert('RGB').resize((960,480)),((i%2)*960,(i//2)*480))
im.save(f'{S}/{o}.png')
