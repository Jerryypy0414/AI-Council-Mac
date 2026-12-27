"""Architecture and furnishings for the other five interiors.
Executed inside room.py, with the same lens, seat radius and desk dimensions.
"""
def world(c,power):
    sky=next(n for n in sc.world.node_tree.nodes if n.type=='BACKGROUND')
    sky.inputs[0].default_value=rgb(c)
    sky.inputs[1].default_value=power

def plane(pts,m,name="Inlay",shadow=True):
    mesh=b.data.meshes.new(name)
    mesh.from_pydata(pts,[],[list(range(len(pts)))])
    ob=b.data.objects.new(name,mesh);sc.collection.objects.link(ob)
    ob.data.materials.append(m);ob.visible_shadow=shadow
    return ob

def mural(pt,u,v,z,r,m):
    return plane([pt(u+r*cos(i*pi/42),v,z+r*sin(i*pi/42)) for i in range(84)],m,"Roundel",False)

def signal(name,col,w):
    m=mat(name,col)
    nd=m.node_tree.nodes
    emitter=nd.new('ShaderNodeEmission')
    emitter.inputs[0].default_value=rgb(col);emitter.inputs[1].default_value=w
    m.node_tree.links.new(emitter.outputs[0],next(n for n in nd if n.type=='OUTPUT_MATERIAL').inputs[0])
    try:m.cycles.emission_sampling='NONE'
    except:pass
    return m

def gradient(name,colors,level=1):
    m=signal(name,colors[0][1],level)
    nd=m.node_tree.nodes;link=m.node_tree.links.new
    tc=nd.new('ShaderNodeTexCoord');sep=nd.new('ShaderNodeSeparateXYZ')
    ramp=nd.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements.remove(ramp.color_ramp.elements[1])
    for i,(k,c) in enumerate(colors):
        elem=ramp.color_ramp.elements.new(k) if i else ramp.color_ramp.elements[0]
        elem.position=k;elem.color=rgb(c)
    link(tc.outputs['Generated'],sep.inputs[0]);link(sep.outputs['Z'],ramp.inputs[0])
    link(ramp.outputs[0],next(n for n in nd if n.type=='EMISSION').inputs[0])
    return m

def back(pt,l,r,v,z0,z1,m):
    return plane([pt(l,v,z0),pt(r,v,z0),pt(r,v,z1),pt(l,v,z1)],m,"Backdrop",False)

def ridge(pt,l,r,v,base,span,shift,m,bottom=0,rough=.05):
    pts=[pt(l,v,bottom),pt(r,v,bottom)]
    for j in range(65):
        t=1-j/64
        pts.append(pt(l+t*(r-l),v,base+span*(.61*sin(t*9+shift)+.3*cos(t*19+shift*1.6)+.14*sin(t*34+1.6)+R(-rough,rough))))
    return plane(pts,m,'Horizon',False)

def woodfloor(pairs,w=.5,l=3.45):
    box((0,0,-.17),(26,26,.26),iron)
    mats=[mat('Boards',a,.47,0,0,(b,(1.6,7,1))) for a,b in pairs]
    for j in range(round(22/w)):
        y=j*w-10.3
        for i in range(-4,4):
            box((i*l+(j%3)*l/3,y,-.041),(l-.007,w-.007,.082),C(mats),.007)

def carpet(a,b,stitch,r=4.37,bands=(.08,.14,.27,.39)):
    rug=mat('Handwoven rug',a,.87,0,0,(b,(80,83,1)))
    cyl((0,0,.022),r,.044,rug,.018,n=176)
    for i,k in enumerate(bands):
        ring((0,0,.044),r-k,.009 if i%2 else .015,stitch)
    return rug

def vase(p,s,m):
    x,y,z=p
    cyl((x,y,z+.13*s),.153*s,.26*s,m,.035*s,.207*s)
    cyl((x,y,z+.354*s),.206*s,.19*s,m,.024*s,.087*s)
    cyl((x,y,z+.484*s),.087*s,.12*s,m,.018*s,.098*s)
    cyl((x,y,z+.546*s),.067*s,.006*s,slate,0)

branches=orchard

def globe(x,y,z,s=1,tone='ffad66',post=brass):
    foot=.25*s
    cyl((x,y,.046),foot,.09,post)
    rod((x,y,.047),(x,y,z),s*.022,post)
    cyl((x,y,z-s*.21),s*.108,.19*s,post)
    ball((x,y,z),(.315*s,)*3,mat('Opal glass',tone,.28,0,7.8))
    lamp((x,y-.08,z+.04),(0,0,0),61*s,.43*s,tone,'POINT')

def lightwash(color,key,fill,backlight=None):
    world(color,.43)
    lamp((-4.55,2.4,4.77),(.85,-1,.3),key,4.32,color)
    lamp((.35,-3,8.35),(0,0,1.2),fill,6.9,'fff2e1')
    if backlight:lamp((6,-2,4.9),(1,3,1),145,4.5,backlight)

def paperlamp(x,y,s):
    leg=mat('Lantern trim','643822')
    for dx in [-.223,.223]:
        for dy in [-.223,.223]:
            box((x+s*dx,y+s*dy,.443*s),(.035*s,.035*s,.89*s),leg,.006)
    for h in (.145,.87):box((x,y,h*s),(.51*s,.51*s,.05*s),leg,.006)
    box((x,y,.502*s),(.438*s,.438*s,.7*s),mat('Soft paper','ffb863',.5,0,5),.016)
    for i in range(3):
        box((x,y,(.27+.119*i)*s),(.451*s,.451*s,.012*s),leg,.005)
    lamp((x,y-.14,.51*s),(0,0,0),19*s,.41*s,'ffab53','POINT')

