"""A small original meeting room. Blender 4.5, metric, Z up.
Bake static architecture and indirect lighting. The app renders moving objects
with the same orthographic projection and reconstructs the table depth.
"""
import bpy as b, sys, os, math, random
from math import sin,cos,pi,radians
from mathutils import Vector
from pathlib import Path
random.seed(54)
R=random.uniform
C=random.choice
b.ops.wm.read_factory_settings(use_empty=True)
sc=b.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=int(os.getenv("COUNCIL_SAMPLES","3"))
sc.cycles.use_denoising=True
sc.cycles.max_bounces=4
sc.cycles.diffuse_bounces=2
sc.cycles.caustics_reflective=False
sc.cycles.caustics_refractive=False
sc.render.threads_mode='FIXED'
sc.render.threads=6
sc.render.resolution_x=int(os.getenv("COUNCIL_WIDTH","1152"))
sc.render.resolution_y=sc.render.resolution_x*7//9
sc.render.resolution_percentage=100
sc.render.film_transparent=False
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=-.25
def linear(x):
    v=x/255
    return ((v+.055)/1.055)**2.4 if v>.04045 else v/12.92
def rgb(s):
    return tuple(linear(int(s[i:i+2],16)) for i in [0,2,4])+(1,)
def mat(name,c,rough=.52,metal=0,glow=0,grain=None):
    m=b.data.materials.new(name)
    m.use_nodes=True
    nd=m.node_tree.nodes
    bs=next(n for n in nd if n.type=='BSDF_PRINCIPLED')
    bs.inputs["Base Color"].default_value=rgb(c)
    bs.inputs["Roughness"].default_value=rough
    bs.inputs["Metallic"].default_value=metal
    if glow:
        bs.inputs["Emission Color"].default_value=rgb(c)
        bs.inputs["Emission Strength"].default_value=glow
    if grain:
        link=m.node_tree.links.new
        tc=nd.new('ShaderNodeTexCoord');vec=nd.new('ShaderNodeVectorMath')
        vec.operation='MULTIPLY'
        vec.inputs[1].default_value=grain[1]
        link(tc.outputs['Generated'],vec.inputs[0])
        noise=nd.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=2.9
        noise.inputs['Detail'].default_value=3
        noise.inputs['Roughness'].default_value=.6
        noise.inputs['Distortion'].default_value=.65
        link(vec.outputs[0],noise.inputs['Vector'])
        ramp=nd.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position=.24
        ramp.color_ramp.elements[0].color=rgb(c)
        ramp.color_ramp.elements[1].position=.78
        ramp.color_ramp.elements[1].color=rgb(grain[0])
        link(noise.outputs['Fac'],ramp.inputs[0])
        link(ramp.outputs[0],bs.inputs['Base Color'])
        bump=nd.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.13
        bump.inputs['Distance'].default_value=.009
        link(noise.outputs['Fac'],bump.inputs['Height'])
        link(bump.outputs['Normal'],bs.inputs['Normal'])
    return m
def finish(o,m,bev=0,rot=(0,0,0)):
    o.data.materials.append(m)
    o.rotation_euler=rot
    if bev:
        md=o.modifiers.new('Soft edge','BEVEL');md.width=bev;md.segments=3
        md=o.modifiers.new('Normals','WEIGHTED_NORMAL')
    return o
# Direct construction keeps a detailed scene independent of the current selection.
def meshobj(label,vertices,faces,p=(0,0,0)):
    mesh=b.data.meshes.new(label)
    mesh.from_pydata(vertices,[],faces)
    o=b.data.objects.new(label,mesh)
    sc.collection.objects.link(o)
    o.location=p
    return o
def box(p,d,m,r=.015,a=0):
    pts=[(.5*x*d[0],.5*y*d[1],.5*z*d[2]) for z in (-1,1) for x,y in ((1,1),(-1,1),(-1,-1),(1,-1))]
    o=meshobj("Millwork",pts,[(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)],p)
    return finish(o,m,min(r,min(d)*.48),(0,0,a))
def profile(p,steps,m,n=40,bevel=0,rot=(0,0,0),name='Turned surface'):
    pts=[(r*cos(t*2*pi/n),r*sin(t*2*pi/n),z) for (z,r) in steps for t in range(n)]
    faces=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(len(steps)-1) for j in range(n)]
    o=meshobj(name,pts,faces+[tuple(reversed(range(n))),tuple(range((len(steps)-1)*n,len(steps)*n))],p)
    for f in o.data.polygons:f.use_smooth=len(f.vertices)==4
    return finish(o,m,bevel,rot)
