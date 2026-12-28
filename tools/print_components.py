from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics as fm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.units import mm
from PIL import Image
import io, json, re, functools, tempfile, sys
import pypdfium2 as pdf
from fontTools.ttLib import TTFont as WoffFont
from math import sin,cos,pi,sqrt
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'public'
out=Path(sys.argv[1] if len(sys.argv)>1 else 'print-output')
out.mkdir(parents=True,exist_ok=True)
work=tempfile.TemporaryDirectory()
scratch=Path(work.name)
web=root/'print';web.mkdir(exist_ok=True)
for font,weight in [('B','bold'),('R','regular')]:
 f=WoffFont(root/('plex-'+weight+'.woff2'))
 f.flavor=None
 path=scratch/(weight+'.ttf')
 f.save(path)
 fm.registerFont(TTFont(font,str(path)))
S='Times-Bold'
src=(root/'src/game/data.js').read_text()
cards=json.loads(re.search(r'const D\s*=\s*(\[.*?\])\s*;',src,re.S)[1])
places=json.loads(re.search(r'const places\s*=\s*(\[.*?\])\s*;',src,re.S)[1])
navy='#102131';dark='#091927';brass='#cf9e52';cream='#fff0c9';white='#fff8e7';gold='#f1ca7d';ink='#241f1b'
palette=['#992e28','#ab650c','#205989','#623e84','#146351']
def col(v):return HexColor(v)
def draw(fill,stroke=None,width=.2):
 if fill:c.setFillColor(col(fill))
 if stroke:c.setStrokeColor(col(stroke));c.setLineWidth(width)
 return dict(fill=int(bool(fill)),stroke=int(bool(stroke)))
def rect(x,y,w,h,f,s=None,l=.2,r=0):c.roundRect(x,-y-h,w,h,r,**draw(f,s,l))
def circ(x,y,r,f,s=None,l=.2):c.circle(x,-y,r,**draw(f,s,l))
def poly(pts,f,s=None,l=.2):
 p=c.beginPath();p.moveTo(pts[0][0],-pts[0][1])
 for x,y in pts[1:]:p.lineTo(x,-y)
 p.close();c.drawPath(p,**draw(f,s,l))
def line(x,y,u,v,s,l=.2):
 draw(None,s,l);c.line(x,-y,u,-v)
def txt(x,y,m,size,co,font='B',limit=999):
 w=fm.stringWidth(m,font,size)
 size*=min(1,limit/w) if w else 1
 c.setFont(font,size);c.setFillColor(col(co));c.drawCentredString(x,-y-size*.34,m)
def gem(x,y,r,f=gold):
 poly([(x-r,y),(x,y-r*1.35),(x+r,y),(x,y+r*1.35)],f)
def star(x,y,r,f=gold):
 poly([(x+cos(i*pi/4)*r*(.28 if i%2 else 1),y+sin(i*pi/4)*r*(.28 if i%2 else 1)) for i in range(8)],f)
def clipped(x,y,w,h,b,f,s,l=.2):
 poly([(x+b,y),(x+w-b,y),(x+w,y+b),(x+w,y+h-b),(x+w-b,y+h),(x+b,y+h),(x,y+h-b),(x,y+b)],f,s,l)
@functools.lru_cache(None)
def img(k):
 raw=Image.open(root/'art'/(k+'.webp'))
 if k.startswith('reg'):return ImageReader(raw.convert('RGBA'))
 # Keep card pictures as DCT streams inside the PDF.
 data=io.BytesIO()
 raw.convert('RGB').save(data,'JPEG',quality=95,subsampling=0)
 data.seek(0)
 return ImageReader(data)
def art(k,x,y,w,h):c.drawImage(img(k),x,-y-h,w,h,mask='auto')
def dial(x,y,r,co=brass,N=60):
 circ(x,y,r,None,co,.24);circ(x,y,r*.84,None,co,.16)
 for i in range(N):
  a=i*pi*2/N;t=r*(.85 if i%5==0 else .92)
  line(x+t*cos(a),y+t*sin(a),x+r*.99*cos(a),y+r*.99*sin(a),co,.29 if i%5==0 else .12)