if style=='sakura':
    # Cypress alcove, translucent shoji and inset window onto a spring garden.
    bark=mat('Bark','512f2d',.79)
    rail=mat('Cypress','693724',grain=('905238',(2,1.7,13)))
    pale=mat('Rice paper','fff2cb',.72,0,.64)
    wall=mat('Clay plaster','dbc9ad',grain=('e9dbbd',(26,30,29)))
    beam=mat('Tea wood','482d25',grain=('683626',(2,2,9)))
    top=mat('Smoked chestnut','542723',.4,0,0,('9f5040',(1.3,25,2)))
    walnut=beam
    brass=mat('Patinated bronze','c9a163',.36,.58)
    reed=mat('Rush binding','51543c')
    mats=[mat('Tatami',c,.84,0,0,('e4d5a5',(1,148,1))) for c in ('aba473','bdac7f','bcb77f')]
    box((0,0,-.11),(25,23,.19),reed)
    for i in range(-3,4):
        for j in range(-6,6):
            x=i*3.49+.43;y=j*1.745+.57
            box((x,y,-.035),(3.477,1.74,.07),C(mats),.01)
            for k in (-1,1):box((x,y+.844*k,.001),(3.469,.056,.008),reed,.003)
    carpet('c6ab7d','edd6ac',beam,4.22,(.035,.10,.176))
    # Window view is built in layers so the far ridge sits above the garden.
    back(left,-13,0,.51,0,8,gradient("Dawn",[(0,'a1bba4'),(.34,'ffddb1'),(.74,'ffd2c9'),(1,'dccdd4')],1.45))
    ridge(left,-13,.05,.445,2.21,.88,2,signal('Hills','9ab3a4',1.14))
    ridge(left,-13,.05,.40,1.49,.62,5.6,signal('Foothills','6b9477',1))
    L(-6,.07,.29,12,.14,.58,beam)
    L(-6,-.12,.62,12,.48,.12,rail)
    L(-6,.05,7.22,12,.18,5.64,wall)
    L(-6,-.06,4.4,12,.18,.21,beam)
    for x in [-10.2,-4.24,-2.14,-.07]:
        L(x,-.11,2.37,.17,.22,4.02,beam)
    for u in (-11.26,-3.19,-1.09):
        L(u,-.04,2.52,1.98,.067,3.69,pale)
        for i in range(1,6):L(u-1+i/3,-.094,2.515,.03,.051,3.72,rail,.003)
        for i in range(1,9):L(u,-.103,.65+i*.42,2.0,.048,.03,rail,.004)
        L(u,-.11,.835,2,.079,.309,rail)
    garden_pass(True)
    blossom=[mat('Cherry blossom',c,.65,0,.11) for c in ('ffc8d2','ffadb9','e6899a','fff1ea','fcabbe')]
    moss=[mat('Moss',c) for c in ('83a360','a5b369','597142','3c583e')]
    for i in range(16):
        x=-9.92+i*.365
        ball(left(x,.04,.79),(.34,.18,R(.15,.43)),C(moss))
    if vista:
        snow=mat('Frost','e1f4ff',.74,0,.24)
        shades={'summer':['56a452','91cc54','0c6b4e','23834e','b6ce57'],
                'autumn':['db3512','fe5c0a','f69311','ffbd26','a82d17']}
        crown=[mat('Cherry leaves',c,.74,0,.098) for c in shades[vista]] if vista in shades else blossom
        branches(*left(-6.66,-.18,.72),1.31,bark,crown,4,True,vista,snow)
    else:branches(*left(-6.86,-.18,.72),1.16,bark,blossom,4,True)
    # A few petals caught in the breeze, all beyond the sill.
    for i in range(32):
        u=R(-9.45,-4.59)
        pt=left(u,-.28,R(1.05,3.54));paint=C(blossom);turn=(R(-.7,.62),R(-1,1),ang)
        if not vista:ball(pt,(.041,.02,.065),paint,turn)
    garden_pass(False)
    # A tea alcove with a hanging print, a low timber platform and an ikebana pot.
    B(6,.12,5,12,.24,10,wall)
    B(6,-.18,.18,12,.51,.36,beam)
    B(6.7,-.40,.376,6.0,.98,.12,rail)
    for u in (.12,3.76,9.58,11.38):B(u,-.11,4,.21,.23,8,beam)
    for u in (1.01,2.82,10.48):
        B(u,-.04,2.47,1.72,.085,4.24,pale)
        for i in range(1,5):B(u-.86+i*.344,-.098,2.47,.034,.04,4.17,rail,.004)
        for i in range(1,11):B(u,-.112,.36+i*.38,1.77,.04,.034,rail,.005)
        B(u,-.128,.598,1.74,.045,.477,rail)
    B(1.905,-.11,2.42,.09,.18,4.22,beam)
    B(6.71,-.1,4.23,5.8,.18,.18,beam)
    B(6.53,-.075,2.33,1.78,.086,2.91,slate)
    B(6.53,-.13,2.33,1.49,.03,2.41,paper)
    for z in (.86,3.8):B(6.53,-.132,z,1.96,.14,.083,rail)
    mural(right,6.67,-.17,2.587,.342,mat('Vermilion','d06346'))
    for i,c in enumerate(('96b5a4','51847c','214e4e')):
        ridge(right,5.79,7.27,-.18-i*.013,2.12-.271*i,.22,3.2+i,mat('Ink',c),1.13)
    vase(right(7.92,-.55,.441),1.35,teal)
    for i in range(6):
        end=right(7.92+R(-.68,.7),-.54+R(-.16,.11),R(1.81,2.53))
        rod(right(7.92,-.55,1.08),end,.014,bark)
        ball(end,(.15,.095,.135),C(blossom))
    # Low, asymmetrically placed details, always outside the seating radius.
    plant(*right(4.66,-.56,.441),.91,slate)
    paperlamp(3.90,2.52,1.37)
    paperlamp(-4.02,2.18,1.28)
    plant(-5.41,-2.42,0,1.34,teal,True)
    cyl((5.38,-2.62,.21),.52,.38,slate,.066,.58)
    cyl((5.38,-2.62,.39),.515,.025,moss[2])
    branches(5.38,-2.62,.39,.87,bark,moss,8)
    lightwash('ffe5c0',469,462,'ffd39c')
    lamp((-7.4,6.72,5.8),(0,0,0),2.76,5.3,'ffd19b','SUN')
    lamp((5.48,1.6,3.02),right(6.42,-.01,1.59),89,2.2,'ffc477')