def cyl(p,r,h,m,edge=.015,top=None,n=72):
    return profile(p,[(-h*.5,r),(h*.5,r if top is None else top)],m,n,min(edge,h*.43))
def ball(p,d,m,rot=(0,0,0)):
    steps=[(d[2]*sin(k*pi/18),max(.00001,d[0]*cos(k*pi/18))) for k in range(-9,10)]
    o=profile(p,steps,m,28,rot=rot,name='Rounded surface')
    o.scale.y=d[1]/d[0]
    return o
def rod(p,q,r,m):
    delta=Vector(q)-Vector(p)
    o=cyl((Vector(q)+Vector(p))*.5,r,delta.length,m,.0008,n=10)
    o.rotation_euler=delta.to_track_quat('Z','Y').to_euler()
    return o
def ring(p,r,w,m,n=0):
    n=n or (192 if r>2 else 104 if r>.57 else 48)
    pts=[((r+w*cos(k*pi/5))*cos(t*2*pi/n),(r+w*cos(k*pi/5))*sin(t*2*pi/n),w*sin(k*pi/5)) for t in range(n) for k in range(10)]
    faces=[(i*10+j,(i+1)%n*10+j,(i+1)%n*10+(j+1)%10,i*10+(j+1)%10) for i in range(n) for j in range(10)]
    o=meshobj("Inlay",pts,faces,p)
    for f in o.data.polygons:f.use_smooth=True
    return finish(o,m)
def setline(p,angle=0):
    def point(u,v,z):
        return (p[0]+u*cos(angle)-v*sin(angle),p[1]+u*sin(angle)+v*cos(angle),p[2]+z)
    def cube(u,v,z,w,d,h,m,r=.012):
        return box(point(u,v,z),(w,d,h),m,r,angle)
    return point,cube
def aim(o,pt):
    o.rotation_euler=(Vector(pt)-o.location).to_track_quat('-Z','Y').to_euler()
def lamp(p,at,power,size,color='fff1d3',typ='AREA'):
    light=b.data.lights.new('Light',typ)
    o=b.data.objects.new('Light',light);sc.collection.objects.link(o);o.location=p;aim(o,at)
    light.energy=power;light.color=rgb(color)[:3]
    if typ=='AREA':light.shape='DISK';light.size=size
    if typ=='SUN':light.angle=radians(size)
    if typ=='POINT':light.shadow_soft_size=size
    return o
sc.world=b.data.worlds.new('Studio light')
sc.world.use_nodes=True
next(n for n in sc.world.node_tree.nodes if n.type=='BACKGROUND').inputs[0].default_value=rgb('fff1e0')
next(n for n in sc.world.node_tree.nodes if n.type=='BACKGROUND').inputs[1].default_value=.50
sc.camera=b.data.objects.new('Camera',b.data.cameras.new('Camera'))
sc.collection.objects.link(sc.camera)
cam=sc.camera
elev=radians(36);target=1.54
cam.location=(0,-24*cos(elev),target+24*sin(elev))
aim(cam,(0,0,target));cam.data.type='ORTHO';cam.data.ortho_scale=18
# Palette
oak=mat('Honey oak','b97c48',grain=('daac79',(1.6,21,2)))
walnut=mat('Oiled walnut','68422c',grain=('976844',(1,24,1)))
tan=mat('Ash','ac774f',grain=('bf9367',(1.5,35,3)))
top=mat('Maple veneer','cf955d',grain=('edbf88',(1.2,30,2)))
brass=mat('Champagne brass','d3a760',.33,.68)
iron=mat('Midnight steel','1c2a38',.43,.34)
bone=mat('Ivory','f2eddb',.35)
plaster=mat('Stone','ece3cf')
teal=mat('Deep petrol','244b51')
blue=mat('Slate','42546b')
slate=mat('Dark inlay','18353c')
mist=mat('Sea mist','92b7b0')
paper=mat('Paper','fff9e8')
jade=mat('Jade glaze','528078',.29)
ink=mat('Ink','334456')
ochre=mat('Ochre','dda255')
tile=mat('Terracotta','c96945')
glow=mat('Lamp','ffe1a3',.37,0,3.8)
glass=mat('Window','b8e3f7',.45,0,1.35)
frame=mat('Sage trim','54747b')
leaf=[mat('Leaves',c) for c in ('276650','46825a','799656','304e39','95ac61')]
books=[mat('Cloth cover',c) for c in ('dc794f','b2bdbe','394859','539085','d9b786','617c94','f5ebd6','875046')]
# Angled wall and panoramic window
ang=math.atan(.77)
p0=(0,7.15,0)
left,L=setline(p0,ang)
right,B=setline(p0,-ang)

