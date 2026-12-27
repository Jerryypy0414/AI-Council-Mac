"""Instanced foliage geometry for the plantings, pottery and reliefs."""
class Garden:
    def __init__(self):self.meshes={}
    def surface(self,points,faces,m):
        pts,fs=self.meshes.setdefault(m,([],[]))
        offset=len(pts)
        pts.extend(points)
        fs.extend([tuple(offset+i for i in f) for f in faces])
    def fan(self,pts,m):self.surface(pts,[list(range(len(pts)))],m)
    def sprig(self,p,q,r,m,r1=None,sides=6):
        p,q=Vector(p),Vector(q)
        d=(q-p).normalized()
        a=d.orthogonal().normalized()
        c=d.cross(a)
        if r1 is None:r1=.67*r
        edge=[cos(j*2*pi/sides)*a+sin(j*2*pi/sides)*c for j in range(sides)]
        self.surface([p+e*r for e in edge]+[q+e*r1 for e in edge],[(j,(j+1)%sides,(j+1)%sides+sides,j+sides) for j in range(sides)],m)
    def grain(self,p,d,m,n=6):
        x,y,z=p;dx,dy,dz=d
        pts=[(x+cos(i*2*pi/n)*dx,y+sin(i*2*pi/n)*dy,z) for i in range(n)]+[(x,y,z+dz),(x,y,z-dz)]
        self.surface(pts,[(i,(i+1)%n,n) for i in range(n)]+[((i+1)%n,i,n+1) for i in range(n)],m)
    def flush(self):
        for m,(pts,faces) in self.meshes.items():
            o=meshobj("Botanical detail",pts,faces)
            for f in o.data.polygons:f.use_smooth=True
            o.data.materials.append(m)
        self.meshes.clear()
garden=Garden()

greens=[mat('Leaves',c,.41,0,.014) for c in ('104b3a','32734c','54864d','335f33','9aaa5c','408560','296051','346938')]
veins=[mat('Pale veins',c,.52) for c in ('82a36d','7a9447','a9b654','548860')]
stalk=mat("Leaf stalk","547440",.64)
loam=mat('Loam','442d20',.9,0,0,('654632',(8,9,5)))
stones=[mat('Aggregate',c,.64) for c in ('9f8061','5c4531','ae9278','5a3f2a')]
def sprout(origin,az,incline,length,width,paint,roll,droop=.6,detail=True,split=False):
    """Curved lamina, central rib, asymmetrical edges, side veins and a twisted tip."""
    start=Vector(origin)
    U=Vector((cos(az),sin(az),0));V=Vector((-sin(az),cos(az),0));Z=Vector((0,0,1))
    segments=14 if detail else 5
    def pos(t,w):
        curve=incline+t*droop*.48
        normal=Z*sin(curve)-U*cos(curve)
        twist=roll+.35*t
        center=start+(U*sin(curve)+Z*cos(curve))*t*length
        chord=V*cos(twist)+normal*sin(twist)
        breadth=max(0,sin(pi*t**.94))**(.71 if detail else .83)
        taper=1-.31*t if detail else 1-.27*t
        edge=(.92+.075*cos(18*t+w*2.7)) if abs(w)>.92 else 1
        if split and abs(w)>.95 and (round(t*segments)+(2 if w<0 else 0))%4==0 and .17<t<.87:edge*=.33
        W=width*breadth*taper*edge
        lift=normal*W*(.31*w*w-.045*abs(w))
        return center+chord*W*w+lift
    coords=[-1,-.57,0,.57,1] if detail else [-1,0,1]
    pts=[pos(i/segments,w) for i in range(segments+1) for w in coords]
    n=len(coords)
    garden.surface(pts,[(j,j+n,j+n+1,j+1) for j in range(segments*n) if j%n<n-1],paint)
    if not detail:return
    white=veins[int(az*13)%len(veins)]
    for i in range(segments-1):
        garden.sprig(pts[i*n+2],pts[(i+1)*n+2],.013*length*(1.-.86*i/segments),white,sides=4)
    for k in range(2,12,2):
        t=k/16.
        for sign in (-1,1):
            garden.sprig(pos(t,0),pos(t+.12,sign*.59),.0025*length,white,sides=3)

