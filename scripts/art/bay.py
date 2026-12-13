"""Blender 4.3, run from project root with -b --factory-startup -P scripts/art/bay.py.
Renders the far buildings and nearer viaduct separately, in exact registration.
Use -- draft to write smaller previews under tmp/ instead of the app assets.
"""
import struct
import zlib
import bpy
import math
import random
import sys
from pathlib import Path
from mathutils import Vector

draft = 'draft' in sys.argv
folder = Path('tmp' if draft else 'app/components/inkroom/bay')
folder.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
if any(d.type == 'OPTIX' for d in prefs.get_devices_for_type('OPTIX')):
    prefs.compute_device_type = 'OPTIX'
    prefs.refresh_devices()
    for device in prefs.devices:
        device.use = device.type == 'OPTIX'
    scene.cycles.device = 'GPU'
scene.cycles.samples = 3 if draft else 16
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 3
scene.cycles.diffuse_bounces = 1
scene.cycles.glossy_bounces = 2
scene.cycles.sample_clamp_indirect = 6
scene.render.film_transparent = True
scene.render.resolution_x = 2048 if draft else 4096
scene.render.resolution_y = scene.render.resolution_x * 3 // 16
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.quality = 95
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
bpy.ops.object.camera_add(location=(0,-178,7.95),rotation=(math.pi/2,0,0))
scene.camera = bpy.context.object
scene.camera.data.lens = 34
scene.camera.data.clip_end = 500
scene.world = bpy.data.worlds.new("Bay sky")
scene.world.use_nodes = True
sky = scene.world.node_tree.nodes['Background']
bpy.ops.object.light_add(type='SUN')
sun = bpy.context.object
sun.rotation_euler = Vector((.74,.34,-.62)).to_track_quat('-Z','Y').to_euler()
sun.data.angle = .05

rng = random.Random(5318)
rand = rng.random
pick = rng.choice
tau = math.tau
palette, lights = [], []

def mat(name, rgb, metal=0, rough=.44, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*rgb,1)
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = rough
    if glow:
        shader.inputs['Emission Color'].default_value = (*rgb,1)
        lights.append((shader.inputs['Emission Strength'],glow))
    palette.append(m)
    return len(palette)-1

steel = mat('Steel',(.105,.126,.16),.65)
ash = mat('Reinforced concrete',(.29,.31,.32))
ivory = mat('Ceramic fins',(.69,.63,.55),.26)
carbon = mat('Carbon',(.024,.035,.046),.35)
rust = mat('Rust lacquer',(.43,.068,.021),.35)
glass = [mat('Glass',rgb,.68,.16) for rgb in [(.04,.11,.155),(.11,.25,.32),(.085,.14,.25),(.23,.18,.14),(.22,.33,.36)]]
ice = mat('Frost',(.17,.82,1),.3,.21,9)
white = mat('Office',(.88,.93,1),.3,.26,4)
gold = mat('Lobby',(1,.48,.125),.2,.26,7)
orange = mat('Sodium',(1,.22,.018),.3,.23,14)
red = mat('Marker',(1,.009,.028),.25,.16,18)
rose = mat('Neon',(1,.013,.16),.28,.26,6)
blue = mat('LED',(.035,.38,1),.25,.16,11)
windows = [white,gold,ice,gold,white]
verts, faces, slots = [], [], []
# Pack the construction primitives as quantized instances for the live renderer.
instances = bytearray()
def instance(kind, material, *values):
    instances.extend(struct.pack('<BB7h',kind,material,
        *(round(v*(256 if i<3 or kind in (2,3) and i<6 else 2048)) for i,v in enumerate(values))))

def connect(a,b,m):
    start = len(verts)
    verts.extend(a)
    verts.extend(b)
    n = len(a)
    for i in range(n):
        j = (i+1)%n
        faces.append((start+i,start+j,start+j+n,start+i+n))
    faces.append(tuple(range(start+n-1,start-1,-1)))
    faces.append(tuple(range(start+n,start+2*n)))
    slots.extend([m]*(n+2))

def slab(x,y,z,w,d,h,m,cut=0):
    if w < 16:
        instance(int(bool(cut)),m,x,y,z+h/2,w,d,h,cut)
    a,b = w/2,d/2
    points = [(-a,-b),(a,-b),(a,b),(-a,b)]
    if cut:
        k = min(a,b)*cut
        points = [(-a+k,-b),(a-k,-b),(a,-b+k),(a,b-k),(a-k,b),(-a+k,b),(-a,b-k),(-a,-b+k)]
    connect([(x+i,y+j,z) for i,j in points],[(x+i,y+j,z+h) for i,j in points],m)