# Cabinet and shelf details
def stack(pt,add,u,v,z,count=4):
    for j in range(count):
        w=R(.29,.48);h=R(.055,.105)
        add(u+R(-.024,.024),v,z+h*.5,w,.31,h,C(books),.013)
        add(u,v-.156,z+h*.5,w*.9,.008,h*.55,paper,.003)
        z+=h
def row(add,u,v,z,count):
    for i in range(count):
        w=R(.06,.14);h=R(.31,.52)
        add(u+w/2,v,z+h/2,w,.32,h,C(books))
        if i%2==0:add(u+w/2,v-.16,z+h*.71,w*.8,.012,.02,brass,.003)
        u+=w+.009
path=Path(__file__).with_name("foliage.py")
exec(compile(path.read_text(),str(path),"exec"))

style=os.getenv("COUNCIL_ROOM","oak")
vista=os.getenv("COUNCIL_VISTA","")
# Isolate geometric batches for the animated garden without rebatching the room.
def garden_pass(begin):
    if not vista:return
    garden.flush()
    if begin:
        garden.existing=set(sc.objects)
    else:
        for obj in set(sc.objects)-garden.existing:obj['outdoors']=True
if style=="oak":
    # Parquet
    box((0,0,-.165),(26,26,.26),walnut)
    floor=[mat('Planks',c1,grain=(c2,(1.8,6,1))) for c1,c2 in [('a87b58','bd9267'),('b58862','c99c71'),('b78556','d0a57b'),('b98356','c7976d')]]
    for j in range(32):
        v=j*.56-10
        for i in range(-4,4):
            box((i*3.55+(j%3)*1.18,v,-.04),(3.545,.556,.08),C(floor),.006)
    # Double border woven circular rug
    rug=mat('Woven indigo','506673',.92,grain=('6e8290',(59,71,1)))
    rug2=mat('Braid','a6b0a5',.88)
    cyl((0,0,.022),4.34,.044,rug,.02,n=160)
    for r,w,m in [(4.268,.012,rug2),(4.20,.008,rug2),(4.096,.015,slate),(3.98,.006,rug2),(2.18,.012,rug2)]:ring((0,0,.044),r,w,m)
    for i in range(128):
        a=2*pi*i/128
        box((4.145*cos(a),4.145*sin(a),.045),(.032,.009,.003),rug2,0,a+.36)
    B(7,.09,6.6,14,.18,13.2,plaster)
    B(6.8,-.055,.15,13.6,.105,.3,walnut)
    L(-6,.07,.53,12,.14,1.06,teal)
    L(-6,-.07,.12,12,.13,.24,walnut)
    L(-7,0,9.23,14,.12,8.35,teal)
    L(-.39,0,3.25,.78,.21,6.5,teal)
    L(-12.15,0,3.25,5.8,.21,6.5,teal)
    L(-4.98,0,1.03,8.75,.54,.11,oak,.037)
    sky=L(-4.97,.38,3.3,8.75,.03,4.76,glass)
    sky.visible_shadow=False
    for i in range(16):
        x=-(i*.52+1)
        h=R(.3,1.55)
        ob=L(x,.26,1+h*.5,.48,.06,h,mat('Distant towers',C(('a1c9d2','c4e0df','89b4c6')),.56,0,.92))
        ob.visible_shadow=False
        for n in range(int(h/.27)):
            for t in [-.11,.11]:
                z=L(x+t,.207,1.12+n*.26,.10,.018,.13,glass,.0);z.visible_shadow=False
    for i in range(6):
        L(-.75-i*1.72,-.01,3.18,.085,.135,4.22,bone)
        L(-.75-i*1.72,-.075,3.18,.021,.024,4.20,frame)
    for h in (1.14,2.05,4.79):L(-5,0,h,8.7,.14,.08,bone)
    for x in [-.8,-9.3]:
        for j in range(6):
            X=x+(-1 if x> -2 else 1)*j*.09
            cyl(left(X,-.09-(j%2)*.07,3.0),.087,4.06,plaster,.02,n=18)
    # Slatted wood and floating shelves at the right
    B(8.7,-.05,5,7.4,.15,10,walnut)
    for i in range(70): B(5.03+i*.105,-.145,5,.072,.118,10,tan,.013)
    B(5.59,-.34,.64,7.65,.67,1.04,walnut,.04)
    B(5.59,-.34,1.19,7.8,.74,.1,oak,.035)
    for i in range(8):
        u=2.255+i*.954
        B(u,-.698,.65,.933,.06,.995,tan,.023)
        B(u,-.76,.94,.18,.072,.035,brass)
    for u in [2.4,8.78]:
        for v in [-.56,-.11]:cyl(right(u,v,.075),.06,.15,iron)
    for z in [2.06,3.02,3.99]:
        B(7.5,-.37,z,4.97,.56,.11,oak,.023)
        B(7.5,-.57,z-.065,4.67,.04,.021,glow)
        for u in [5.4,9.3]:B(u,-.33,z-.11,.048,.43,.09,brass)
    for j in range(3):
        z=2.115+j*.96
        row(B,5.31,-.42,z,6+j);stack(right,B,6.51,-.4,z,4)
        row(B,7.28,-.38,z,9)
        plant(*right(8.9,-.4,z),.51,jade)
        ball(right(6.98,-.4,z+.18),(.135,.135,.19),C((bone,jade,ochre)))
    stack(right,B,6.3,-.4,1.24,4)
    row(B,7.46,-.42,1.24,8)
    plant(*right(4.31,-.40,1.24),.83,jade)
    plant(*right(8.92,-.42,1.24),.62,bone)
    # A framed modern print in relief
    B(3.35,-.056,2.72,2.26,.105,1.95,walnut,.04)
    B(3.35,-.124,2.72,2.13,.052,1.82,paper)
    B(3.35,-.156,2.72,1.83,.026,1.54,mist)
    def disc(pt,r,m):
        o=cyl(pt,r,.03,m,.003)
        o.rotation_euler=(pi*.5,0,-ang)
    disc(right(3.02,-.18,2.96),.285,ochre)
    for i in range(3):
        verts=[]
        for j in range(28):
            t=j/27;verts.append(right(2.435+t*1.83,-.2-i*.015,2.64-.19*i+.14*cos(7*t+2*i)+.055*sin(6*t)))
        verts.extend([right(4.265,-.2-i*.015,1.95),right(2.435,-.2-i*.015,1.95)])
        mesh=b.data.meshes.new('Paper cut');mesh.from_pydata(verts,[],[list(range(len(verts)))])
        ob=b.data.objects.new("Ridge",mesh);sc.collection.objects.link(ob);ob.data.materials.append([jade,teal,slate][i])
    # Plants and lighting
    plant(-4.65,1.87,0,1.36,bone,True)
    plant(4.81,1.06,0,1.24,jade,True)
    plant(-5.78,-3.15,0,1.55,teal,True)
    plant(6.36,-4.0,0,1.75,walnut,True)
    for x in (-7.92,-6.86,-3.36):
        plant(*left(x,-.06,1.09),.43,C((bone,tile,ochre)))
    # Warm brass reading lamp
    xx,yy,zz=right(2.52,-.37,1.24)
    cyl((xx,yy,zz+.035),.205,.07,brass)
    cyl((xx,yy,zz+.33),.024,.55,brass)
    cyl((xx,yy,zz+.63),.29,.34,glow,.012,.186)
    lamp((xx,yy-.12,zz+.47),(0,0,0),17,.24,'ffbe76','POINT')
    # Daylight and soft key
    lamp((-4,3.65,4.35),(1,-1,.4),535,4.45,'d8edff')
    lamp((1,-3,8.4),(0,0,1.2),710,7.1,'ffedd7')
    lamp((-7.6,6.9,6.4),(0,0,0),3.1,5.75,'ffe6c1','SUN')
    lamp((6,-2,5.2),(1,3,1),170,4.3,'ffe6c8')
else:
    path=Path(__file__).with_name("interiors.py")
    exec(compile(path.read_text(),str(path),"exec"))

path=Path(__file__).with_name("finishings.py")
exec(compile(path.read_text(),str(path),"exec"))
garden.flush()
# Every interior shares a bare top and its live depth mask. Slots exist only at run time.
path=Path(__file__).with_name("table.py")
exec(compile(path.read_text(),str(path),"exec"))
sc.render.image_settings.file_format='JPEG'
sc.render.image_settings.quality=96
sc.render.filepath=os.environ.get('COUNCIL_IMAGE',str(Path.cwd()/'Resources'/'Rooms'/(style+'.jpg')))
if vista:
    path=Path(__file__).with_name("vista.py")
    exec(compile(path.read_text(),str(path),"exec"))
b.ops.render.render(write_still=True)
