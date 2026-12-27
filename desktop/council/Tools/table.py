"""Turned pedestal and flush marquetry. Coordinates match the live depth mesh.
All trim is concentric. There are no baked seats or place settings.
"""
# Keep the work surface at 1.129, radius 2.54 in all six scenes.
styles = {
    'oak':       ('805330','e7c082','8b5739',.42,.11),
    'sakura':    ('472826','ca8652','562b26',.36,.19),
    'alpine':    ('825036','e1ad6f','673820',.39,.15),
    'riviera':   ('a5825a','eedbc2','a56e42',.38,.12),
    'nocturne':  ('321d29','b16f4d','4a2031',.32,.23),
    'orbit':     ('354868','596c91','1d2e52',.32,.13)
}
shade, sheen, apron, roughness, finish_coat = styles[style]
rim = mat('Turned edge',shade,roughness,.09 if style=='orbit' else 0,
          grain=(sheen,(2,15,2)) if style not in ('orbit','riviera') else (sheen,(5,6,3)))
skirt = mat('Undercut apron',apron,.37,.25 if style=='orbit' else .08)
inlay = mat('Spun alloy','97d6ef' if style=='orbit' else 'd6ab75',.3,.66)
for timber in [top,rim]:
    bs = next(node for node in timber.node_tree.nodes if node.type=='BSDF_PRINCIPLED')
    bs.inputs['Roughness'].default_value=roughness
    bs.inputs['Coat Weight'].default_value=finish_coat
    bs.inputs['Coat Roughness'].default_value=.32

# Recessed plinth and flutes. Every bead follows the slope of the base.
cyl((0,0,.112),1.11,.115,iron,.047,n=160)
ring((0,0,.136),1.09,.012,inlay)
cyl((0,0,.535),.98,.865,walnut,.025,.75,n=144)
for i in range(64):
    a=2*pi*i/64
    rod((.963*sin(a),.963*cos(a),.169),(.779*sin(a),.779*cos(a),.91),.032,skirt)
cyl((0,0,.855),2.271,.085,skirt,.028,n=192)
cyl((0,0,.909),2.417,.091,skirt,.036,n=224)
ring((0,0,.926),2.412,.009,inlay)
cyl((0,0,.964),2.48,.058,walnut,.018,n=224)
ring((0,0,.983),2.479,.012,inlay)
cyl((0,0,1.052),2.54,.155,top,.046,n=256)

# A continuous annular veneer, with a softened outside edge. No coplanar
# end caps, so the field retains its own grain even at grazing angles.
def annulus(inner,outer,z,material):
    sides=256
    pts=[(r*cos(2*pi*i/sides),r*sin(2*pi*i/sides),z) for i in range(sides) for r in (inner,outer)]
    faces=[(i*2,i*2+1,(i+1)%sides*2+1,(i+1)%sides*2) for i in range(sides)]
    finish(meshobj('Veneer border',pts,faces),material)

annulus(2.362,2.483,1.1307,rim)
ring((0,0,1.128),2.362,.009,brass,256)
ring((0,0,1.128),2.482,.006,inlay,256)
ring((0,0,1.128),2.324,.0045,skirt,256)
if style=='orbit':
    ring((0,0,1.013),2.537,.007,brass,256)
else:
    ring((0,0,1.023),2.539,.008,skirt,256)

# Off-axis strip reflection gives the lacquer a sense of volume. It is
# a real area light, not a graphic painted across the empty desk.
bounce, level = {
    'oak':('fff1d2',52),'sakura':('ffe7d6',41),'alpine':('ffdfc2',42),
    'riviera':('e2f6ff',33),'nocturne':('ffcc99',29),'orbit':('9cdfef',20)
}[style]
softbox=lamp((-2.7,5.12,4.53),(-.65,.92,1.1),level,3.2,bounce)
softbox.data.shape='RECTANGLE'
softbox.data.size_y=.74