elif style=='riviera':
    stucco=mat('Limewashed plaster','fff3db',.85,0,0,('fffcf0',(19,20,19)))
    skywhite=mat('Shell','fff3d4',.43)
    limestone=mat('Limestone','eed3b1',.75)
    lapis=mat('Cobalt glaze','1852a0',.26)
    aqua=mat('Aqua glaze','499db2',.21)
    goldoil=mat('Lemon','ffb613',.42,0,.06)
    top=mat('Travertine','d9c2a2',.45,0,0,('fff2da',(4,7,3)))
    walnut=mat('Table base','b0835b',grain=('daaf86',(2,1.3,18)))
    brass=mat('Brushed bronze','c18546',.34,.55)
    tiles=[mat('Aged tile',c,.78,0,0,('f2b285',(2.5,2.4,1))) for c in ('bd7656','b36345','c68266','e09a70','c27753')]
    box((0,0,-.126),(26,26,.22),limestone)
    for i in range(-10,11):
        for j in range(-10,10):
            box((i*1.12,j*1.12,-.034),(1.095,1.095,.068),C(tiles),.012)
    carpet('3e8392','81bfc2',skywhite,4.38,(.06,.12,.19,.4,.455))
    for k in range(84):
        t=2*pi*k/84
        for sign in (-1,1):
            box((4.085*cos(t+.007*sign),4.085*sin(t+.007*sign),.046),(.134,.026,.004),skywhite,0,t-sign*.59)
    # Panoramic ocean. Compensate for the tilt of the colonnade so distant water stays level.
    horizon_z=lambda u:2.08-.444*(u+6.6)
    def horizon(u,v,z):return left(u,v,horizon_z(u)+z)
    back(left,-14,.2,.79,-1.44,10,gradient("Haze",[(0,'eeffff'),(.29,'caefff'),(.52,'65c9f8'),(.95,'2694e2')],1.7))
    back(horizon,-14,.16,.71,-6.59,0,gradient("Aegean",[(0,'57e0e9'),(.75,'23bdd1'),(.91,'0497c3'),(1,'137fba')],1.25))
    ridge(horizon,-12,-6.46,.63,.1,.235,2.39,signal('Headland','65a5b7',1.33),-.043)
    ridge(horizon,-6.79,-.56,.63,.119,.23,3.8,signal('Cape','80babe',1.3),-.035)
    spark=signal('Sea sparkle','beffff',2.4)
    for i in range(76):
        u=R(-11,-1.08);z=R(-3.1,-.28)
        back(horizon,u,u+R(.035,.22),.55,z,z+R(.007,.018),spark)
    sail=signal('Linen sails','fff6e2',2.6)
    for u,z,s in [(-7.93,-.95,1.04),(-4.82,-.37,.52)]:
        def boat(x,y):return horizon(u+x*s,.38,z+y*s)
        plane([boat(-.54,.06),boat(.53,.06),boat(.39,-.06),boat(-.415,-.06)],signal('Hull','255980',1.22))
        plane([boat(-.38,.13),boat(.04,.13),boat(.04,.98)],sail)
        plane([boat(.10,.12),boat(.48,.12),boat(.1,.77)],sail)
        rod(boat(.064,.026),boat(.064,1.006),.008,sail if vista else skywhite)
    def arch(pt,u,v,spring,r,d,m):
        pts=[pt(u+r*cos(i*pi/42),v,spring+r*sin(i*pi/42)) for i in range(43)]
        pts.extend([pt(u-r,v,10),pt(u+r,v,10)])
        o=plane(pts,m,'Carved arch')
        solid=o.modifiers.new('Plaster depth','SOLIDIFY');solid.thickness=d;solid.offset=0
        edge=o.modifiers.new('Bullnose','BEVEL');edge.width=.028;edge.segments=3
    L(-6.5,0,.24,13,.44,.48,stucco,.057)
    L(-6.5,-.05,.48,13,.7,.13,skywhite,.063)
    for x in [-12.71,-9.6,-6.49,-3.38,-.27]:
        L(x,.03,6,.47,.45,12,stucco,.047)
        L(x,0,2.55,.59,.56,.14,skywhite,.024)
        L(x,-.05,.66,.57,.53,.27,skywhite,.023)
    for x in [-11.155,-8.045,-4.935,-1.825]:arch(left,x,.03,2.56,1.355,.44,stucco)
    # White plaster and an arched built-in niche with a ceramic collection.
    B(6,.38,5.4,12.25,.25,10.8,limestone)
    for u,w in [(1.74,3.7),(9.99,5.9)]: B(u,-.04,5.4,w,.56,10.8,stucco,.052)
    arch(right,5.311,-.04,2.03,1.744,.57,stucco)
    B(5.3,-.081,.37,4.15,.66,.74,stucco,.092)
    B(5.37,-.11,1.71,3.6,.67,.085,skywhite,.026)
    B(5.37,-.11,2.446,3.57,.67,.085,skywhite,.026)
    for u,z,s,m in [(4.25,.739,1.39,lapis),(4.97,.739,.83,skywhite),(6.38,.739,1.54,aqua),
                    (5.96,1.755,.92,tile),(6.58,1.755,.63,lapis),(4.46,2.493,.71,bone),(5.14,2.493,1.44,lapis),(5.82,2.493,.86,aqua)]:
        vase(right(u,-.18,z),s,m)
    plant(*right(4.44,-.177,1.755),.53,aqua)
    # Cobalt ceramic skirting and a striped outdoor awning.
    B(6,-.36,.174,12,.1,.348,lapis)
    for i in range(30):
        u=.15+i*.4
        mural(right,u,-.417,.17,.11,bone)
        mural(right,u,-.422,.17,.062,aqua)
    for i in range(21):
        u=-10.89+i*.481
        L(u,-.38,4.59,.48,1.03,.11,lapis if i%2 else skywhite)
        L(u,-.89,4.45,.481,.085,.29,lapis if i%2 else skywhite,.039)
    # Olive tree, citrus pot, carved amphora and flowering vine.
    bark=mat('Old olive trunk','765030')
    olive=[mat('Olive leaves',c) for c in ('739448','67863e','90a052','4b7236')]
    def claypot(x,y,s,c):
        cyl((x,y,.39*s),.355*s,.78*s,c,.049,.52*s)
        ring((x,y,.73*s),.515*s,.046*s,c)
        cyl((x,y,.786*s),.477*s,.016*s,bark)
    claypot(4.98,1.1,1.26,tile)
    branches(4.98,1.1,.94,1.09,bark,olive,3)
    plant(-4.4,1.14,0,1.29,lapis,True)
    pink=[mat('Bougainvillea',c) for c in ('d93a85','f759a6','e64876','b82575','f9a0bb')]
    plant(5.63,-3.14,0,1.24,skywhite,True)
    lightwash('bdeaff',607,606,'fff8de')
    lamp((-8.27,5.07,6.1),(.1,0,0),4.5,3.66,'ffedc5','SUN')


