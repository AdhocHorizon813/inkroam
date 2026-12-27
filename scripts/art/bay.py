"""Blender 4.3, run from project root with -b --factory-startup -Y -P scripts/art/bay.py.
Renders the far buildings and nearer viaduct separately, in exact registration.
Use -- draft to write smaller previews under tmp/ instead of the app assets.
Add geometry to skip the offline plate renders.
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
streetLight=mat('Street lantern',(1,.68,.40),glow=6)
pierLight=mat('Abutment',(1,.53,.18),glow=3.4)

# IDs 40-42 are low-emissivity coatings in the live facade shader.
cobalt=mat('Cobalt curtain wall',(.043,.215,.49),.76,.11)
lagoon=mat('Lagoon curtain wall',(.046,.394,.414),.73,.13)
honey=mat('Sunset curtain wall',(.66,.374,.11),.79,.14)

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

def lamp(x,y,z,dx,dy):
    # 8 m column, inclined outreach and down-facing luminaire. The final
    # beam also defines the photometric centre in the live ground light map.
    beam((x,y,z),(x,y,z+.31),.006,steel)
    beam((x,y,z+.265),(x+dx*.09,y+dy*.09,z+.325),.005,steel)
    beam((x+dx*.07,y+dy*.07,z+.325),(x+dx*.122,y+dy*.122,z+.325),.016,carbon)
    beam((x+dx*.073,y+dy*.073,z+.313),(x+dx*.119,y+dy*.119,z+.313),.012,streetLight)

def inlet(x):
    # Bring the promenade up to the study while keeping the bridge landing.
    t=min(1,max(0,(42-abs(x))/32))
    return -64-20*t*t*(3-2*t)

def waterfront(side):
    def bank(x,d,h):
        return (x,(coast(x) if side==1 else inlet(x))+side*d,h)
    samples=[i*.5 for i in range(-250,251)]
    if side<0: samples.reverse()
    strip(((bank(x,0,grade),(x,105 if side==1 else -124,grade)) for x in reversed(samples)),tarmac)
    # Wall, coping, pedestrian esplanade, planting beds, curb and boulevard.
    for profile,m in [(rectangle(-.07,.07,-.55,.271),ash),
                      (rectangle(-.1,.1,.271,.276),ivory),
                      (rectangle(.07,1.62,grade,.27),quay),
                      (rectangle(1.22,1.61,.27,.31),park),
                      (rectangle(2.95,3.33,grade,.283),quay)]:
        # On the far bank the section's left edge points toward +Y.
        sweep(samples[::-1],bank,profile,m)
    # Leave openings at the ferry landings and follow the curved coping.
    berths=(-30,13,52) if side==1 else ()
    for a,b in zip(samples,samples[1:]):
        if abs(a)>68 or any(abs((a+b)/2-x)<.8 for x in berths): continue
        beam(bank(a,.12,.27),bank(a,.12,.314),.002,steel)
        for h in [.289,.301,.314]:
            beam(bank(a,.12,h),bank(b,.12,h),.0015,bronze if h==.314 else steel)
    for i in range(-121,122):
        x=i+.17*rand()
        if abs(x-span(bank(x,1.4,0)[1]).x)>1.62:
            tree(*bank(x,1.41,.31))
        if i%2==0:
            beam(bank(x,2.27,.252),bank(x+.96,2.27,.252),.011,ivory)
            if abs(x-span(bank(x,1.4,0)[1]).x)>1.62:
                lamp(*bank(x,1.12,.27),0,side)
            if i%4==0:
                for k in [-.33,.33]:
                    # Slatted two-metre benches, 45 cm seat height.
                    for dx in [-.038,.038]:
                        slab(*bank(x+k+dx,.65,.27),.004,.023,.016,steel)
                        beam(bank(x+k+dx,.662,.27),bank(x+k+dx,.666,.305),.0017,steel)
                    for t in [-1,0,1]:
                        slab(*bank(x+k,.65+.008*t,.285),.106,.007,.002,bronze)
                    for h in [.293,.3]:
                        slab(*bank(x+k,.664,h),.106,.003,.005,bronze)
    if side==1:
        # Low terraces follow the river. The orthogonal street grid only
        # starts behind them. Leave a corridor beneath the bridge approach.
        for x in range(-98,100,4):
            y=max(coast(x-2),coast(x),coast(x+2))+3.55
            if abs(x)<4 or y>7.35: continue
            d=7.8-y
            slab(x,y+d/2,grade,3.96,d,.055,park)
            if d>1.35 and rand()>.16:
                tower(x,y+d*.53,2.6+rand()*.7,min(3.2,d*.72),.6+1.44*rand(),False)
            for k in [-1.4,-.68,0,.65,1.45]:
                tree(x+k,y+.22,grade+.055)
        # Recessed ferry halls, floating pontoons and a line of bollards.
        for x in berths:
            edge=coast(x)
            # A covered gangway descends to the ferry's boarding deck.
            def ramp(u,d,h):
                return (x+d,edge-u,.27+(.066-.27)*u/2.5+h)
            sweep([0,2.5],ramp,rectangle(-.56,.56,-.04,0),quay)
            slab(x,edge-2.84,-.08,3.8,.73,.146,quay)
            for dx in [-.46,.46]:
                for dy in [.1,.65,1.22,1.78,2.4]:
                    slab(*ramp(dy,dx,0),.019,.019,.18,steel)
                    beam(ramp(dy,dx*.83,.176),ramp(dy+.09,dx*.83,.176),.005,streetLight)
                for h in [.018,.03,.045]:
                    beam(ramp(0,dx,h),ramp(2.5,dx,h),.0025,bronze)
                beam(ramp(0,dx,.174),ramp(2.5,dx,.174),.007,steel)
                beam(ramp(0,dx*1.25,.178),ramp(2.5,dx*1.25,.178),.004,lobby)
            sweep([0,2.5],ramp,rectangle(-.59,.59,.18,.193),ivory)
            # Covered waiting bays, warm downlights, rubber fenders.
            for sign in [-1,1]:
                u=x+sign*1.14
                for offset in [-.51,0,.51]:
                    slab(u+offset,edge-2.58,.066,.014,.014,.128,steel)
                slab(u,edge-2.74,.194,1.21,.49,.012,ivory)
                for dx in [-.4,0,.4]:
                    beam((u+dx-.09,edge-2.96,.187),(u+dx+.09,edge-2.96,.187),.005,streetLight)
                slab(u,edge-2.987,.194,1.21,.006,.009,lobby)
                for k in range(9):
                    slab(u+(k-4)*.145,edge-2.74,.206,.008,.49,.004,steel)
                slab(u,edge-2.66,.081,.84,.028,.003,bronze)
                for offset in [-.32,.32]:
                    slab(u+offset,edge-2.66,.066,.012,.026,.015,steel)
                for offset in [-.58,0,.58]:
                    beam((u+offset,edge-3.22,-.08),(u+offset,edge-3.22,.065),.018,carbon)
            for dx in [-1.71,-1,1,1.71]:
                slab(x+dx,edge-3.11,.066,.028,.024,.024,carbon)
            for sign in [-1,1]:
                for dx in [.6,1.3,1.85]:
                    beam((x+sign*dx,edge-2.5,.066),(x+sign*dx,edge-2.5,.117),.003,steel)
                for h in [.088,.115]:
                    beam((x+sign*.6,edge-2.5,h),(x+sign*1.85,edge-2.5,h),.003,bronze)
                for dx in [.4,1.84]:
                    u=x+sign*dx
                    slab(u,edge-3.09,.066,.019,.019,.044,steel)
                    beam((u,edge-3.09,.11),(u,edge-3.09,.12),.009,streetLight)
    finish('Riverside '+str(side))

def harbour_tower(x,y,w,d,height,lantern):
    # Survey units are 20 m in plan and 26.5 m in elevation. The curtain
    # wall follows the actual floor plates, including the curved shoulders.
    detail=random.Random(f'harbour:{x}:{y}')
    levels=round(height*26.5/(4.15 if lantern else 3.65))
    step=height/levels
    bays=36 if lantern else 24
    base=grade+.055
    skin=glass[0] if lantern else detail.choice([glass[2],jade,smoke])
    def point(i,floor,offset=0):
        t=floor/levels
        theta=tau*i/bays
        taper=1-.09*t-.26*max(0,(t-.76)/.24)**2 if lantern else 1
        def curve(v): return math.copysign(abs(v)**(.69 if lantern else 1),v)
        return (x+curve(math.cos(theta))*(w*.5*taper+offset),
                y+curve(math.sin(theta))*(d*.5*taper+offset),base+step*floor)
    # The first strip edge runs up the facade. Traverse clockwise so its
    # cross product points out towards the street, including the windows.
    def belt(low,high,offset,m):
        strip(((point(i,low,offset),point(i,high,offset)) for i in range(bays,-1,-1)),m)
    slab(x,y,base,w+.12,d+.12,3*step,bronze,.28)
    slab(x,y,base+.08,w+.13,d+.13,step*1.85,lobby,.28)
    for f in range(3,levels):
        belt(f,f+1,0,skin)
        belt(f,f+.18,.012,steel)
        if f%19==0 or f==levels-1:
            belt(f+.18,f+.93,.014,carbon)
            belt(f+.76,f+.94,.023,champagne if lantern else opal)
            continue
        suite=detail.choice([officeSoft,officeDim,officeCool,officeSoft])
        occupancy=detail.uniform(.06,.58)
        for i in range(bays):
            if detail.random()>occupancy: continue
            strip(((point(j,f+.29,.018),point(j,f+.83,.018)) for j in [i+.93,i+.07]),suite)
    def cap(floor,m):
        strip(((point(i,floor),(x,y,base+step*floor)) for i in range(bays,-1,-1)),m)
    cap(levels,steel)
    for i in range(bays):
        for a,b in [(3,levels*.76),(.76*levels,.89*levels),(.89*levels,levels)]:
            beam(point(i,a,.026),point(i,b,.026),.012,ash if i%4==0 else steel)
        if lantern:
            tip=levels+2.7+1.15*math.cos(4*tau*i/bays)
            beam(point(i,levels,.014),point(i,tip,.014),.032,champagne)
    if lantern:
        belt(levels,levels+2.1,0,gold)
        cap(levels+2.1,bronze)
    else:
        slab(x,y,base+height,w*.49,d*.56,.22,steel)


def masonry(x,y,w,d,h,detail,beacon=False):
    # Piers run past the cornice at each setback. Dark recessed glazing
    # between them makes the pale stone read as vertical fluting.
    stone=limestone if beacon else detail.choice([brick,limestone,ivory])
    base=grade+.055
    floors=max(9,round(h/.136))
    step=h/floors
    cuts=[3,round(floors*.61),round(floors*.81),round(floors*.94),floors] if beacon else [3,round(floors*.72),floors]
    start=0
    for tier,end in enumerate(cuts):
        z=base+start*step
        rise=(end-start)*step
        top=z+rise
        slab(x,y,z,w,d,rise,smoke)
        for axis in [0,1]:
            width,depth=(d,w) if axis else (w,d)
            count=max(3,round(width/(.19 if beacon else .24)))
            cell=width/count
            for side in [-1,1]:
                def trim(u,b,length,thick,height,m,offset):
                    v=side*(depth/2+offset)
                    if axis: slab(x+v,y+u,b,thick,length,height,m)
                    else: slab(x+u,y+v,b,length,thick,height,m)
                for j in range(count+1):
                    u=cell*j-width/2
                    major=j in (0,count) or (beacon and j%3==0)
                    trim(u,z,cell*(.42 if major else .24),.083 if major else .052,
                         rise+(.048 if major else 0),stone,.023)
                    if beacon and major and tier>0:
                        trim(u,top-min(.51,rise),.022,.014,min(.51,rise),champagne,.069)
                for f in range(end-start):
                    level=z+step*f
                    trim(0,level,width,.032,step*.32,stone,.008)
                    for j in range(count):
                        if detail.random()<(.32 if tier else .66):
                            trim((j+.5)*cell-width/2,level+step*.38,cell*.56,.014,
                                 step*.49,detail.choice([flatWarm,flatDim,officeSoft]),.012)
        slab(x,y,top-.055,w+.16,d+.16,.055,stone)
        slab(x,y,top,w+.10,d+.10,.022,bronze)
        if not tier: slab(x,y-d*.5-.12,top-.087,w*.68,.28,.046,bronze)
        w*=.87 if tier==0 else .76
        d*=.85 if tier==0 else .78
        start=end
    if beacon:
        for i in range(4):
            scale=1-.18*i
            slab(x,y,top,w*scale,d*scale,.19,bronze,.2)
            slab(x,y,top+.19,w*scale+.02,d*scale+.02,.047,champagne,.2)
            top+=.237
        slab(x,y,top,.16,.16,.52,champagne)
        beam((x,y,top+.52),(x,y,top+1.39),.021,bronze)
        slab(x,y,top+1.39,.045,.045,.06,red)
    else:
        slab(x,y,top,w*.61,d*.54,.19,bronze)


def curtain(x,y,w,d,h,detail,blade=0):
    # Offset upper volumes and recessed service floors cut the skyline.
    # On the paired landmark, mirrored sloping crowns frame the open slot.
    skin=lagoon if blade else detail.choice([cobalt,cobalt,lagoon,lagoon,honey])
    rim=champagne if skin==honey else opal
    base=grade+.055
    slab(x,y,base,w,d,.39,carbon)
    slab(x,y,base+.11,w+.017,d+.017,.18,lobby)
    cuts=[.39,h] if blade else [.39,h*detail.uniform(.48,.79),h]
    drift=detail.choice([-1,0,1])
    w*=.91
    d*=.92
    for i,(a,b) in enumerate(zip(cuts,cuts[1:])):
        if i:
            x+=drift*w*.067
            w*=.84
            d*=.91
        bottom=base+a
        top=base+b
        slab(x,y,bottom,w,d,b-a,skin)
        slab(x,y,top-.12,w+.03,d+.03,.12,carbon)
        slab(x,y,top-.036,w+.048,d+.048,.036,rim if blade or i else ash)
        # Projecting blade edges and intermittent open mechanical levels.
        for side in [-1,1]:
            for front in [-1,1]:
                slab(x+side*w*.5,y+front*d*.5,bottom,.038,.049,b-a,ash)
            if blade:
                slab(x+blade*w*.5,y+side*d*.5,bottom,.036,.027,b-a,opal)
        # Bronze sun fins on west-facing gold towers; a lighter central
        # spine on each sail to carry the line up to its sloping parapet.
        if skin==honey or blade:
            for side in [-1,1]:
                for j in (range(-3,4) if skin==honey else [-1,1]):
                    slab(x+j*w*(.129 if not blade else .39),y+side*(d/2+.023),
                         bottom,.025,.055,b-a,bronze if not blade else ash)
        for floor in range(14,int((b-a)/.15),17):
            slab(x,y,bottom+floor*.15,w+.04,d+.04,.08,steel)
    if blade:
        low=top+.13
        high=top+1.27
        xl,xr=x-w*.5,x+w*.5
        near,far=y-d*.5,y+d*.5
        zl,zr=(low,high) if blade>0 else (high,low)
        roof=[(xl,near,zl),(xr,near,zr),(xr,far,zr),(xl,far,zl)]
        strip((((u,v,top),(u,v,z)) for u,v,z in reversed(roof+[roof[0]])),cobalt)
        strip([(roof[0],roof[1]),(roof[3],roof[2])],steel)
        for p,q in zip(roof,roof[1:]+roof[:1]):
            beam(p,q,.024,opal)
    else:
        if skin==honey:
            for j in range(3):
                slab(x,y,top+j*.13,w*(.92-.21*j),d*(.91-.18*j),.13,bronze,.2)
        elif drift and h>4.:
            slab(x,y,top,w*.71,d*.67,.23,smoke)
            for j in range(6):
                slab(x+(j-2.5)*w*.115,y,top+.23,.043,d*.66,.18+.036*(j-2.5)*drift,ash)
        else:
            slab(x,y,top,w*.51,d*.56,.18,steel)
            for j in range(5):
                slab(x+(j-2)*w*.106,y,top+.18,.038,d*.5,.065,ash)


def tower(x,y,w,d,h,landmark):
    # Keep the district layout seed independent of extra facade details.
    detail=random.Random(f'{x:.3f}:{y:.3f}')
    # Each lot has its own random stream so adding rear elevations does
    # not change the street plan or the positions of neighbouring towers.
    rand,pick=detail.random,detail.choice
    # Use a separate draw for the street's architectural mix, leaving the
    # original lot stream (and the remaining skyline) intact.
    mix=random.Random(f'block:{x:.3f}:{y:.3f}').random()
    if landmark and (x<-30 or 10<x<20):
        return masonry(x,y,w,d,h if x<0 else 7.55,detail,True)
    if not landmark and h>2.1:
        if mix<(.24 if h>5 else .34):
            return masonry(x,y,w,d,h,detail)
        if mix<.61:
            return curtain(x,y,w,d,h,detail)
    skin=pick(glass)
    edge=pick([carbon,steel,ash,ivory])
    trim=pick([white,gold,ice,blue])
    step=.133 if landmark else pick([.117,.126,.142])
    levels=max(3,round(h/step))
    podium=min(3,levels-2)
    style=detail.choice(['loft','terrace','hotel']) if h<2.8 else detail.choice(['office','terrace','hotel','office','atrium'])
    if landmark:
        style='spire' if 30<x<40 else 'atrium' if x<0 else 'hotel'
    elif h>4 and detail.random()<.105:
        harbour_tower(x,y,w,d,h,False)
        return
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
                bands=max(1,round(height/(2.05 if landmark else 1.14)))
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
            slab(x,y,top+.183,w*size+.016,d*size+.016,.059,rose,.36)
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

# The bridge fans into a meandering boulevard. Minor streets bend more
# gently towards the foothills. The same centreline sets the lot setbacks.
def street(k,y):
    if k==0:
        s=max(0,y-14)
        return 3.55*math.sin(s*.111)**2*math.cos(s*.053-.8)
    if abs(k)>=10: return k*10
    return k*10+1.3*math.sin((y-10)*.093)*math.sin(.87*k+.5)

def road_half(k):
    return .89 if k==0 else .44

def roads():
    for k in range(-9,10):
        half=road_half(k)
        start=14 if k==0 else 8
        path=[i/4 for i in range(start*4,393)]
        def point(y,u,h):
            return (street(k,y)+u,y,grade+h)
        sweep(path,point,rectangle(-half,half,.002,.012),tarmac)
        for side in [-1,1]:
            u=side*(half-.055)
            sweep(path,point,rectangle(u-.009,u+.009,.012,.018),ivory)
            if not k:
                sweep(path,point,rectangle(side*.034-.008,side*.034+.008,.012,.017),ivory)
        for i in range(start,98):
            if k: beam(point(i,0,.018),point(i+.48,0,.018),.006,ash)
            if i%2==0:
                side=1 if i%4==0 else -1
                lamp(*point(i,side*(half+.067),.015),-side,0)
    finish('Boulevards')

roads()

# Skydive's metre-scale buildings replace lots, including the adjoining lot
# where the podium spans two parcels. Reserve them before generating facades.
sites = {}

# Staggered lots follow the bends without intruding into the lanes.
for row,y in enumerate([5.65,11,17,24,32,41,51,62,74,87]):
    y+=4.5
    pitch = [5,5,6,7,8,9,10,11,12,12][row]
    # Keep through streets at the avenues. Short interior streets can
    # end at a school, park or larger commercial site in the next row.
    block=-10
    while block<10:
        width=2 if row>1 and block not in [-6,-2,-1,0,3,9] and rand()<.42 else 1
        pitch_y=pitch-1.26
        cross=[y+pitch_y*i/10 for i in range(-5,6)]
        left=max(street(block,v) for v in cross)+road_half(block)+.19
        right=min(street(block+width,v) for v in cross)-road_half(block+width)-.19
        block+=width
        first=block-width
        if first in [-1,0] and row==0:
            # The ring overlooks the promenade, clear of the wheel and ramp.
            cx=(left+right)/2
            slab(cx,y,grade,right-left,pitch_y,.055,quay)
            if first==0:
                sites['bay-beacon-01']=(3.55,y)
            else:
                sites['bay_Classic_01']=(cx,y)
            for j in range(6):
                tree(left+.6+(right-left-1.2)*j/5,y-1.59,grade+.055)
            continue
        for part in range(width):
            slab(left+(part+.5)*(right-left)/width,y,grade,(right-left)/width,pitch_y,.055,quay)
        if row>1 and first not in [-1,0] and rand()<.048:
            for part in range(width):
                cx=left+(part+.5)*(right-left)/width
                slab(cx,y,grade+.055,(right-left)/width-.48,pitch_y-.47,.023,park)
                for j in range(18):
                    tree(cx+(rand()-.5)*7.4,y+(rand()-.5)*(pitch_y-.93),grade+.078)
            continue
        slots_per_block=max(2,round((right-left)/(3 if row<3 else 3.7)))
        lot = (right-left)/slots_per_block
        for j in range(slots_per_block):
            x = left+lot*(j+.5)
            w = lot*(.62+.24*rand())
            d = (pitch-2.02)*(.60+.36*rand())
            # Low quayside, a continuous midtown behind it, then three
            # overlapping business districts with a saddle at the ramp.
            ridge=max(math.exp(-((x-26-.14*y)/19)**2),
                      .82*math.exp(-((x+15+.09*y)/17)**2),
                      .71*math.exp(-((x+38+.23*y)/16)**2))
            core=math.exp(-((x-.04*y)/48)**4)
            h=(1.45+core*3.55+5.25*ridge+1.32*rand())*(.51+.49*rand())
            h*=min(1,.23+.29*row)*max(.46,1-.011*max(0,y-40))
            # A second pair of business centres wraps the ends of the bay.
            outer=math.exp(-((abs(x)-62)/17)**2)
            h+=outer*(2.8+2.6*rand())*min(1,.16+.28*row)
            if row==0 and j==2 and first in (-2,1,2):
                name={-2:'bay_glass_01',1:'nyc_Stepcrown_01',2:'nyc_modern_01'}[first]
                sites[name]=(x,y)
                continue
            if (row,first) in ((1,-2),(2,1)) and j<2:
                if not j:
                    if row==1:
                        sites['bay-cyber-330']=(x+lot/2-.75,y+.13)
                    else:
                        sites['bay_landmark_360']=(x+lot/2,y+.13)
                continue
            if row==3 and left<0<right and abs(x)<lot*.56:
                # Narrow bronze office block just west of the wheel.
                curtain(x,y,w,d,8.75,random.Random(37))
                continue
            landmark = row==1 and first in [-4,-2,1,3,4] and j==1
            if landmark:
                h = {-4:8.9,-2:10.45,1:6.6,3:10.6,4:7.9}[first]
            if row==2 and first==-1 and j<2:
                side=-1 if j==0 else 1
                curtain(x,y,lot*.70,2.28,8.48 if j==0 else 9.95,
                        random.Random(j),side)
                if j==0:
                    for level in [4.96,7.63]:
                        slab(x+lot/2,y,level,lot*.43,1.13,.26,cobalt)
                        slab(x+lot/2,y,level-.05,lot*.43,1.16,.05,bronze)
                        slab(x+lot/2,y,level+.26,lot*.43,1.16,.032,opal)
                continue
            if row==1 and first==2 and j==0:
                harbour_tower(x,y,lot*.91,2.49,14.65,True)
                continue
            if row==0 and j==1 and first%3==1:
                slab(x,y,grade+.055,lot-.24,d,.025,park)
                for off in [-.64,0,.67]: tree(x+off,y,grade+.08)
            else:
                tower(x,y,w,d,h,landmark)
        if row<5:
            for j in range(6*width):
                tree(left+(j+.5)*(right-left)/(6*width),y-(pitch-1.7)/2,grade+.055)
    finish('District '+str(row))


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
    # Keep the rib wash, but use individual luminaires on the carriageway.
    sweep(stations,span,rectangle(s*.782-.012,s*.782+.012,0,.009),ivory)
    for i in range(-152,29):
        beam(span(i*.5,edge,.063),span(i*.5,edge,.14),.013,steel)
    for i in range(-75,14,2):
        p=span(i,edge,.065)
        normal=span(i,edge-s)-span(i,edge)
        lamp(*p,normal.x,normal.y)
for y in range(-76,14):
    beam(span(y,0,.009),span(y+.5,0,.009),.013,ivory)
# Vehicles follow the packed asphalt strips at runtime (bay/traffic.ts).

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

# Each model has a non-rendering roof-map proxy (kind 5) and local
# face pairs (kind 6). Local 1/128 m coordinates keep the window frames
# and the small lettering on the beacon intact even far from the origin.
def import_building(name, footprint, skin, finishes):
    path=Path('app/components/inkroom/bay')/(name+'.blend')
    with bpy.data.libraries.load(str(path.resolve()),link=False) as (src,dst):
        names=list(src.objects)
        dst.objects=names.copy()
    parts=[]
    for obj in dst.objects:
        scene.collection.objects.link(obj)
    graph=bpy.context.evaluated_depsgraph_get()
    for key,source in zip(names,dst.objects):
        if source.hide_render or source.type not in ('MESH','FONT','CURVE'):
            continue
        obj=source.evaluated_get(graph)
        mesh=obj.to_mesh()
        mesh.transform(obj.matrix_world)
        mesh.calc_loop_triangles()
        # Keep quads paired. Use Blender's tessellation for text and caps.
        polygons=[tuple(f.vertices) for f in mesh.polygons if len(f.vertices)==4]
        polygons.extend(tuple(t.vertices) for t in mesh.loop_triangles
                        if len(mesh.polygons[t.polygon_index].vertices)!=4)
        parts.append((key,[v.co.copy() for v in mesh.vertices],polygons))
        obj.to_mesh_clear()
    for obj in dst.objects:
        scene.collection.objects.unlink(obj)
    bounds=[(min(axis),max(axis)) for axis in zip(*(p for _,points,_ in parts for p in points))]
    center=Vector([(a+b)/2 for a,b in bounds])
    height=bounds[2][1]-bounds[2][0]
    x,y=sites[name]
    scale=(20,20,26.5)
    origin=(x,y,grade+.055+height/(2*scale[2]))
    instance(5,skin,*origin,footprint[0]/20,footprint[1]/20,height/26.5,0)
    for key,points,polygons in parts:
        material=finishes[key] if key in finishes else finishes[key.split('.')[0]]
        start=len(verts)
        local=[tuple(round(t*128) for t in p-center) for p in points]
        verts.extend(tuple(o+t/(128*s) for o,t,s in zip(origin,p,scale)) for p in local)
        for poly in polygons:
            a,b,c=poly[:3]
            d=poly[-1]
            m=material
            if key=='bay_glazing':
                # All six faces of a punched window share one office.
                m=(officeSoft,officeDim,officeCool,smoke,smoke)[(a//8)%5]
            elif key=='nyc_details' and points[a].z>115:
                m=champagne
            instances.extend(struct.pack('<BB7h',6,m,*local[a],*local[b],1))
            instances.extend(struct.pack('<BB7h',6,m,*local[d],*local[c],0 if len(poly)==4 else -1))
            faces.append(tuple(start+i for i in poly))
            slots.append(m)
    finish(name)

import_building('bay-beacon-01',(26,12),ivory,{
    'BAy_BEacon_structure':ivory,'环体':champagne,'立方体':opal,
    '立方体.001':lagoon,'文本':lobby})
import_building('bay-cyber-330',(36,26),cobalt,{
    'cyber-Base':carbon,'立方体':cobalt,'立方体.001':azure,'立方体.002':steel,
    '立方体.003':smoke,'锥体':ice,'立方体.004':azure,'立方体.005':bronze,
    '立方体.006':steel,'立方体.007':ice,'立方体.008':lagoon,'entry-lights':opal})
import_building('bay_landmark_360',(36,36),lagoon,{
    'bay_glass':lagoon,'mullions':ivory,'podium':steel,'skybelts':opal,'entrance':lobby})
import_building('bay_Classic_01',(31,26),limestone,{
    'bay_stone':limestone,'bay_glazing':smoke})
import_building('nyc_Stepcrown_01',(28,22),ivory,{
    'nyc_stone':ivory,'nyc_glazing':honey,'nyc_details':bronze})
for name,skin in [('nyc_modern_01',cobalt),('bay_glass_01',honey)]:
    import_building(name,(30,24),skin,{
        'bay_glass':skin,'bay_mullions':steel,'bay_spandrels':ash,'bay_Podium':bronze})

for obj in scene.objects:
    if obj.type=='MESH':
        obj.scale=(2,2,2.65)

with (folder/'district.bin').open('wb') as file:
    file.write(zlib.compress(instances,9))
print('Instances',len(instances)//16)
if 'geometry' in sys.argv:
    sys.exit(0)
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
