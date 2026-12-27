"""Observatory-specific details. A geodesic-looking, relief-shaded lunar mesh."""
from mathutils import noise as sky_noise
def moon(cx,cz,rad):
    rnd=random.Random(938)
    # Model the visible hemisphere with a sloping light and multi-scale depressions.
    # Projection is kept orthographic to match the room camera and the distant planet.
    n=192
    pits=[(-.57,.18,.165),(-.27,-.42,.155),(.18,.57,.13),(-.14,.32,.25),(-.65,-.27,.14),(.32,-.53,.1)]
    for i in range(132):
        u=rnd.uniform(-1,1);v=rnd.uniform(-1,1)
        if u*u+v*v<.90:pits.append((u,v,.014+.08*rnd.random()**3))
    marks=[0.]*(n*n)
    for x,z,r in pits:
        for i in range(max(0,int(n*.5*(1+x-1.42*r))),min(n,int(n*.5*(1+x+1.42*r))+1)):
            for j in range(max(0,int(n*.5*(1+z-1.42*r))),min(n,int(n*.5*(1+z+1.42*r))+1)):
                d=math.hypot(i*2/(n-1)-1-x,j*2/(n-1)-1-z)/r
                if d<1.46:marks[i+j*n]+=r*(.155*math.exp(-((d-.89)/.158)**2)-.208*math.exp(-(d/.62)**2))
    pts=[];col=[];faces=[]
    for j in range(n):
        for i in range(n):
            u,v=i*2/(n-1)-1,j*2/(n-1)-1
            r=math.hypot(u,v)
            d=math.sqrt(max(0,1-r*r))
            x,z=u/max(1.,r),v/max(1.,r)
            # Compress the radial depth at astronomical distance.
            dep=-.115-d*.076
            pts.append(front(cx+rad*x,dep,cz+rad*z/cos(elev)-dep*math.tan(elev)))
            k=i+j*n
            a=sky_noise.fractal(Vector((4*x+1.24,4*v-5.22,4*d-7.3)),.96,2.1,5)
            t=sky_noise.fractal(Vector((1.85*x+3.1,1.85*v+22,1.85*d+2.2)),.94,2.1,4)
            slope=((marks[min(n*n-1,k+1)]-marks[max(k-1,0)])*.81+(marks[min(n*n-1,k+n)]-marks[max(0,k-n)])*.61)*n*.25
            incidence=-.78*x+.47*z+.21*d+min(.46,max(-.46,slope))*d+.124*a
            key=max(.0,incidence)**.64
            gray=max(.13,.62+.31*a+.29*t-.29*max(0,min(1,t*3+.4)))
            glow=(1.-d)**3
            col.append((.010+gray*key*1.35+.038*glow,.017+gray*key*1.45+.057*glow,.059+gray*key*1.79+.15*glow,1.))
            if i and j and r<1.021:faces.append((k-1-n,k-n,k,k-1))
    o=meshobj("Lunar disc",pts,faces)
    o.visible_shadow=False
    a=o.data.color_attributes.new(name='Sunlight',type='FLOAT_COLOR',domain='POINT')
    a.data.foreach_set("color",[v for c in col for v in c])
    m=signal("Lunar regolith","ffffff",1.08)
    nd=m.node_tree.nodes;attr=nd.new('ShaderNodeVertexColor');attr.layer_name="Sunlight"
    m.node_tree.links.new(attr.outputs[0],next(f for f in nd if f.type=='EMISSION').inputs[0])
    o.data.materials.append(m)
moon(3.41,1.63,.546)

# Service hatches with recessed board edges, lock points and phosphor strips.
chrome=mat('Gunmetal','6c799d',.29,.71)
satin=mat('Pearl chassis','889ebc',.41,.2)
amber=mat('Marker','f7aa39',.29,0,2.7)
for side in [-1,1]:
    W,P=setline((side*5.87,4.76,0),-side*1.04)
    for j in range(6):
        u=side*(.79+j*1.6)
        P(u,-.585,2.89,.24,.062,3.55,dark,.034)
        P(u,-.63,2.89,.104,.032,3.21,led if not j%2 else lilac,.014)
        for k in (-1,1):
            P(u+k*.47,-.572,2.916,.041,.018,3.245,satin,.008)
            for h in (1.04,1.56,2,2.83,3.97):
                q=W(u+.5*k,-.589,h)
                rod(W(u+.5*k,-.565,h),q,.029,steel)
        P(u,-.587,1.819,.46,.057,.237,trim,.022)
        P(u,-.619,1.819,.38,.023,.174,chrome,.012)
        for k in range(3):P(u-.103+k*.103,-.634,1.819,.058,.015,.077,amber if k==1 else brass,.005)
        for k in range(4):P(u+.27,-.591,.947+.054*k,.283,.021,.022,dark,.004)
        P(u-.25,-.593,1.017,.206,.03,.13,steel,.016)
    for k in range(6):
        x=side*(.52+k*.953)
        box((x,4.683,.148),(.916,.082,.177),steel,.021)
        box((x,4.594,.473),(.816,.107,.081),chrome,.016)
        for a in range(10):box((x+(a-4.5)*.064,4.636,.159),(.034,.012,.08),trim,.004)
        for a in (-1,1):box((x+a*.371,4.62,.16),(.055,.014,.028),led,.005)
    for x in (2.12,5.13):
        for z in (.85,1.85,2.85,3.85):
            px=side*(x+(z-.54)*1.12/4.06)
            box((px,4.816,z),(.249,.102,.127),steel,.024).rotation_euler.y=side*.268
            box((px,4.756,z),(.13,.020,.023),brass,.005).rotation_euler.y=side*.268
    # A recessed luminous guide in the deck, outside the seating area.
    for j in range(11):
        t=side*(.173+j*.244)
        def panel(a,d,z):return (sin(a)*d,cos(a)*d,z)
        if j>1:
            for w,h,m in [(.21,.17,trim),(.17,.088,steel),(.122,.023,brass if j%3 else lilac)]:
                box(panel(t,4.482,.007),(.2+1.6*w,h,.008 if m==trim else .012),m,.004,-t)
            for k in (-1,1):cyl(panel(t+k*.079,4.532,.01),.019,.011,chrome,0,n=12)
        for n in range(6):
            a=t-.091+.036*n
            box(panel(a,3.753,.046),(.044,.109,.006),chrome if n%4 else satin,0,-a)
    # Rim illumination on the deck edge.
    lamp((side*1.269,-.51,.64),(side*1.72,-.74,.01),11,.53,'46bdff','POINT')
for d in (4.791,4.86,5.81,5.91,7.36):
    ring((0,0,-.013),d,.014,steel if d in (4.86,5.91) else trim)

# A luminous ribbon of distant stars in the viewport.
rng=random.Random(1155)
materials=[signal('Point','a8ceff',.4),signal('Point','e7ecff',1.8),signal('Point','9cacf5',.89)]
for lum in materials:
    verts=[];faces=[]
    for k in range(440):
        x=rng.uniform(-7,7);z=rng.gauss(3.15+.325*x,.44)
        if z<.58 or z>5.04:continue
        r=.002+rng.random()*.006
        j=len(verts)
        for dx,dz in ((-r,-r),(r,-r),(r,r),(-r,r)):
            verts.append(front(x+dx,.013,z+dz))
        faces.append((j,j+1,j+2,j+3))
    field=meshobj("Distant stars",verts,faces);field.visible_shadow=False
    field.data.materials.append(lum)