elif style=='orbit':
    # A quiet observation deck, built on a circular floor with a panoramic starboard window.
    world('818bcc',.27)
    steel=mat('Titanium trim','4d5d83',.38,.67)
    white=mat('Glacier ceramic','ccddec',.25,.25)
    trim=mat('Graphite trim','121934',.36,.41)
    dark=mat('Aluminium','202c52',.51,.49)
    floor=mat('Space blue','1b2849',.48,.19,0,('293255',(27,28,1)))
    top=mat('Porcelain composite','adc1dc',.32,.19,0,('e0eafe',(6,6,6)))
    walnut=trim
    brass=mat('Cyan light','43dcff',.33,.03,3.8)
    tan=steel
    led=mat('Ice light','cdf7ff',.31,0,4)
    lilac=mat('Violet light','ac76ff',.36,.16,3.7)
    box((0,-4.76,-.157),(23,19.87,.29),floor)
    cyl((0,0,.022),4.34,.044,dark,.018,n=188)
    for r,w,m in ((4.62,.023,steel),(4.34,.038,trim),(4.28,.022,brass),(4.19,.013,white),(3.935,.016,steel),(2.65,.018,steel),(2.58,.024,trim),(2.48,.011,lilac)):
        ring((0,0,.049 if r<4.4 else .005),r,w,m)
    for i in range(22):
        a=i*pi/11+.22
        box((6.594*cos(a),6.594*sin(a),-.013),(4.41,.03,.008),trim,.001,a)
    for i in range(94):
        a=2*pi*i/94
        box((4.04*cos(a),4.04*sin(a),.045),(.094,.018,.006),steel if i%7 else white,0,a)
    def front(x,y,z):return (x,5.51+y,z)
    back(front,-11,11,.05,-1,12,gradient('Deep field',[(0,'171440'),(.4,'101839'),(.72,'06091c'),(1,'020218')],.83))
    star=[signal('Starlight',c,h) for c,h in [('aeceff',2.2),('ffffff',4.6),('7eafff',1.8),('e7b6ff',3)]]
    # Draw real circular pinpoints in a shared mesh.
    for m in star:
        verts=[];faces=[]
        for i in range(99):
            x=R(-8.1,8.1);z=R(.42,6.1);r=.006+.015*(R(0,1)**4)
            offset=len(verts)
            for k in range(7):
                a=k*2*pi/7;verts.append(front(x+r*cos(a),.003,z+r*sin(a)))
            faces.append([offset+j for j in range(7)])
        mesh=b.data.meshes.new("Stars");mesh.from_pydata(verts,[],faces)
        ob=b.data.objects.new('Star field',mesh);sc.collection.objects.link(ob);ob.data.materials.append(m);ob.visible_shadow=False
    def planet(x,z,rx,depth,m):
        pts=[front(x+rx*cos(i*pi/96),depth,z+rx*sin(i*pi/96)/cos(elev)) for i in range(192)]
        return plane(pts,m,'Planet',False)
    for i,(r,c,k) in enumerate([(6.18,'222b76',1.08),(6.13,'284abe',1.28),(6.08,'3878f1',1.36),(6.035,'68bfff',2.7),(6,'d3fbff',3.3)]):
        planet(-3.17,-5.071,r,-.029-.011*i,signal('Atmosphere',c,k))
    ocean=gradient('Clouds',[(.67,'090f30'),(.81,'0b2058'),(.94,'17459a'),(.99,'50bafa'),(1,'8ad9ff')],1.29)
    nd=ocean.node_tree.nodes;link=ocean.node_tree.links.new
    tc=next(n for n in nd if n.type=='TEX_COORD')
    ramp=next(n for n in nd if n.type=='VALTORGB')
    noise=nd.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=14.5
    noise.inputs['Distortion'].default_value=1.86;noise.inputs['Detail'].default_value=9
    noise.inputs['Roughness'].default_value=.676
    mul=nd.new('ShaderNodeVectorMath');mul.operation='MULTIPLY';mul.inputs[1].default_value=(1,1,3.6)
    link(tc.outputs['Generated'],mul.inputs[0]);link(mul.outputs[0],noise.inputs[0])
    vein=nd.new('ShaderNodeValToRGB')
    vein.color_ramp.elements[0].position=.482;vein.color_ramp.elements[1].position=.631
    vein.color_ramp.elements[1].color=(.42,.51,.73,1)
    link(noise.outputs['Fac'],vein.inputs[0])
    mix=nd.new('ShaderNodeMixRGB');mix.blend_type='ADD';mix.inputs[0].default_value=.82
    link(ramp.outputs[0],mix.inputs[1]);link(vein.outputs[0],mix.inputs[2])
    link(mix.outputs[0],next(n for n in nd if n.type=='EMISSION').inputs[0])
    planet(-3.17,-5.071,5.95,-.092,ocean)
    # A moon beyond the right-hand window.
    detail=Path(__file__).with_name('observatory.py')
    exec(compile(detail.read_text(),str(detail),'exec'))
    # Positive and negative light strips follow the window frame.
    for z,d,h,m in [(.261,.52,.52,trim),(.284,.551,.068,brass),(.50,.6,.098,steel),(.60,.54,.144,white),(.712,.56,.076,dark),(4.58,.75,.28,steel),(4.33,.51,.048,led)]:
        box((0,4.99,z),(16.4,d,h),m,.029)
    box((0,5.01,8.40),(14,.49,7.53),dark)
    for i in (-1,1):
        for x in (2.12,5.13):
            p=(i*x,4.91,.54);q=(i*(x+1.12),4.91,4.6)
            rod(p,q,.098,trim);rod((p[0],4.831,p[2]),(q[0],4.831,q[2]),.047,steel)
        side,F=setline((i*5.87,4.76,0),-i*1.04)
        F(i*4.85,.115,4.8,9.7,.32,9.6,dark)
        for j in range(6):
            u=i*(.79+j*1.6)
            F(u,-.19,2.526,1.52,.46,4.98,steel,.134)
            F(u,-.43,2.65,1.28,.18,4.6,trim,.093)
            F(u,-.491,2.84,1.205,.14,4.2,white,.061)
            F(u,-.57,.54,1.08,.105,.1,brass,.028)
            F(u,-.58,2.92,.1,.049,3.18,lilac if j%2 else led,.021)
            for h in range(5):F(u,-.565,1.21+h*.052,.61,.038,.023,dark,.004)
        F(i*3.86,-.59,.195,7.88,.18,.38,trim)
        F(i*3.86,-.693,.21,7.88,.02,.036,lilac)
        x=i*5.68
        cyl((x,.2,.24),.605,.48,white,.07,.63)
        cyl((x,.2,.502),.632,.06,trim)
        ring((x,.2,.49),.619,.019,brass)
        plant(x,.2,-.070,1.11,trim,True)
        lamp((i*4.82,.31,1.04),(0,0,0),40,.61,'b268ff','POINT')
        lamp((i*2.9,3.97,1.9),(i*1.3,-1,0),281,3.1,'6ebfff')
        lamp((i*6.37,-2.62,3.32),(i*3.6,.6,1),157,2.32,'977eff')
    lamp((0,-3.3,6.57),(0,0,.48),484,6.7,'cfecff')
    lamp((.11,2.44,6.31),(0,0,.72),192,3.22,'e4ecff')