def body(m):
 for size in [3.66,3.54,3.42,3.3,3.16,3.05]:
  lines=['']
  for word in m.split():
   z=(lines[-1]+' '+word).strip()
   if fm.stringWidth(z,'R',size)>48:lines.append(word)
   else:lines[-1]=z
  if len(lines)<=4:break
 assert len(lines)<=4,(m,lines)
 for i,l in enumerate(lines):txt(31.5,65.75+(i-(len(lines)-1)/2)*size*1.43,l,size,ink,'R',49)
def outer(ac):
 rect(-2,-2,67,92,dark)
 rect(1.45,1.45,60.1,85.1,ac,brass,.38,2)
 clipped(2.7,2.7,57.6,82.6,3,None,gold,.21)
 for x in [3.8,59.2]:
  for y in [3.8,84.2]:star(x,y,1.32)
def front(a):
 k=a['key'];typ=a['type'];name=a['name'];d=a['desc']
 ac=('#125168' if k<122 else '#4e3464') if k>=68 else '#76292d' if k<20 else '#19564d' if k<45 else '#244270'
 if '미션' in typ:ac='#704721' if typ.startswith('개인') else '#2d4940'
 outer(ac)
 for x in [4.35,58.65]:
  for i in range(26):line(x,12+i*2.55,x+(.7 if x>31 else -.7),12+i*2.55,brass,.16)
 clipped(4.4,5,54.2,10.3,2.35,navy,brass,.25)
 txt(31.5,10,name,5.48,white,'B',43)
 for x in (7.8,55.2):star(x,10,1.14)
 rect(4.5,16.55,54,30.42,dark,gold,.46)
 art('c'+str(k),4.72,16.77,53.56,30)
 clipped(4.5,47.9,54,30.85,2.3,cream,brass,.4)
 clipped(5.35,48.75,52.3,29.1,1.9,None,'#b28444',.17)
 if k>=132 and k<=143 or k in [153,155]:cost='개인 미션   /   +5점' if typ.startswith('개인') else '공통 미션   /   +3점'
 elif k>=122:cost='미 래   개 변'
 elif k==110:cost='워프   /   타임워프와 함께'
 else:cost=typ+'   /   '+a['price'][:4]+'   /   오염 '+('+' if a['dirt'] else '')+str(a['dirt'])
 clipped(9,44.8,45,8.3,3.6,navy,gold,.4)
 txt(31.5,48.8,cost,3.1,gold,'B',37.5)
 for x in (7.6,55.4):gem(x,49,.74,brass)
 body(d)
 line(9,82,17,82,brass);line(46,82,54,82,brass)
 txt(31.5,82,'T I M E   P A R A D O X',2.54,cream,S)
def back(i):
 ac=['#12354a','#472343','#603d23','#194138'][i]
 outer(ac)
 for j in range(18):
  a=j*pi/18
  poly([(31.5+26*cos(a+k*pi/2),44+26*sin(a+k*pi/2)) for k in range(4)],None,'#aa894d',.108)
 for sign in [-1,1]:
  for y in [10,13,16]:
   line(10,44+sign*(44-y),53,44+sign*(44-y),brass,.12)
  for x in (9,54):
   star(x,44+sign*31,2.75)
   for j in range(4):gem(x,44+sign*(26-2.9*j),.5)
  star(31.5,44+sign*31,3.8)
 circ(31.5,44,23.5,navy,gold,.47);dial(31.5,44,22.6,gold,120)
 for j in range(12):
  a=j*pi/6;star(31.5+17.3*cos(a),44+17.3*sin(a),1.1)
 circ(31.5,44,15.6,ac,brass,.24)
 circ(31.5,44,15,navy,gold,.17)
 txt(31.5,40,'TIME',5.67,cream,S);txt(31.5,45.7,'PARADOX',4.82,cream,S)
 txt(31.5,51.9,['일반 카드','미래 개변','개인 미션','공통 미션'][i],2.86,gold)
 star(31.5,33.35,2.26)