def beam(a,b,r,m):
    instance(2,m,*a,*b,r)
    axis = (Vector(b)-Vector(a)).normalized()
    u = axis.orthogonal().normalized()*r
    v = axis.cross(u)
    ring = [u,v,-u,-v]
    connect([Vector(a)+p for p in ring],[Vector(b)+p for p in ring],m)

def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    for m in palette:
        mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index',slots)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    verts.clear()
    faces.clear()
    slots.clear()
    return obj

grade = .24
quay = mat('Granite',(.39,.39,.35))
tarmac = mat('Asphalt',(.065,.073,.083))
park = mat('Planting',(.068,.14,.082))
foliage = [mat('Leaves',rgb) for rgb in [(.055,.125,.081),(.093,.18,.104),(.126,.19,.081)]]

# Architectural finishes, then luminaire families (see district.ts).
brick=mat('Terracotta',(.42,.16,.081))
limestone=mat('Limestone',(.68,.58,.41))
bronze=mat('Bronze',(.35,.19,.082),.64)
jade=mat('Jade glass',(.055,.255,.222),.63)
smoke=mat('Smoke glass',(.095,.115,.15),.59)
flatWarm=mat('Apartment',(1,.47,.16),glow=3)
flatDim=mat('Blinds',(.73,.32,.14),glow=1.25)
officeCool=mat('Office sky',(.39,.72,1),glow=3.2)
officeSoft=mat('Office soft',(1,.83,.64),glow=2.9)
officeDim=mat('Office dim',(.30,.54,.65),glow=1.4)
lobby=mat('Arcade',(1,.53,.20),glow=5)
champagne=mat('Champagne',(1,.65,.32),glow=3.7)
opal=mat('Opal',(.53,.9,.91),glow=2.9)
azure=mat('Azure',(.19,.58,.95),glow=2.9)
archLight=mat('Arch wash',(1,.61,.28),glow=4.6)
deckLight=mat('Deck line',(.40,.73,1),glow=4)
pierLight=mat('Abutment',(1,.53,.18),glow=3.4)

def tree(x,y,z):
    h = .27+.13*rand()
    beam((x,y,z),(x,y,z+h),.022,carbon)
    for dx,dy in [(0,0),(.094,.03),(-.08,-.045)]:
        w = .19+rand()*.135
        a = Vector((x+dx,y+dy,z+h-abs(dx)*.6))
        m = pick(foliage)
        instance(4,m,*a,w,w,w*1.22,0)
        def ring(t,r):
            return [(a.x+r*w*math.cos(k*tau/7),a.y+r*w*math.sin(k*tau/7),a.z+t*w) for k in range(7)]
        connect(ring(-.53,.27),ring(.12,.51),m)
        connect(ring(.12,.51),ring(.55,.25),m)

# Kind 3 carries pairs of points on a continuous ribbon, with a restart
# flag for the first pair. The browser and Cycles use the same topology.
def strip(sections,m):
    for i,(a,b) in enumerate(sections):
        instance(3,m,*a,*b,int(i==0))
        n=len(verts)
        verts.extend((a,b))
        if i:
            faces.append((n-2,n-1,n+1,n))
            slots.append(m)

def sweep(samples,point,section,m):
    for a,b in zip(section,section[1:]+section[:1]):
        strip(((point(t,*a),point(t,*b)) for t in samples),m)

def rectangle(left,right,bottom,top):
    return [(left,top),(right,top),(right,bottom),(left,bottom)]

def coast(x):
    return 4*math.exp(-((x+4)/19)**2)-9*math.exp(-((x-34)/24)**2)-6*math.exp(-((x+46)/18)**2)

# The road rises gradually out of each avenue. Tangent and grade are
# continuous at the abutments. Offset all sections along the local normal.
def span(y,side=0,dz=0):
    t = min(1,max(0,(y+76)/90))
    x = -49+49*t*t*(3-2*t)
    slope = 49*6*t*(1-t)/90
    dx = side/math.hypot(1,slope)
    rise = 1.78*math.sin(t*math.pi)**2
    return Vector((x+dx,y-dx*slope,grade+.012+rise+dz))