elif style=='nocturne':
    world('7087d4',.226)
    lacquer=mat('Macassar ebony','25161a',.32,0,0,('704033',(1.82,30,3)))
    top=mat('Bookmatched mahogany','572a20',.345,.055,0,('a76338',(.91,21,2.1)))
    walnut=mat('Rosewood','361e23',.41,0,0,('63372e',(3,3,17)))
    tan=lacquer
    champagne=mat('Brushed gold','dca460',.27,.63)
    brass=champagne
    velvet=mat('Heavy velvet','491e36',.81,0,0,('753149',(27,28,5)))
    dark=mat('Steel mullions','171420',.35,.49)
    sconces=mat('Frosted alabaster','ffd58a',.4,0,6.7)
    woodfloor([('33212a','76442e'),('3f262a','6d4637'),('492c2a','835334'),('412635','63352d')],.39,3.04)
    thread=mat('Saffron yarn','da9b61',.85)
    denim=mat('Blue silk','163543',.82)
    carpet('712337','a34646',thread,4.35,(.046,.134,.441,.495,.62))
    for k in range(108):
        a=k*2*pi/108
        def detailpt(u,r,z=.049):return (r*cos(a+u),r*sin(a+u),z)
        garden.fan([detailpt(u,r) for u,r in [(-.03,4.065),(0,3.932),(.03,4.065),(0,4.202)]],denim)
        garden.fan([detailpt(u,r,.051) for u,r in [(-.017,4.065),(0,3.991),(.017,4.065),(0,4.157)]],thread)
        for t in (1,-1):
            garden.sprig(detailpt(.030*t,3.929),detailpt(0,4.201),.009,thread,.009)
        if not k%2:
            garden.fan([detailpt(u,r) for u,r in [(-.053,3.671),(0,3.421),(.053,3.671),(0,3.711)]],denim)
            garden.sprig(detailpt(0,3.671),detailpt(0,3.491),.014,thread,.012)
    # A full miniature skyline behind the glass. Rows of windows have independent
    # floor patterns, setbacks, crowns, setback lights and rooftop beacons.
    def front(x,y,z):return (x,5.62+y,z)
    back(front,-12,12,.98,-1,12,gradient('Dusk',[(0,'632945'),(.129,'e56e77'),(.241,'ac5589'),(.33,'604491'),(.471,'1c2a66'),(.72,'0a1234')],1.29))
    city_lights=[signal('Office lights',c,h) for c,h in [('ffdba5',2.52),('b4c8ff',1.31),('ff9773',2.3),('b588df',1.63),('fc657c',2.4)]]
    rng=random.Random(107);rr=rng.uniform
    def facade(x0,x1,y,z0,z1,m):
        garden.fan([front(x0,y,z0),front(x1,y,z0),front(x1,y,z1),front(x0,y,z1)],m)
    for layer,palette in enumerate([('73518a','a86397','684788'),('342958','44386b','312e62'),('1a1f46','282548','1a1835')]):
        mats=[signal('Skyscraper',c,.75) for c in palette]
        x=-9.4
        while x<9.5:
            w=rr(.26,.65)+layer*.113;hgt=rr(.92,3.21)-layer*.435
            if layer==1 and any(x<=k<x+w+.06 for k in (-4.2,-2.46,2.8,5.3)):hgt=rr(2.84,4.29)
            if layer==2:hgt=max(.54,hgt)
            dep=.743-layer*.305
            paint=rng.choice(mats)
            facade(x,x+w,dep,0,hgt,paint)
            facade(x+.84*w,x+w,dep-.003,0,hgt,mats[2])
            if rng.random()>.31:
                facade(x+w*.14,x+w*.58,dep,hgt,hgt+.071,paint)
                facade(x+w*.29,x+w*.325,dep,hgt+.068,hgt+.353,paint)
                facade(x+w*.29,x+w*.325,dep-.012,hgt+.334,hgt+.368,city_lights[4])
            cols=int(w/.095)
            for k in range(3,int(hgt/.115)):
                z=k*.115
                if rng.random()>.769:continue
                for j in range(cols):
                    u=x+w*(j+.22)/cols
                    if rng.random()>.47:continue
                    facade(u,u+.047,dep-.033,z,z+rr(.026,.068),rng.choice(city_lights))
            if rng.random()<.30:
                facade(x+.03,x+.042,dep-.04,.25,hgt-.011,rng.choice(city_lights))
                facade(x+.03,x+w*.884,dep-.045,hgt-.047,hgt-.025,rng.choice(city_lights))
            x+=w+rr(.007,.101)
    # Night sky and a warm, textured urban interior.
    for i in range(129):
        u=rr(-7.3,7.3);z=rr(2.69,5.93)
        facade(u,u+.011,.84,z,z+.016,rng.choice(city_lights[:2]))
    for z,d,h,m in [(.161,.42,.322,lacquer),(.345,.5,.067,champagne),(.416,.55,.092,lacquer),(.781,.18,.061,dark),(4.83,.29,.118,dark)]:
        box((0,5.47,z),(16,d,h),m,.019)
    for k in range(-4,5):
        x=k*1.829+.481
        box((x,5.404,4.4),(.089,.207,8.8),dark,.01)
        box((x,5.282,4.4),(.019,.052,8.8),champagne,.004)
    for i in (-1,1):
        # Small stages of gathered curtains and sconce supports.
        pt,F=setline((i*4.86,5.36,0),-i*.91)
        F(i*4.5,.117,4.39,9.3,.24,8.9,walnut)
        F(i*4.5,-.076,.13,9.2,.18,.26,lacquer)
        for j in range(10):
            x=i*(4.611+.063*j)
            cyl((x,5.013-.102*(j%2),3.7),.095,7.33,velvet,.034,n=22)
        for j in range(6):
            u=i*(.824+1.52*j)
            F(u,-.055,2.15,1.42,.09,4.18,lacquer,.027)
            for k in (-1,1):F(u+k*.616,-.116,2.354,.016,.03,3.86,champagne,.004)
            for h in (.435,1.131,4.29):F(u,-.116,h,1.243,.03,.016,champagne,.004)
            if j in (0,3):
                F(u,-.158,1.982,.224,.15,1.56,champagne,.027)
                cyl(pt(u,-.33,2.024),.125,1.15,sconces,.061)
                for h in (1.43,2.619):cyl(pt(u,-.33,h),.151,.083,champagne,.021)
                lamp(pt(u,-.56,2.05),(0,0,0),63,.372,'ff984d','POINT')
        F(2.881*i,-.445,.616,3.24,.879,1.106,walnut,.061)
        F(2.881*i,-.452,1.191,3.33,.956,.118,lacquer,.042)
        for k in range(4):
            u=(1.68+k*.801)*i
            F(u,-.895,.634,.774,.064,1.045,lacquer,.016)
            F(u,-.956,.979,.174,.064,.03,champagne)
            for j in range(7):
                F(u+(j-3)*.094,-.933,.532,.035,.049,.635,walnut,.007)
        for u in (1.68,4.09):plant(*pt(i*u,-.453,1.26),.752,teal)
        for j in range(3):
            u=(2.91+.354*j)*i
            F(u,-.08,2.283,.319,.164,1.245+[.224,.627,.014][j],velvet,.03)
            F(u,-.19,2.312,.027,.039,.791,champagne,.009)
        lamp(pt(2.87*i,-.46,3.66),pt(2.88*i,-.25,1.16),55,1.531,'ffac60')
        if i<0:
            # Turntable on the west console.
            u=-2.79
            F(u,-.53,1.308,1.06,.705,.128,dark,.061)
            cyl(pt(u+.128,-.51,1.402),.292,.063,champagne)
            cyl(pt(u+.128,-.51,1.447),.288,.026,dark)
            for d in (.14,.171,.224,.26):ring(pt(u+.128,-.51,1.459),d,.003,iron)
            cyl(pt(u+.128,-.51,1.461),.105,.011,tile)
            rod(pt(u-.341,-.231,1.453),pt(u-.101,-.639,1.473),.017,champagne)
            stack(pt,F,-3.63,-.52,1.26,4)
        else:
            patterned_vase(*pt(2.53,-.42,1.26),1.01,teal,champagne)
            patterned_vase(*pt(3.017,-.53,1.26),.657,tile,champagne)
        plant(i*5.09,-2.491,0,1.43,teal,True)
        globe(i*4.48,2.79,1.95,.96,'ffbd71')
        lamp((i*3.746,4.92,2.82),(.31,-.34,.1),268,3.491,'728eff')
        lamp((i*4.519,-2.716,3.077),(i*4,-.115,.12),153,2.378,'ffa76a')
    lamp((0,-2.04,6.447),(0,0,.987),554,4.711,'ffdbad')
    lamp((0,4.6,4.21),(0,.75,.462),212,4.57,'a29bff')