def hx(r,f,s=None,l=.2):poly([(cos(i*pi/3)*r*2/sqrt(3),sin(i*pi/3)*r*2/sqrt(3)) for i in range(6)],f,s,l)
def tile(i):
 ac=palette[i//4] if i!=None else navy
 hx(32.25,ac)
 hx(28.55,None,gold,.44);hx(27.35,navy,brass,.21)
 hx(26.5,cream if i!=None else '#17354a',gold,.35)
 if i==None:
  dial(0,0,23.8,gold,120)
  for j in range(12):
   a=j*pi/6;star(cos(a)*17.8,sin(a)*17.8,1.37)
  txt(0,-3,'TIME',6.8,white,S);txt(0,3,'PARADOX',5.4,white,S)
  for y in (10,-10):star(0,y,2.5)
  return
 dial(0,0,21.5,'#b68b57',120)
 circ(0,0,17.35,'#ecd7a1','#b18141',.17)
 for z in (-1,1):
  star(z*25.23,0,2.49,ac)
  for j in [-1,1]:gem(z*23.65,j*5,.73,brass)
 art('reg'+str(i),-16,-22.75,32,40)
 clipped(-11,-25.6,22,7.4,3.6,ac,brass,.35)
 txt(0,-22.12,['권  력','경  제','발  전','정  신','환  경'][i//4],3.96,white)
 clipped(-17,13.85,34,10.98,4.27,ac,brass,.39)
 txt(0,19.25,places[i],5.12,white,'B',25)
 for x in (-14,14):star(x,19.55,.81)
def canvas(name,w,h):
 global c
 c=Canvas(str(name),pagesize=(w*mm,h*mm),pageCompression=1)
 c.setTitle('TIME PARADOX  /  '+Path(name).stem)
 c.setAuthor('TIME PARADOX')
def setup(x,y,h=297):
 c.saveState();c.scale(mm,mm);c.translate(x,h-y)
def end():c.restoreState()
def footer(kind,i,rev):
 setup(0,0)
 txt(105,6.3,'TIME PARADOX     /     '+kind+'     /     '+str(i+1).zfill(2)+'     /     '+('BACK' if rev else 'FRONT'),2.6,navy,S)
 line(80,290,130,290,navy,.2)
 for x in [80,105,130]:line(x,289,x,291,navy)
 txt(105,293,'50 mm    /    100%',2.32,navy)
 end()
def marks(w,h):
 for x,u in [(0,-1),(w,1)]:
  for y,v in [(0,-1),(h,1)]:
   for co,l in [('#ffffff',.43),('#151515',.16)]:
    line(x+u*.21,y,x+u*1.93,y,co,l)
    line(x,y+v*.21,x,y+v*1.93,co,l)
def sheets():
 canvas(out/'Time-Paradox-Cards-A4.pdf',210,297)
 for i,pack in enumerate([cards[z:min(70,z+9)] for z in range(0,70,9)]+[cards[70:79],cards[79:86],cards[86:]]):
  for rev in [False,True]:
   footer('CARDS',i,rev)
   for j,a in enumerate(pack):
    x=6.5+j%3*67;y=12.5+j//3*92;setup(147-x if rev else x,y)
    if rev:back(max(0,i-7))
    else:front(a);marks(63,88)
    end()
   c.showPage()
 c.save()
 canvas(out/'Time-Paradox-Tiles-A4.pdf',210,297)
 for i in range(6):
  for rev in [False,True]:
   footer('REGIONS',i,rev)
   for j,(x,y) in enumerate([(105+side*57,148.5+65*r) for side in (-1,1) for r in (-1,0,1)]+[(105,148.5+65*r) for r in (-1.5,-.5,.5,1.5)]):
    setup(210-x if rev else x,y)
    tile(None if rev else (i*10+j)%20)
    if not rev:hx(30,None,'#ffffff',.24);hx(30,None,'#231b0e',.098)
    end()
   c.showPage()
 c.save()
def singles():
 # Same vector artwork, clipped to the trim box for the 3D scene.
 canvas(scratch/'faces.pdf',63,88)
 names=[]
 for k,a in {a['key']:a for a in cards}.items():
  setup(0,0,88);front(a);end();c.showPage();names.append('c'+str(k))
 for i in range(4):
  setup(0,0,88);back(i);end();c.showPage();names.append('back'+str(i))
 c.save()
 canvas(scratch/'hex.pdf',40*sqrt(3),60)
 for i in range(21):
  setup(20*sqrt(3),30,60);tile(i if i<20 else None);end();c.showPage()
 c.save()
 for file,ns in [('faces',names),('hex',['r'+str(i) for i in range(21)])]:
  doc=pdf.PdfDocument(scratch/(file+'.pdf'))
  for page,n in zip(doc,ns):
   image=page.render(scale=260/72).to_pil()
   image.save(web/(n+'.webp'),quality=93,method=4)
if __name__=='__main__':
 sheets()
 singles()
