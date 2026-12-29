"""Draw the application icon (a white page with a folded corner and a blue quill) and update the Windows resources.

The COFF templates contain the original application manifest and resource tree.
Only RT_ICON/RT_GROUP_ICON image data are replaced. Internal app identity stays.
Requires Pillow. No external fonts or image downloads.
"""
from io import BytesIO
from pathlib import Path
import struct
from PIL import Image, ImageDraw

SOURCE = Path(__file__).resolve().parents[1]
SIZES = (256,128,64,48,32,24,16)
INK = '#174b93'
FOLD = '#8db4ea'
PAGE = '#ffffff'

def curve(points, samples=24):
    return [(sum(p[0]*k for p,k in zip(points,((1-t)**3,3*(1-t)**2*t,3*(1-t)*t*t,t**3))),
             sum(p[1]*k for p,k in zip(points,((1-t)**3,3*(1-t)**2*t,3*(1-t)*t*t,t**3))))
            for t in (i/samples for i in range(samples+1))]

def artwork():
    scale=4
    img=Image.new('RGBA',(256*scale,256*scale))
    draw=ImageDraw.Draw(img)
    def poly(points,fill):
        draw.polygon([(round(x*scale),round(y*scale)) for x,y in points], fill=fill)
    # The page: rounded corners, the top corner on the start side (right to left: the left) is folded over.
    page=([(104,16),(212,16)]+curve([(212,16),(222,16),(230,24),(230,34)])[1:]+[(230,222)]
          +curve([(230,222),(230,232),(222,240),(212,240)])[1:]+[(44,240)]
          +curve([(44,240),(34,240),(26,232),(26,222)])[1:]+[(26,94)])
    # A white page needs an outline, or it disappears on a light desktop. It is drawn as the page
    # itself with a smaller white page inside, so that it stays visible at 16px.
    cx,cy,edge=128,128,0.915
    poly(page,INK)
    inside=lambda points: [((x-cx)*edge+cx,(y-cy)*edge+cy) for x,y in points]
    poly(inside(page),PAGE)
    poly(inside([(26,94),(104,16),(104,80)]+curve([(104,80),(104,88),(98,94),(90,94)])[1:]),FOLD)
    # The quill, centered on the page; the shaft takes the page color so it reads at 16px.
    k,dx,dy=1.22,14,-61
    def q(points): return [(x*k+dx,y*k+dy) for x,y in points]
    feather=curve([(51,188),(47,143),(105,91),(149,99)])+curve([(149,99),(149,132),(132,162),(83,182)])[1:]+[(58,207),(47,207),(64,183)]
    poly(q(feather),INK)
    poly(q([(55,195),(116,133),(82,181),(63,203),(47,218),(44,213)]),PAGE)
    poly(q([(48,206),(59,194),(48,215),(39,219)]),INK)
    return img

def png(img,size):
    b=BytesIO()
    img.resize((size,size),Image.Resampling.LANCZOS).save(b,'PNG',optimize=True)
    return b.getvalue()

def icon_file(images):
    header=struct.pack('<HHH',0,1,len(images))
    data=bytearray()
    entries=bytearray()
    for size,raw in images:
        entries+=struct.pack('<BBBBHHII',size%256,size%256,0,0,1,32,len(raw),6+16*len(images)+len(data))
        data+=raw
    return header+entries+data

def update_resource(template,images):
    # COFF, one .rsrc section and IMAGE_REL_AMD64_ADDR32NB relocations.
    raw=template.read_bytes()
    machine,sections,ts,symbols,count,opt,flags=struct.unpack_from('<HHIIIHH',raw)
    name,virt,va,nbytes,ptr,reloc,line,nrel,nline,chars=struct.unpack_from('<8sIIIIIIHHI',raw,20)
    assert machine==0x8664 and sections==1 and opt==0 and name.rstrip(b'\0')==b'.rsrc'
    sec=raw[ptr:ptr+nbytes]
    leaves=[]
    def walk(at,ids=()):
        named,total=struct.unpack_from('<HH',sec,at+12)
        assert named==0
        for i in range(total):
            key,value=struct.unpack_from('<II',sec,at+16+i*8)
            if value & 0x80000000: walk(value&0x7fffffff,ids+(key,))
            else:
                start,length,code,reserved=struct.unpack_from('<IIII',sec,value)
                leaves.append((ids+(key,),value,start,sec[start:start+length],code,reserved))
    walk(0)
    icons=[e for e in leaves if e[0][0]==3]
    groups=[e for e in leaves if e[0][0]==14]
    assert len(icons)==len(images) and len(groups)==1
    # Preserve every resource id, language, manifest, directory and relocation.
    replacements={}
    group=bytearray(struct.pack('<HHH',0,1,len(images)))
    for entry,(size,image) in zip(icons,images):
        rid=entry[0][1]
        replacements[entry[1]]=image
        group+=struct.pack('<BBBBHHIH',size%256,size%256,0,0,1,32,len(image),rid)
    replacements[groups[0][1]]=bytes(group)
    first=min(e[2] for e in leaves)
    new=bytearray(sec[:first])
    for ids,field,_,payload,code,reserved in leaves:
        payload=replacements.get(field,payload)
        while len(new)%8:new.append(0)
        struct.pack_into('<IIII',new,field,len(new),len(payload),code,reserved)
        new+=payload
    while len(new)%8:new.append(0)
    rel=raw[reloc:reloc+10*nrel]
    assert symbols==reloc+len(rel)
    header=struct.pack('<HHIIIHH',machine,sections,ts,ptr+len(new)+len(rel),count,opt,flags)
    section=struct.pack('<8sIIIIIIHHI',name,virt,va,len(new),ptr,ptr+len(new),line,nrel,nline,chars)
    template.write_bytes(header+section+raw[60:ptr]+new+rel+raw[symbols:])

def main():
    image=artwork()
    images=[(size,png(image,size)) for size in SIZES]
    for size in (64,192):
        (SOURCE/'src'/f'app-icon-{size}.png').write_bytes(png(image,size))
    (SOURCE/'windows-exe-go'/'ktavya.png').write_bytes(images[0][1])
    for host in ('windows-wails','windows-exe-go'):
        root=SOURCE/host
        (root/'ktavya.ico').write_bytes(icon_file(images))
        update_resource(root/'rsrc_windows_amd64.syso',images)

if __name__=='__main__':
    main()