def plant(x,y,z,s=1,m=bone,large=False):
    rng=random.Random(round((x*74+y*37+z*13)*101))
    rand=rng.uniform
    # Hollow, turned pots. Add visible thickness, a foot, porous soil and small stones.
    dims=[(0,.224),(.022,.262),(.06,.274),(.475,.331),(.487,.35),(.528,.352),(.555,.343),(.556,.31),(.478,.306),(.371,.293)]
    profile((x,y,z),[(h*s,r*s) for h,r in dims],m,64,.009*s)
    ring((x,y,z+.064*s),.277*s,.011*s,m)
    ring((x,y,z+.482*s),.339*s,.006*s,brass if large else m)
    cyl((x,y,z+.487*s),.312*s,.013*s,loam,.005*s,n=48)
    if large:
        for i in range(36):
            a=rand(0,6.28);r=rand(.09,.284)*s;w=rand(.009,.028)*s
            garden.grain((x+cos(a)*r,y+sin(a)*r,z+.493*s),(w,w*.7,w*.6),rng.choice(stones))
    count=30 if large else 16
    kind=int(abs(x*1.63+y*3.1))%3
    for i in range(count):
        a=i*2.399963+rand(-.18,.18)
        t=(i+1)/count
        al=.08+1.24*(t**.9)+rand(-.19,.15)
        if large:
            length=rand(.52,.96)*s*(1.07-.225*t)
            spread=rand(.135,.234) if kind==0 else rand(.18,.31) if kind==1 else rand(.101,.19)
            height=(1.68-1.11*t+rand(-.27,.13))*s
            radial=(.086+.37*t+rand(-.16,.093))*s
        else:
            length=rand(.29,.64)*s
            height=(.38-.22*t+rand(-.085,.05))*s
            radial=(.055+.16*t+rand(-.02,.04))*s
            spread=.29
        origin=Vector((x+.087*s*cos(a),y+.087*s*sin(a),z+.467*s))
        mid=Vector((x+radial*.37*cos(a),y+radial*.37*sin(a),z+height*.58+.46*s))
        start=Vector((x+radial*cos(a),y+radial*sin(a),z+height+.473*s))
        garden.sprig(origin,mid,.014*s,greens[2],.012*s)
        garden.sprig(mid,start,.013*s,stalk,.008*s)
        color=rng.choice(greens[:5] if i%2 else greens[2:])
        sprout(start,a,al,length,length*spread,color,rand(-.7,.32),rand(.52,1.21),large or s>.5,large and kind==1 and i%3==0)
        if large and i%3==0:
            sprout(mid,a-.37,al+.32,.37*s,.101*s,greens[i%5],.15,.42,False)

def orchard(x,y,z,s,bark,foliage,seed=1,flowers=False,season="",snow=None):
    rng=random.Random(seed)
    rand=rng.uniform
    O=Vector((x,y,z));Z=Vector((0,0,1))
    def U(t):return Vector((cos(t),sin(t),0))
    def trunk(p,q,r1,r2):
        mid=p.lerp(q,.47)+U(rand(0,6.28))*r1*1.21
        garden.sprig(p,mid,r1,bark,r1*.78,10)
        garden.sprig(mid,q,r1*.79,bark,r2,9)
        if season=='winter':
            cap=Z*(.009+r1*.76)
            garden.sprig(p+cap,mid+cap,.003+r1*.37,snow,.006+r1*.44,7)
            garden.sprig(mid+cap,q+Z*(r2+.005),.005+r1*.47,snow,.002+r2*.59,7)
    first=O+Vector((.12,.025,.66))*s
    fork=O+Vector((-.093,.091,1.054))*s
    trunk(O-Z*.093*s,first,.106*s,.079*s)
    trunk(first,fork,.083*s,.063*s)
    for k in range(9):
        az=seed+k*2.399
        joint=fork+(U(az)*rand(.237,.54)+Z*(.083+.083*k))*s
        trunk(fork if k>2 else first,joint,.049*s,.021*s)
        for j in range(3):
            a=az+(j-1)*.92+rand(-.3,.3)
            tip=joint+(U(a)*rand(.16,.42)+Z*rand(.14,.46))*s
            trunk(joint,tip,.023*s,.009*s)
            for m in range(5):
                theta=a+2.4*m
                q=tip+(U(theta)*rand(.115,.36)+Z*rand(-.105,.305))*s
                garden.sprig(tip,q,.009*s,bark,.003*s)
                for t in range(12 if flowers else 19):
                    b=theta+t*2.4
                    h=rand(.43,1.93)
                    pos=q+(U(b)*rand(.02,.24)+Z*rand(-.152,.174))*s
                    if t%2==0:garden.sprig(q,pos,.0029*s,bark,.0013*s,4)
                    if flowers and season in ('summer','autumn','winter'):
                        # Draw the same five random indices as the spring flowers so
                        # the fork positions stay fixed through all four seasons.
                        colors=[rng.choice(foliage) for _ in range(5)]
                        if season=='winter':
                            if t==0 and (k+j+m)%3!=0:
                                garden.sprig(tip+Z*.013,q+Z*.008,.008,snow,.004,5)
                                garden.grain(tip.lerp(q,.42)+Z*.026,(.095,.078,.045),snow,7)
                            if t==0 or (t==6 and m%2):
                                garden.grain(q.lerp(pos,.41)+Z*.021,(.069,.047,.034),snow,7)
                        elif season=='summer' or (k+j+t+m)%4!=0:
                            ln=(.121+.076*(.5+.5*cos(b*7)))*s
                            sprout(pos,b,h+.11,ln,ln*(.23+.07*sin(b)),colors[0],.65*sin(3*b),.84,False)
                            if season=='summer':
                                sprout(pos,b+.94,h+.39,ln*.92,ln*.27,colors[2],.42,.81,False)
                    elif flowers:
                        for f in range(5):
                            direction=U(1.256*f+b)
                            petal=direction*.032*s
                            tangent=U(1.256*f+b+pi*.5)*.021*s
                            garden.fan([pos,pos+petal*.61+tangent,pos+petal*1.33+tangent*.29+Z*.019*s,pos+petal*1.33-tangent*.28+Z*.02*s,pos+petal*.61-tangent],rng.choice(foliage))
                        if t%2:garden.grain(pos,(.012*s,.012*s,.023*s),ochre,4)
                        else:sprout(pos,b,h,.11*s,.028*s,greens[2],.21,.56,False)
                    else:
                        length=rand(.115,.33)*s
                        sprout(pos,b,h,length,length*rand(.115,.305),rng.choice(foliage),rand(-.78,.53),.73,False)
                if style=='riviera' and (k+j+m*3)%10==0 and q.y<y+.44:
                    ball(q,(.074*s,.073*s,.092*s),goldoil,(.26,.4,a))