def waterfront(side):
    def bank(x,d,h):
        return (x,(coast(x) if side==1 else -64)+side*d,h)
    samples=[i*.5 for i in range(-250,251)]
    if side<0: samples.reverse()
    strip(((bank(x,0,grade),(x,105 if side==1 else -124,grade)) for x in reversed(samples)),tarmac)
    # Wall, coping, pedestrian esplanade, planting beds, curb and boulevard.
    for profile,m in [(rectangle(-.07,.07,-.55,.37),ash),
                      (rectangle(-.1,.1,.37,.395),ivory),
                      (rectangle(.07,1.62,grade,.27),quay),
                      (rectangle(1.22,1.61,.27,.31),park),
                      (rectangle(2.95,3.33,grade,.283),quay)]:
        # On the far bank the section's left edge points toward +Y.
        sweep(samples[::-1],bank,profile,m)
    for i in range(-121,122):
        x=i+.17*rand()
        if abs(x-span(bank(x,1.4,0)[1]).x)>1.62:
            tree(*bank(x,1.41,.31))
        if i%2==0:
            beam(bank(x,2.27,.252),bank(x+.96,2.27,.252),.011,ivory)
            beam(bank(x,.31,.27),bank(x,.31,.56),.021,steel)
            beam(bank(x,.31,.56),bank(x,.31,.615),.047,gold)
    if side==1:
        # Low terraces follow the river. The orthogonal street grid only
        # starts behind them. Leave a corridor beneath the bridge approach.
        for x in range(-98,100,4):
            y=max(coast(x-2),coast(x),coast(x+2))+3.55
            if abs(x)<6 or y>7.35: continue
            d=7.8-y
            slab(x,y+d/2,grade,3.96,d,.055,park)
            if d>3 and rand()>.28:
                tower(x,y+d*.53,2.6+rand()*.7,min(3.2,d*.72),.6+1.44*rand(),False)
            for k in [-1.4,-.68,0,.65,1.45]:
                tree(x+k,y+.22,grade+.055)
        # Recessed ferry halls, floating pontoons and a line of bollards.
        for x in [-30,13,52]:
            edge=coast(x)
            slab(x,edge-1.34,-.07,1.12,3.35,.24,ash)
            slab(x,edge-2.84,-.08,3.8,.73,.21,quay)
            for dx in [-.46,.46]:
                for dy in [.4,1.22,2.17]:
                    slab(x+dx,edge-dy,.17,.04,.04,.44,steel)
            slab(x,edge-1.29,.61,1.19,2.36,.054,ivory)
            for dx in [-1.71,-1,1,1.71]:
                slab(x+dx,edge-3.11,.13,.07,.08,.09,carbon)
    finish('Riverside '+str(side))

