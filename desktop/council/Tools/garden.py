"""Seasonal sky, mountain, cedar forests and lantern for Sakura House.
The live canvas supplies precipitation and drifting petals between the 3D layers.
"""
spring,summer,autumn,winter=range(4)
season=('spring','summer','autumn','winter').index(vista)
def season_tone(name,cols):
    m=b.data.materials[name]
    next(n for n in m.node_tree.nodes if n.type=='EMISSION').inputs[0].default_value=rgb(cols[season])
season_tone('Hills',('baa399','6bb8ac','d47e51','647fb6'))
season_tone('Foothills',('69876a','317c65','a43923','354f82'))
ramp=next(n for n in b.data.materials["Dawn"].node_tree.nodes if n.type=='VALTORGB').color_ramp
sky_colors=[
    ('ffb789','ffd7be','edbdc8','b287bd'),
    ('d0f7de','95e4ff','46afe5','2690c0'),
    ('fb9a55','ffb856','f26b52','833669'),
    ('87abcf','5c77b1','253e75','162962')
][season]
for stop,tone in zip(ramp.elements,sky_colors):stop.color=rgb(tone)
# Small reliefs aligned with the sloping wall. Place each at its real optical depth.
def relief(x,y,v):
    u=((x-540)/60+v*sin(ang))/cos(ang)
    point=left(u,v,0)
    return left(u,v,target+((420-y)/60-point[1]*sin(elev))/cos(elev))
def shape(points,v,paint):plane([relief(x,y,v) for x,y in points],paint,"Distant landscape",False)
def disk(x,y,r,v,paint):
    shape([(x+cos(i*pi/36)*r,y+sin(i*pi/36)*r) for i in range(72)],v,paint)
crown=signal('Sunset',('ff9c6b','fffdeb','fff49b','e8f4ff')[season],(1.5,2.51,2.85,3.21)[season])
disk(301,183,15.5,.503,crown)
cloud=signal('Cirrus',('ffe8dc','f4fffd','ffe794','889bc3')[season],1.37)
for cx,cy,w in [(121,273,49),(294,198,34),(181,226,26),(167,219,14),(323,174,19)]:
    shape([(cx-w,cy),(cx-.43*w,cy-1.65),(cx-.35*w,cy-2.42),(cx+.02*w,cy-2.31),(cx+.24*w,cy-1.06),(cx+w,cy-.51),(cx+.19*w,cy+.72)],.497,cloud)
mount=signal('Distant peak',('8a819c','4389ab','86485c','819fbc')[season],1.19)
ridge_shade=signal('East face',('bd9aa2','8dc5d3','e98a59','e7eeff')[season],1.2)
rim=signal('Snow cap','fcf8ff',1.69)
shape([(43,342),(91,303),(131,270),(144,269),(175,295),(268,330),(268,373),(43,373)],.492,mount)
shape([(144,269),(175,295),(268,330),(197,329),(154,300),(164,310),(146,292),(151,302)],.485,ridge_shade)
shape([(116,282),(131,269.8),(144,269),(163,285),(147,278),(151,285),(142,277),(137,282),(132,276),(123,283),(126,278)],.479,rim)
seed=random.Random(252)
for row in range(3):
    pine=signal('Cedar',(('987d70','528c72','be6337','556e98'),('6e7861','2f6654','913426','354775'),('3c5345','25543d','662a24','263862'))[row][season],1.17)
    for i in range(49):
        x=57+i*6.2+seed.uniform(-3,3)
        y=354-(x-62)*.435+row*16+6*sin(x/17+row)
        r=seed.uniform(3.4,7.9)
        h=r*seed.uniform(2.1,3.8)
        dx=seed.uniform(-.88,.88)
        silhouette=[(0,0),(.54,.38),(.28,.33),(.73,.63),(.33,.54),(.88,.83),(.47,.77),(1,1),(.2,.95)]
        outline=[(x+u*r+dx*(1-v),y-h+(h+4)*v) for u,v in silhouette]
        outline.extend((x-u*r+dx*(1-v),y-h+(h+4)*v+seed.uniform(-.58,.58)) for u,v in reversed(silhouette[1:]))
        shape(outline,.38-row*.013,pine)
if season==winter:
    lamp(left(-8.66,-.41,1.704),left(-8.6,.0,.87),5,.34,'ff963c','POINT')
    for l in b.data.lights:
        if l.type=='SUN':l.color=rgb('b7d4ff')[:3];l.energy=1.96
        if l.type=='AREA':l.color=rgb('b9ccff')[:3];l.energy*=.61
if season==summer:
    for l in b.data.lights:
        if l.type=='SUN':l.color=rgb('fff3d4')[:3]
if season==autumn:
    for l in b.data.lights:
        if l.type=='SUN':l.color=rgb('ffc778')[:3]