def creeper(anchor,length,seed=77,s=1,colors=None):
    rng=random.Random(seed);rand=rng.uniform
    q=Vector(anchor)
    steps=max(5,int(length/(.065*s)))
    for i in range(steps):
        p=q
        q=p+Vector((rand(-.03,.03)*s,rand(-.028,.01)*s,-length/steps))
        garden.sprig(p,q,.006*s,stalk,.006*s)
        a=i*2.39+seed*.04
        sprout(q,a,rand(1.09,2.24),s*rand(.1,.21),s*rand(.05,.088),rng.choice(greens),rand(-.71,.66),.57,False)
        if colors and i%2==0:
            for j in range(7):
                t=a+j*2.4
                v=q+Vector((rand(-.11,.11),rand(-.135,-.051),rand(-.103,.091)))*s
                for h in range(3):
                    a=t+h*2.1
                    u=Vector((cos(a),sin(a),.22))*.06*s
                    d=Vector((-sin(a),cos(a),.67))*.05*s
                    garden.fan([v,v+u*.36+d*.77,v+u+d*.53,v+1.26*u,v+u*.66-d*.9],rng.choice(colors))
                garden.grain(v,(s*.014,s*.014,s*.014),ochre,4)

def patterned_vase(x,y,z,s,glaze,paint):
    steps=[(0,.162),(.042,.169),(.063,.151),(.135,.207),(.23,.253),(.36,.279),(.48,.255),(.56,.19),(.642,.108),(.685,.095),(.74,.096),(.763,.121),(.79,.124),(.809,.108),(.807,.079),(.72,.076),(.64,.082),(.56,.149)]
    profile((x,y,z),[(h*s,r*s) for h,r in steps],glaze,62,.006*s)
    for h,r in [(.063,.151),(.25,.257),(.274,.262),(.46,.26),(.495,.246),(.68,.098),(.79,.125)]:
        ring((x,y,z+h*s),r*s,.005*s,paint)
    for k in range(32):
        a=k*pi/16
        garden.fan([(x+r*s*cos(a+u),y+r*s*sin(a+u),z+h*s) for u,h,r in [(0,.45,.268),(.078,.36,.282),(0,.282,.267),(-.078,.36,.282)]],paint)

def mossbank(point,u,v,z,s,m):
    rng=random.Random(int(9000*abs(u)))
    center=Vector(point(u,v,z))
    ball(center,(.31*s,.25*s,.164*s),m)
    for k in range(58):
        a=k*2.4
        p=center+Vector((.296*cos(a),.232*sin(a),rng.random()*.082))*s
        sprout(p,a,.1+rng.random()*.9,s*rng.uniform(.093,.27),s*rng.uniform(.024,.043),rng.choice(greens),.15,.84,False)