def tower(x,y,w,d,h,landmark):
    # Keep the district layout seed independent of extra facade details.
    detail=random.Random(f'{x:.3f}:{y:.3f}')
    skin=pick(glass)
    edge=pick([carbon,steel,ash,ivory])
    trim=pick([white,gold,ice,blue])
    step=.133 if landmark else pick([.117,.126,.142])
    levels=max(3,round(h/step))
    podium=min(3,levels-2)
    style=detail.choice(['loft','terrace','hotel']) if h<2.8 else detail.choice(['office','terrace','hotel','office','atrium'])
    if landmark:
        style='spire' if 30<x<40 else 'atrium' if x<0 else 'hotel'
    if style=='loft':
        edge,skin=detail.choice([brick,limestone]),glass[0]
    elif style=='terrace':
        edge=detail.choice([limestone,ash,ivory])
    elif style in ('atrium','spire'):
        edge=steel
        skin=detail.choice([glass[1],glass[4],jade])
    elif style=='hotel':
        edge,skin=bronze,detail.choice([glass[3],smoke])
    accent=champagne if style in ('hotel','spire','loft') else opal if trim in (white,gold) else azure
    cuts=[podium,levels]
    if landmark or levels>36:
        cuts.insert(1,int(levels*detail.choice([.63,.76,.86])))
    floor=0
    for tier,roof in enumerate(cuts):
        bottom=grade+.055+floor*step
        height=(roof-floor)*step
        top=bottom+height
        bevel=.18 if style in ('spire','atrium') and tier else 0
        body=edge if not tier or style=='loft' else skin
        slab(x,y,bottom,w,d,height,body,bevel)
        slab(x,y,top-.042,w+.055,d+.055,.042,edge,bevel)
        if tier and style=='terrace':
            # Recessed vertical cores separate projecting balcony stacks.
            slab(x,y,bottom,w*.19,d+.12,height,edge)
        for axis,sign in [(0,-1),(1,-1),(1,1),(0,1)]:
            if y>40 and (axis or sign==1): continue
            span=(d if axis else w)*(.80 if bevel else .98)
            face=(w if axis else d)*.5*sign
            def panel(u,z,width,depth,thickness,m,offset=0):
                v=face+sign*offset
                if axis: slab(x+v,y+u,z,depth,width,thickness,m)
                else: slab(x+u,y+v,z,width,depth,thickness,m)
            count=max(3,round(span/(.136 if landmark else .28)))
            cell=span/count
            pitch=1 if style=='loft' else 2 if landmark or style=='hotel' else 4
            for j in range(0,count+1,pitch):
                panel(j*cell-span*.5,bottom,.041 if pitch==1 else .033,.062,height,edge,.013)
            for i in range(roof-floor):
                z=bottom+i*step
                if style=='terrace' and tier and i%2==0:
                    for s in [-1,1]:
                        panel(s*span*.318,z,span*.34,.137,.031,edge,.045)
                        panel(s*span*.318,z+.031,span*.34,.015,.041,smoke,.107)
                elif style in ('loft','hotel') or i%4==0:
                    panel(0,z,span,.044,.027,edge if tier else carbon)
                if not tier or style=='loft':
                    panel(0,z+.025,span,.024,step*.64,skin,.011)
                # Occupied office suites share a temperature. Apartments
                # have separate windows, blinds, and more amber light.
                office=style in ('office','atrium','spire')
                suite=detail.choice([officeCool,officeCool,officeSoft,officeDim])
                density=rand()*(.48 if sign==-1 else .35)
                j=0
                while j<count:
                    size=min(count-j,pick([1,1,2,3]))
                    if rand()<density:
                        base=pick(windows)
                        for k in range(j,j+size):
                            u=(k+.5)*cell-span*.5
                            if tier and style=='terrace' and abs(u)<span*.105: continue
                            if office and tier:
                                light=suite if detail.random()<.81 else officeDim
                                width=.84
                            else:
                                light=detail.choice([flatWarm,flatDim,flatDim,officeSoft,base])
                                width=.47 if style in ('loft','hotel') else .65
                            if not tier and i==0:
                                light=detail.choice([lobby,champagne,flatWarm])
                                width=.86
                            panel(u,z+step*.24,cell*width,.016,step*detail.uniform(.43,.69),light,.033)
                    j+=size
            if style=='loft':
                panel(0,top-.052,span+.087,.13,.058,limestone)
            if not tier and not axis and sign<0:
                panel(0,bottom+.115,span*.69,.19,.039,bronze,.073)
                panel(0,bottom+.095,span*.67,.027,.021,lobby,.16)
            if tier and (landmark or style=='atrium'):
                panel(0,top-.094,span,.045,.053,accent,.026)
                for s in [-1,1]:
                    panel(s*span*.47,bottom,.051,.081,height,edge,.047)
                    if landmark:
                        panel(s*span*.47,bottom,.029,.023,height,accent,.097)
            if style=='atrium' and tier and not axis:
                # Structural diagonal braces on the broad glazed elevations.
                bands=max(1,round(height/1.14))
                for i in range(bands):
                    for s in [-1,1]:
                        beam((x+s*.455*span,y+face+sign*.078,bottom+i*height/bands),
                             (x-s*.455*span,y+face+sign*.078,bottom+(i+1)*height/bands),.026,ash)
        if style=='terrace' and tier: x+=w*.093
        w*=.84 if not tier else .69 if style=='terrace' else .81
        d*=.84 if not tier else .79
        floor=roof
    if style=='spire':
        # A lit lantern tapers to a copper needle.
        for k in range(5):
            size=1.18-.155*k
            slab(x,y,top,w*size,d*size,.242,bronze,.36)
            slab(x,y,top+.183,w*size+.016,d*size+.016,.059,champagne,.36)
            top+=.242
        slab(x,y,top,w*.33,d*.33,.42,lobby,.25)
        top+=.42
    elif style=='atrium':
        # Split roof and sloping roofline over a recessed sky lobby.
        cap=min(.72,h*.088)
        slab(x,y,top,w*.85,d*.86,cap*.53,smoke)
        for side in [-1,1]:
            slab(x+side*w*.435,y,top,w*.102,d*.98,cap*(1+.3*side),edge)
            beam((x-w*.44,y+side*d*.46,top+.7*cap),
                 (x+w*.44,y+side*d*.46,top+1.3*cap),.032,accent)
        slab(x,y,top+cap*.37,w*.86,d*.88,.066,opal)
        top+=cap*.53
    elif style=='hotel':
        slab(x,y,top,w*.92,d*.92,.154,bronze)
        slab(x,y,top+.154,w*.93,d*.93,.046,champagne)
        top+=.20
    slab(x,y,top,w*.46,d*.46,.13,steel)
    for j in [-1,1]:
        slab(x+j*w*.13,y,top+.13,w*.17,d*.29,.074,ash)
    if landmark or h>6:
        mast=.38+rand()*.55
        slab(x,y,top+.204,.027,.027,mast,steel)
        slab(x,y,top+.204+mast,.054,.054,.059,red)

