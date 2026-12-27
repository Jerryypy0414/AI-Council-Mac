"""Bake coverage from the original camera, including plants and window mullions.
The app animates only these small, visible portions of the outdoor world.
See ui/src/council/outdoors/Vista.tsx for the same bounds in 1080 x 840 camera units.
"""
bounds={
    'sakura':(54,114,300,324),
    'oak':(96,60,414,330),
    'riviera':(0,48,540,414),
    'alpine':(0,0,540,450),
    'orbit':(204,108,672,174),
    'nocturne':(264,0,552,282)
}
x0,y0,wide,high=bounds[style]
scale=int(os.getenv("COUNCIL_DENSITY","2"))
# Shift the orthographic film gate rather than stretching the scene.
cam.location+=Vector(((x0+wide/2-540)/60, (420-y0-high/2)*sin(elev)/60,(420-y0-high/2)*cos(elev)/60))
cam.data.ortho_scale=max(wide,high)/60
sc.render.resolution_x=wide*scale
sc.render.resolution_y=high*scale
dest=Path(__file__).resolve().parents[1]/'Resources'/'Vistas'
dest.mkdir(exist_ok=True)
if vista=='mask':
    outside={
        'sakura':{'Dawn','Hills','Foothills'},
        'oak':{'Window','Distant towers','Horizon','Daybreak'},
        'riviera':{'Haze','Aegean','Headland','Cape','Sea sparkle','Hull','Linen sails'},
        'alpine':{'Winter sky','Blue mountains','Rocky ridges','Distant snow','Ridgeline','Drift','Snowy fir'},
        'orbit':{'Deep field','Starlight','Atmosphere','Clouds','Lunar regolith','Point'},
        'nocturne':{'Dusk','Skyscraper','Office lights'},
    }[style]
    def mask_material(show):
        m=b.data.materials.new('Window' if show else 'Interior')
        m.use_nodes=True
        tree=m.node_tree
        nd=tree.nodes.new('ShaderNodeEmission' if show else 'ShaderNodeHoldout')
        tree.links.new(nd.outputs[0],next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL').inputs[0])
        return m
    white,cutout=mask_material(True),mask_material(False)
    for obj in sc.objects:
        if obj.type=='LIGHT':obj.hide_render=True
        if obj.type!='MESH' or not obj.data.materials:continue
        sky_obj=obj.get('outdoors',False) or obj.data.materials[0].name.split('.')[0] in outside
        obj.data.materials[0]=white if sky_obj else cutout
    sc.render.image_settings.file_format='PNG'
    sc.render.image_settings.color_mode='RGBA'
    sc.render.film_transparent=True
    sc.cycles.use_denoising=False
    sc.cycles.max_bounces=0
    sc.view_settings.view_transform='Standard'
    sc.view_settings.look='None'
    sc.view_settings.exposure=0
    sc.render.filepath=str(dest/(style+'.png'))
else:
    path=Path(__file__).with_name("garden.py")
    exec(compile(path.read_text(),str(path),"exec"))
    sc.render.filepath=str(dest/(style+'-'+vista+'.jpg'))