elif style=='alpine':
    # A high mountain lodge. Three hand-built layers of snow-covered pines
    # and a mountain range across the broad window, a fieldstone hearth at right.
    world('c2d7ed',.295)
    char=mat('Charcoal','1a1820',.69)
    cedar=mat("Cedar",'69351b',.52,0,0,('ae6732',(1.24,1.97,15)))
    top=mat('Natural oak','a2693a',.441,0,0,('e2b67f',(1.5,36,2)))
    walnut=cedar
    brass=mat('Blackened brass','7a5634',.47,.57)
    wool=mat('Natural wool','d6c3a5',.89)
    nordic=mat('Forest wool','2d5143',.7)
    red=mat('Garnet yarn','a02b20',.72)
    mortar=mat('Stone grout','5d5146',.78)
    veneer=[mat('Cedar boards',c,.54,0,0,('bc8051',(1.22,2,6.3))) for c in ('92502b','7a3c1e','98532c','a25928')]
    granite=[mat('Rough fieldstone',a,.77,0,0,(c,(3.42,2,2.39))) for a,c in [('68584e','918f88'),('726860','b1a493'),('4b4744','8f918a'),('807671','b59d8d'),('88715c','bdad95')]]
    woodfloor([('8e562c','c18757'),('5b3222','996140'),('834324','af7241'),('78402e','ad6c3b')],.497,3.25)
    carpet('c6b092','ebdac2',nordic,4.32,(.07,.14,.419,.478,.54))
    for i in range(84):
        t=i*2*pi/84
        def rugpt(dt,r,z=.051):return (r*sin(t+dt),r*cos(t+dt),z)
        garden.fan([rugpt(u,r) for u,r in [(-.034,4.043),(0,3.912),(.034,4.043),(0,4.162)]],red if i%2 else nordic)
        garden.fan([rugpt(u,r,.054) for u,r in [(-.015,4.043),(0,3.979),(.015,4.043),(0,4.12)]],wool)
        for h in (3.654,3.715):
            garden.sprig(rugpt(-.019,h),rugpt(.019,h),.011,red,.011)
        for j in (-1,1):garden.sprig(rugpt(j*.027,4.29),rugpt(j*.028,4.381),.013,wool,.01)
    back(left,-14,.2,.872,-.55,8,gradient("Winter sky",[(0,'ffebde'),(.31,'bfe7fa'),(.69,'7daed7'),(.99,'4d80b4')],1.75))
    ice=signal('Distant snow','e9f8ff',1.93)
    shade=signal('Blue mountains','7d9dbd',1.19)
    cold=signal('Rocky ridges','5c80ac',1.34)
    for u,z,w in [(-10.03,4.23,2.76),(-8.56,3.82,2.26),(-6.99,3.18,2.03),(-5.95,3.79,2.24),(-3.12,2.79,2.13),(-1.38,2.9,1.66)]:
        pts=[left(u-w,.73,.71),left(u,.73,z),left(u+w,.73,.71)]
        plane(pts,shade,'Glacier',False)
        plane([left(u,.71,z),left(u+.43*w,.71,.71),left(u+w,.71,.71)],cold,'Shadows',False)
        pts=[left(u-.412*w,.685,z-(z-.71)*.412),left(u,.685,z),left(u+.392*w,.685,z-(z-.71)*.392)]
        for i in range(11):
            a=.35-.068*i
            pts.append(left(u+a*w,.685,z-(z-.71)*(.143+.77*abs(a)+R(-.043,.095))))
        plane(pts,ice,'Snow cap',False)
    ridge(left,-12,0,.638,1.892,.407,2.57,signal('Ridgeline','87a4be',1.23))
    ridge(left,-12,0,.571,1.482,.261,3.06,signal('Drift','d3e7f7',1.642))
    ridge(left,-12,0,.459,.885,.28,5.91,ice)
    pines=[signal('Snowy fir',c,1.27) for c in ('638e9f','3b626d','27505a')]
    for j in range(3):
        for i in range(15):
            u=-10.34+i*.695+R(-.141,.15);v=.592-.136*j
            h=R(.19,.91)+j*.211;z=1.578-.386*j+R(-.11,.08)
            if -7.24<u<-5.03:h*=.62
            for k in range(8):
                w=h*(.216-.0233*k)
                t=z+h*k*.106
                plane([left(u-w,v-k*.009,t),left(u,v-k*.009,t+h*.34),left(u+w,v-k*.009,t)],pines[j],'Fir branches',False)
                plane([left(u-.81*w,v-k*.009-.005,t+.08*h),left(u,v-k*.009-.005,t+h*.343),left(u+.806*w,v-k*.009-.005,t+.08*h),left(u,v-k*.009-.005,t+.136*h)],ice,'Snow',False)
    for i in range(153):
        u=R(-10.56,-.61);h=R(.81,4.77);r=R(.005,.018)
        garden.grain(left(u,.156,h),(r,r,r),ice,5)
    for z in (.13,.37,.61):L(-6,.01,z,12,.31,.224,C(veneer),.017)
    L(-6,-.1,.78,12,.612,.147,cedar,.027)
    L(-6,.02,7.68,12,.29,5.54,cedar)
    for k in range(6):
        u=-.078-k*2.24
        L(u,.03,2.85,.148,.305,4.176,cedar,.012)
        L(u,-.143,2.87,.063,.054,4.16,tan,.008)
    for h in (.928,2.934,4.766):L(-5.74,-.031,h,11.45,.201,.091,cedar)
    for i in range(33):
        B(6.0,.11,.137+i*.279,12,.24,.271,C(veneer),.023)
    for u in (.062,2.19,8.845,11.176):B(u,-.046,4.06,.264,.321,8.12,cedar,.022)
    # Fieldstone hearth with cast-iron glazing, embers, split logs and a cedar mantel.
    center=5.946
    B(center,-.222,3.393,3.81,.775,6.786,mortar,.023)
    for j in range(19):
        u=center-1.914
        while u<center+1.886:
            w=R(.332,.849)
            if center+1.914-u-w<.195:w=center+1.914-u
            B(u+w*.5,-.592,.169+j*.336,w-.018,R(.223,.326),.321,C(granite),.039)
            u+=w
    B(center,-.829,.129,4.079,1.281,.258,C(granite),.052)
    B(center,-.773,1.146,2.647,.377,1.753,iron,.059)
    B(center,-.974,1.134,2.375,.053,1.438,char,.041)
    B(center,-.812,2.179,4.191,.902,.218,cedar,.042)
    B(center,-.821,2.302,4.166,.888,.051,tan,.023)
    fire=[signal('Ember',c,k) for c,k in [('ff4108',3.9),('ff6307',6.5),('ff9f13',7.1),('ffe787',9.2)]]
    for i in range(76):
        u=center+R(-1.098,1.098)
        z=R(.48,.624);w=R(.026,.066)
        garden.grain(right(u,-1.039,z),(w,w,w),C(fire),7)
    for j in range(3):
        h=.591+j*.114
        p=right(center-.849,-1.067,h);q=right(center+.843,-1.113,h+.097*(-1)**j)
        rod(p,q,.105,char)
        for i in range(12):
            u=R(-.799,.724)
            rod(right(center+u,-1.191,h+.04),right(center+u+.118,-1.187,h+.068),.012,C(fire[:2]))
    for i in range(36):
        u=center+R(-.904,.966);z=.749;w=R(.069,.214)
        v=-1.021-.003*i
        flameH=R(.29,1.047)*(1-.34*abs(u-center))
        for k in range(3):
            pts=[right(u+dx*w/(1+.41*k),v-.001*k,z+dz*flameH*(1-.187*k)) for dx,dz in [(-1,.007),(-.71,.342),(.017,.64),(-.179,1),(.59,.703),(.743,.319),(.91,.009)]]
            plane(pts,fire[k],shadow=False)
    for k in range(12):
        u=center-1.09+k*.197
        B(u,-1.216,.676,.03,.051,.539,iron,.012)
    for h in (.623,.831):B(center,-1.23,h,2.349,.069,.034,iron,.016)
    for u in (center-.693,center+.729):lamp(right(u,-1.451,1.18),(0,0,0),68,.451,'ff7617','POINT')
    # Timber storage alcoves and a wall clock above the mantel.
    for u in (3.21,8.478):
        for j in range(6):
            for k in range(3-(j%2)):
                x=u+(k-1+(j%2)*.5)*.294
                z=.185+j*.251
                rod(right(x,-.116,z),right(x,-.977,z),.151,walnut)
                rod(right(x,-.957,z),right(x,-1.009,z),.122,top)
                for r in (.043,.077):
                    ring(right(x,-1.015,z),r,.004,walnut).rotation_euler=(pi/2,0,-ang)
    for r,v,m in ((.61,-.868,iron),(.551,-.889,bone),(.063,-.976,iron)):mural(right,center,v,3.26,r,m)
    for i in range(12):
        t=pi*i/6
        rod(right(center+.421*sin(t),-.932,3.26+.421*cos(t)),right(center+.49*sin(t),-.932,3.26+.49*cos(t)),.0155,iron)
    for t,r in ((.943,.414),(-.973,.279)):
        rod(right(center,-.96,3.26),right(center+r*sin(t),-.96,3.26+r*cos(t)),.024,iron)
    for u in (4.43,7.48):plant(*right(u,-.84,2.336),.53,teal)
    # Warm beads of light on the timber beam.
    for i in range(34):
        u=-10.8+.318*i;z=3.54+.19*cos((u+.111)*pi/2.24)
        if i:rod(last,left(u,-.251,z),.011,iron)
        last=left(u,-.251,z)
        ball(left(u,-.251,z-.042),(.054,.054,.081),glow)
    for x,y,s in [(-4.73,1.69,1.106),(5.62,-2.34,1.02)]:
        plant(x,y,0,s,teal,True)
    paperlamp(-5.35,-2.792,1.54)
    paperlamp(-4.792,-3.063,.885)
    lamp((-4.01,2.974,4.156),(2.51,-1.833,.41),705,4.14,'c3e4ff')
    lamp((2.6,1.504,4.36),(.6,-1,.03),426,3.54,'ffae67')
    lamp((-1.21,-4.107,6.02),(.542,-.76,.42),361,4.63,'ffedce')
    lamp((-8.71,4.214,4.833),(1,1,0),1.54,5.73,'d7ecff','SUN')
else:
    raise ValueError('Unknown room style')