waterfront(1)
waterfront(-1)

# Blocks on a street grid, with a low riverfront, two commercial centres,
# a central view corridor and a clear boulevard leading off the bridge.
for row,y in enumerate([5.65,11,17,24,32,41,51,62,74,87]):
    y+=4.5
    pitch = [5,5,6,7,8,9,10,11,12,12][row]
    # Keep through streets at the avenues. Short interior streets can
    # end at a school, park or larger commercial site in the next row.
    block=-10
    while block<10:
        width=2 if row>1 and block not in [-6,-1,3,9] and rand()<.47 else 1
        left,right=block*10+.64,(block+width)*10-.64
        block+=width
        first=block-width
        if first in [-1,0] and row<2:
            cx=(left+right)/2
            slab(cx,y,grade,7.4,3.73,.05,park)
            for j in range(13):
                tree(cx+6.8*(rand()-.5),y+3.2*(rand()-.5),grade+.05)
            continue
        pitch_y=pitch-1.26
        for part in range(width):
            slab(left+(part+.5)*(right-left)/width,y,grade,(right-left)/width,pitch_y,.055,quay)
        if row>1 and rand()<.095:
            for part in range(width):
                cx=left+(part+.5)*(right-left)/width
                slab(cx,y,grade+.055,(right-left)/width-.48,pitch_y-.47,.023,park)
                for j in range(18):
                    tree(cx+(rand()-.5)*7.4,y+(rand()-.5)*(pitch_y-.93),grade+.078)
            continue
        slots_per_block = (3 if row<3 else pick([2,2,3]))*width
        lot = (right-left)/slots_per_block
        for j in range(slots_per_block):
            x = left+lot*(j+.5)
            w = lot*(.62+.24*rand())
            d = (pitch-2.02)*(.60+.36*rand())
            center = 31+.12*y
            cbd = math.exp(-((x-center)/18)**2)+.68*math.exp(-((x+32+.3*y)/21)**2)
            h = (1.06+8.45*cbd+1.19*rand())*(.43+.57*rand())*min(1,.20+.29*row)
            landmark = row==1 and first in [-4,-2,2,3,4] and j==1
            if landmark:
                h = {-4:8.9,-2:5.7,2:8.1,3:12.9,4:9.6}[first]
            if row==0 and j==1 and first%3==1:
                slab(x,y,grade+.055,lot-.24,d,.025,park)
                for off in [-.64,0,.67]: tree(x+off,y,grade+.08)
            else:
                tower(x,y,w,d,h,landmark)
        if row<5:
            for j in range(6*width):
                tree(left+.58+j*1.5,y-(pitch-1.7)/2,grade+.055)
    finish('District '+str(row))


for i in range(15,98):
    slab(0,i,grade+.003,.02,.52,.009,ivory)
for i in range(-119,-76):
    slab(-49,i,grade+.003,.02,.52,.009,ivory)
    for s in [-1,1]:
        slab(-49+s*4.7,i,grade,6.48,1,.027,park)
        tree(-49+s*2.14,i,grade+.027)
finish('Approaches')

# A single swept box girder, crowned road, crash barriers and continuous
# rails share the same station coordinates, including on the two ramps.
stations = [i/4 for i in range(-304,57)]
sweep(stations,span,[(-.98,-.038),(.98,-.038),(.68,-.228),(-.68,-.228)],ash)
sweep(stations,span,rectangle(-.96,.96,-.039,0),tarmac)
for s in [-1,1]:
    edge=s*.911
    sweep(stations,span,rectangle(edge-.052,edge+.052,0,.065),ivory)
    sweep(stations,span,rectangle(edge-.017,edge+.017,.14,.163),steel)
    # On the outside fascia, clear of the girder and the crash barrier.
    sweep(stations,span,rectangle(s*.985-.015,s*.985+.015,-.102,-.041),deckLight)
    sweep(stations,span,rectangle(s*.782-.012,s*.782+.012,0,.009),ivory)
    for i in range(-152,29):
        beam(span(i*.5,edge,.063),span(i*.5,edge,.14),.013,steel)
    for i in range(-75,14,3):
        beam(span(i,edge,.065),span(i,edge,.419),.015,steel)
        beam(span(i,edge,.419),span(i,s*.711,.419),.036,lobby)
for y in range(-76,14):
    beam(span(y,0,.009),span(y+.5,0,.009),.013,ivory)
    if rand()>.39: continue
    side=pick([-1,1])
    line=[y+.18,y+.4,y+.62]
    sweep(line,span,rectangle(side*.39-.096,side*.39+.096,.006,.087),pick([steel,ivory,carbon,rust]))
    sweep([y+.29,y+.51],span,rectangle(side*.39-.082,side*.39+.082,.087,.132),glass[0])
    beam(span(y+.4+side*.226,side*.32,.066),span(y+.4+side*.226,side*.46,.066),.015,white if side<0 else red)

# Paired steel arches and vertical hangers over the shipping channel.
a,b=-41,-12
def rib(y,s,h=0):
    t=(y-a)/(b-a)
    arch=4*t*(1-t)
    return span(y,s*(1.1-.21*arch),5.2*arch-.16+h)
for s in [-1,1]:
    curve=[i*.125 for i in range(a*8,b*8+1)]
    sweep(curve,rib,rectangle(s-.066,s+.066,-.083,.083),ivory)
    # The two faces of each rib are visible from opposite river banks.
    for face in [-1,1]:
        u=s+face*.068
        sweep(curve,rib,rectangle(u-.007,u+.007,-.051,.046),archLight)
    for y in range(a+1,b):
        beam(span(y,s*1.1,-.12),span(y,s*.78,-.12),.061,ash)
        beam(span(y,s*1.1,-.12),rib(y,s),.013,steel)
        if y%2==0:
            beam(rib(y,s,-.18),rib(y,s,-.07),.037,opal)
for y in range(a+4,b-2,3):
    beam(rib(y,-1),rib(y,1),.048,steel)
for y in [-62,-56,-49,a,b,-6,0]:
    foot = grade if y>=coast(span(y).x) or y<=-64 else -.52
    reach=1.27 if y in (a,b) else .83
    sweep([y-.18,y+.18],span,rectangle(-reach,reach,-.376,-.22),ash)
    for s in [-1,1]:
        head=span(y,s*(1.05 if y in (a,b) else .52),-.32)
        beam((head.x,head.y,foot),head,.18 if y in (a,b) else .126,ash)
        beam(head,span(y,s*reach,-.21),.094,ash)
        if foot<0:
            beam((head.x,head.y,.13),(head.x,head.y,.205),.194,pierLight)
            beam((head.x,head.y,head.z-.23),(head.x,head.y,head.z-.14),.19,champagne)
    if y in (a,b):
        sweep([y-.18,y+.18],span,rectangle(-reach,reach,-.22,-.105),ash)
bridge = finish('Estuary')
for obj in scene.objects:
    if obj.type=='MESH':
        obj.scale=(2,2,2.65)

with (folder/'district.bin').open('wb') as file:
    file.write(zlib.compress(instances,9))
print('Instances',len(instances)//16)
for near in [False,True]:
    for obj in scene.objects:
        if obj.type=='MESH':
            obj.hide_render = (obj==bridge) != near
    for night in [False,True]:
        sky.inputs[0].default_value = (.051,.14,.32,1) if night else (.51,.72,1,1)
        sky.inputs[1].default_value = .58 if night else 1.12
        sun.data.energy = .27 if night else 5
        sun.data.color = (.22,.58,1) if night else (1,.84,.68)
        for socket, energy in lights:
            socket.default_value = energy if night else energy*.003
        name = ('viaduct' if near else 'bank')+('-night' if night else '-day')
        scene.render.filepath = str((folder/(name+'.webp')).absolute())
        bpy.ops.render.render(write_still=True)
