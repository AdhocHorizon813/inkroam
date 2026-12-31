import * as T from 'three'
import { cloudDeck, valleyClouds, type BayWeather } from './valley-clouds'
import { glazingGLSL, roofMap } from './glazing'
import { cloudReceiver } from './cloud-shadows'
import { hinterland } from './highlands'
import { walkingSurface } from './ground'
import { streetTrees, treeRecord } from './street-trees'
import { puddleMap } from './puddles'
import { surveyGLSL, bankZ, waterLevel } from './survey'
import { shadowFragment, shadowVertex, castCoordinates, receiveSun } from './shadows'

// Same material order as scripts/art/bay.py. Intensities below are in linear space.
const palette=[0x506175,0x92a1aa,0xe7d4ad,0x273748,0xad3419,
  0x193348,0x2e6176,0x254364,0x635244,0x578196,
  0x40e9ff,0xdfeeff,0xffbb68,0xff6b19,0xff282c,0xff1961,0x228aff,
  0xa5a49b,0x454a50,0x486247,0x345337,0x476a46,0x587444,
  0xad6a4d,0xdbc2a0,0xae8154,0x338989,0x445167,
  0xffb467,0xf49c62,0xccddff,0xffe1be,0xa6b0d4,0xffb262,
  0xffce8c,0xb1e5e6,0x67b8fd,0xffc780,0xffd6a4,0xffac52,
  0x266cb5,0x229595,0xcc9342]

const emission=[
  0,0,0,0,0, 0,0,0,0,0,
  .53,.48,.81,1.1,1.72,.71,.74, // legacy lamps and markers
  0,0,0,0,0,0, 0,0,0,0,0,
  .93,.24,1.04,.92,.32,1.52,     // apartments, offices, retail
  .97,.87,.84,1.38,1.05,1.2,    // crowns, arches, street lamps, piers
  0,0,0,                         // cobalt, lagoon and gold curtain walls
]

// Rasterise lamp footprints once in the same plan as the packed survey.
// Keeping these attached to their actual heads avoids camera-relative strips
// and thousands of point lights. Bridge heads light the deck, not the water.
function streetLighting(records:Int16Array){
  const size=2048,texels=size/256
  const pixels=new Uint8Array(size*size)
  for(let i=0;i<records.length;i+=8){
    if(records[i]!==((38<<8)|2))continue
    const u=size/2+(records[i+1]!+records[i+4]!)*texels/512
    const v=size/2+(records[i+2]!+records[i+5]!)*texels/512
    const radius=texels*.93
    for(let y=Math.floor(v-radius);y<v+radius;y++){
      for(let x=Math.floor(u-radius);x<u+radius;x++){
        const d2=((x+.5-u)**2+(y+.5-v)**2)/(radius*radius)
        if(d2>=1)continue
        const j=y*size+x
        pixels[j]=Math.min(255,pixels[j]!+Math.round(255*(1-d2)**2/(1+3*d2)))
      }
    }
  }
  const map=new T.DataTexture(pixels,size,size,T.RedFormat)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

function chamferedBox(){
  const points=new T.Shape()
  points.moveTo(-.4,-.5)
  for(const [x,y] of [[.4,-.5],[.5,-.4],[.5,.4],[.4,.5],[-.4,.5],[-.5,.4],[-.5,-.4]] as const)
    points.lineTo(x,y)
  points.closePath()
  // Extrude along the building's vertical axis.
  return new T.ExtrudeGeometry(points,{depth:1,bevelEnabled:false}).translate(0,0,-.5)
}

// Share each corner across three faces. For flat interpolation in WebGL2,
// both triangles of a face must end at its designated normal-bearing corner.
function facadeBox(){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([
    -1,-1,-1, 1,-1,-1, -1,1,-1, 1,1,-1,
    -1,-1, 1, 1,-1, 1, -1,1, 1, 1,1, 1,
  ],3))
  geo.scale(.5,.5,.5)
  geo.setAttribute('normal',new T.Float32BufferAttribute([
    -1,0,0, 0,-1,0, 0,0,-1, 0,0,0,
    0,0,0, 0,0,1, 0,1,0, 1,0,0,
  ],3))
  geo.setIndex([
    4,6,0, 6,2,0, 5,1,7, 1,3,7,
    5,4,1, 4,0,1, 7,3,6, 3,2,6,
    3,1,2, 1,0,2, 7,6,5, 6,4,5,
  ])
  return geo
}
// Draw only substantial, solid boxes against the resolved terrain depth.
// Use the real transforms, never the bounds of a glazed or curved building.
// A pixel-wide inset keeps samples at MSAA silhouettes and window gaps.
function terrainBlockers(count:number){
  const blockers=new T.InstancedMesh(new T.BoxGeometry(),new T.ShaderMaterial({
    depthWrite:false,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 face;
      void main(){
        face=uv;
        vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*viewMatrix*world;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec2 face;
      void main(){
        if(any(lessThanEqual(min(face,1.-face),1.5*fwidth(face))))discard;
        #include <logdepthbuf_fragment>
        gl_FragColor=vec4(0.);
      }`,
  }),count)
  blockers.renderOrder=1
  return blockers
}

const cityVaryings=`
  centroid varying vec3 world,albedo;
  #ifdef FACADE_BOX
    flat varying vec3 n;
  #else
    centroid varying vec3 n;
  #endif
  flat varying vec2 fixture;
`

export function district(group:T.Group,model:ArrayBuffer,state:BayWeather & {puddleReflections:T.IUniform<boolean>;damp:T.IUniform<number>},skyCapture:T.Texture){
  const mountain=hinterland(group,state)
  const records=new Int16Array(model)
  const sites:number[]=[]
  const counts=[0,0,0,0,0,0,0]
  // A single city-wide box batch forced even an upward-facing camera and
  // every small shadow frustum to transform all 200k+ facade instances.
  // Bin by the two horizontal Int16 survey coordinates (16 units = 320 m).
  const blocks=new Map<number,{count:number;mesh?:T.InstancedMesh}>()
  const blockKey=(i:number)=>(records[i+1]!>>12)+16*(records[i+2]!>>12)
  const solid=(i:number)=>records[i+4]!>=512 && records[i+5]!>=512 && records[i+6]!>=32
  let solidCount=0
  for(let i=0;i<records.length;i+=8){
    if(treeRecord(records,i)){
      sites.push(i)
      i+=24
      continue
    }
    const k=records[i]!&255
    if(k===0){
      if(solid(i))solidCount++
      const key=blockKey(i)
      const block=blocks.get(key)
      if(block)block.count++
      else blocks.set(key,{count:1})
    }
    counts[k]=counts[k]!+1
  }
  const pools=streetLighting(records)
  const retention=puddleMap()
  const roofs=roofMap(records,palette)
  const material=new T.ShaderMaterial({
    defines:{CITY_CLOUDS:1,NO_STORM:1},
    uniforms:{...state,skyCapture:{value:skyCapture},roofs:{value:roofs},emission:{value:emission},pools:{value:pools},
      retention:{value:retention},puddleReflections:state.puddleReflections,dampFilm:state.damp},
    vertexShader:`
      ${shadowVertex}
      ${surveyGLSL}
      ${cityVaryings}
      attribute float surfaceId;
      #ifndef USE_INSTANCING
        attribute vec3 pigment;
        attribute float stripSeed;
      #endif
      void main(){
        #ifdef USE_INSTANCING
          mat4 m=modelMatrix*instanceMatrix;
          albedo=instanceColor;
        #else
          mat4 m=modelMatrix;
          albedo=pigment;
        #endif
        world=(m*vec4(position,1.)).xyz;
        #ifdef FACADE_BOX
          // Axis-aligned in the survey. The model rotates Z up into Y up.
          n=vec3(normal.x,normal.z,-normal.y);
        #else
          n=normalize(transpose(inverse(mat3(m)))*normal);
          ${castCoordinates}
        #endif
        float seed;
        #ifdef USE_INSTANCING
          vec3 site=instanceMatrix[3].xyz;
          seed=fract(dot(fract(site*vec3(.1031,.11369,.13787)),vec3(13.71,57.37,29.74)));
        #else
          seed=stripSeed;
        #endif
        fixture=vec2(surfaceId,seed);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        #include <logdepthbuf_vertex>
        world=surveyPoint(world);
      }`,
    fragmentShader:`
      ${shadowFragment}
      ${cloudReceiver}
      ${valleyClouds}
      ${cloudDeck}
      ${cityVaryings}
      uniform float linked;
      uniform sampler2D pools,retention;
      uniform bool puddleReflections;
      uniform bool streetSnow;
      uniform float dampFilm;
      uniform float emission[${emission.length}];
      uniform vec3 sunDir,leaves;
      ${glazingGLSL}
      // Visibility only up to this facade. At skyline scale many window
      // fragments share a pixel, so integrate extinction first and shade
      // once at its weighted depth instead of tracing shadows per sample.
      vec3 throughCumulus(vec3 color,vec3 ray,float dist){
        vec3 eye=surveyPoint(cameraPosition)*km;
        eye.y-=(${waterLevel})*km;
        float end=min(79.,dist*km);
        float bend=.5*end*end/earth;
        vec2 range=slab(eye.y,ray.y,1.10-summerDrop-bend,summerTop-summerDrop,end);
        if(range.y<=range.x)return color;
        // Keep the last strata tied to the facade as the camera moves.
        // Even when the eye is in clear air, the surface may be immersed.
        float fine=cloudDetail();
        float stepNear=mix(.105,.048,fine);
        float split=max(range.x,range.y-6.*stepNear);
        float budget=mix(10.,18.,fine);
        float stepFar=max((split-range.x)/budget,1.35*stepNear);
        float pass=1.;
        vec4 moment=vec4(0.);
        float t=range.x;
        for(int i=0;i<24;i++){
          if(t>=range.y || pass<.01)break;
          float stop=t<split?split:range.y;
          float stride=t<split?stepFar:stepNear;
          float nextT=stop-t<=stride+.00001?stop:t+stride;
          float stepD=nextT-t;
          float d=t+.5*stepD;
          vec3 p=eye+ray*d;
          p.y+=.5*d*d/earth;
          float age,extinction;
          vec3 puff=viewCumulus(p,fine*(1.-smoothstep(14.,43.,d)),d,ray.y>=0.,age,extinction);
          t=nextT;
          if(puff.z>stepD)t=min(stop,d+puff.z);
          if(extinction<.0005)continue;
          float next=pass*exp(-extinction*stepD);
          moment+=(pass-next)*vec4(d,puff.xy,age);
          pass=next;
        }
        if(pass>.9999)return color;
        moment/=1.-pass;
        float lunar=smoothstep(.65,.99,night);
        vec3 light=normalize(mix(vec3(solar.x,max(.025,solar.y),solar.z),moon,lunar));
        float mu=clamp(dot(ray,light),-1.,1.);
        float phase=.72*phaseHG(mu,.53)+.28*phaseHG(mu,-.24);
        vec3 center=eye+ray*moment.x;
        center.y+=summerDrop+.5*moment.x*moment.x/earth;
        vec3 source=summerLight(center,moment.yz,moment.w,light,phase,cloudLight(lunar),horizon,moment.x);
        source=mix(source,overcast(ray),.75*climate.x);
        return mix(source,color,pass);
      }
      void main(){
        #include <logdepthbuf_fragment>
        vec3 v=normalize(surveyPoint(cameraPosition)-world);
        // Subpixel cables can extrapolate the normal outside the triangle
        // under MSAA. Bound the specular lobe before it reaches the HDR mips.
        vec3 normalDir=n*inversesqrt(max(dot(n,n),.000001));
        float distanceToEye=length(surveyPoint(cameraPosition)-world);
        float transmission=cloudSun(world);
        float sun=clamp(dot(normalDir,sunDir),0.,1.)*transmission;
        if(sun>0.){
          #ifdef FACADE_BOX
            sun*=streetSunlight(distanceToEye,origin+(world-origin)*surveyScale,normalDir);
          #else
            sun*=streetSunlight(distanceToEye);
          #endif
        }
        float reflection=pow(clamp(dot(reflect(-sunDir,normalDir),v),0.,1.),48.);
        float glass=pow(1.-clamp(dot(normalDir,v),0.,1.),3.);
        float elevation=world.y-(${waterLevel});
        float h=clamp(elevation*.15,0.,1.);
        float haze=smoothstep(119.,355.,distanceToEye);
        vec3 sky=mix(mix(horizon,skyLight*vec3(.12,.43,.91),.76),vec3(.029,.044,.122),night);
        vec3 diffuse=(albedo*(.18+.31*h)*skyLight+(.017+.24*glass)*sky)*(1.-night*.82);
        diffuse+=sunLight*sun*(albedo*2.3+reflection*(1.-.92*abs(normalDir.y)));
        int id=int(fixture.x+.5);
        if(id>=19 && id<=22)diffuse*=leaves;
        float light=emission[id];
        float variation=fixture.y;
        bool windowPane=(id>=28 && id<=32);
        bool glazing=(id>=5 && id<=9) || id==26 || id==27;
        if(glazing || windowPane){
          // Glass picks up the sky above the opposite bank. Window inserts
          // stay in the same family as their curtain wall in direct sun.
          vec3 pane=windowPane ? vec3(.032,.076,.117)*(.63+.8*variation) : albedo;
          float facing=abs(normalDir.z);
          float rise=smoothstep(-5.,26.,world.y);
          vec3 reflected=mix(horizon,sky,.27+.62*rise);
          diffuse=pane*(.28+.55*sun)*skyLight*(1.-.69*night)
            +reflected*(.024+.20*rise*rise)*(.34+.66*facing)*(1.-night)
            +night*vec3(.009,.009,.022)*(.33+.67*rise)*(.40+.60*facing)
            +sunLight*reflection*transmission*.61;
        }
        if(id>=40 && abs(normalDir.y)<.6){
          diffuse=curtainWall(id,world,normalDir,v,sun,reflection*transmission);
        }
        vec3 color=diffuse;
        if(light>0.){
          float gate=smoothstep(.16,.84,night);
          if(windowPane){
            // Offices empty earlier than apartments. Use the solar hour
            // angle so midnight wraps smoothly and pausing freezes the city.
            float late=1.-smoothstep(.08,.78,solar.x);
            float occupied=id>=30 ? .95-.66*late : .98-.46*late;
            gate=smoothstep(.04+.19*variation,.43+.32*variation,night)
              *(1.-smoothstep(occupied-.09,occupied+.09,variation));
            light*=.49+.94*fract(variation*9.41);
            if(variation<.14)gate*=smoothstep(-.86,-.52,sin(variation*930.+seconds*.098));
          }else if(id==12){
            // Lamps along the promenade. Adjacent stretches share a colour.
            gate=smoothstep(.025,.52,night);
            float pier=smoothstep(.22,.94,cos(world.x*.36));
            light=2.2+2.9*pier;
          }else if(id==38){
            light=3.5;
            gate=smoothstep(.05,.6,night);
          }else if(id>=37){
            gate=smoothstep(.055,.68,night);
          }else if(id==33){
            gate=smoothstep(.03,.54,night);
          }
          vec3 lamp=mix(vec3(dot(albedo,vec3(.2126,.7152,.0722))),albedo,.84);
          if(id==14)light*=.29+.71*smoothstep(.65,.94,sin(seconds*3.1+world.x));
          if(id==12)lamp=mix(vec3(1.,.56,.22),vec3(.84,.88,1.),.5+.5*sin(world.x*.18));
          color=mix(diffuse,lamp*light,gate);
        }
        float puddle=0.,groove=0.,rim=0.;
        if((id==17 || id==18 || id==19) && normalDir.y>.6){
          if(id==17 && distanceToEye<35.){
            // Staggered granite paving, with filtered joints at grazing angles.
            vec2 tile=world.xz*vec2(8.,16.);
            vec2 px=max(fwidth(tile),vec2(.001));
            tile.x+=.5*mod(floor(tile.y),2.);
            float grain=fract(dot(floor(tile),vec2(.7231,.3275)));
            vec2 joint=1.-smoothstep(vec2(0.),px+.009,abs(fract(tile+.5)-.5));
            float seam=max(joint.x,joint.y);
            float clear=1.-smoothstep(.12,.85,max(px.x,px.y));
            color*=1.+(.08*(grain-.5)-.26*seam)*clear;
            groove=(3.6*seam+3.*(.5-grain))*clear;
          }
          vec2 uv=vec2(.5)+vec2(world.x,${bankZ}.-world.z)/512.;
          float pool=texture2D(pools,uv).r;
          color+=smoothstep(.05,.6,night)*vec3(.19,.114,.054)*pool;
          // Only the horizontal granite and asphalt of the two banks hold
          // water. Sample in survey coordinates (one unit = ten metres).
          if(puddleReflections && detail>.5 && climate.z>.01 && id!=19 &&
             normalDir.y>.995 && elevation>.59 && elevation<.77 && distanceToEye<71.){
            vec2 plan=world.xz*.25;
            if(id==18)plan=plan*vec2(.84,1.31)+.37;
            float capacity=texture2D(retention,plan).r*255.;
            // Break up the shoreline at centimetre scales. The fine octave
            // can erode a pool's edge but cannot flood a local high point.
            float rough=texture2D(retention,plan.yx*7.63).r;
            float dry=1.-climate.z;
            float depth=capacity+groove*smoothstep(0.,6.,capacity)-(1.8+72.*dry*dry)-min(4.,rough*32.);
            float edge=clamp(fwidth(depth)*.48,.38,3.);
            float fade=smoothstep(.04,.4,climate.z)*(1.-smoothstep(42.,71.,distanceToEye));
            puddle=smoothstep(-edge,1.85+edge,depth)*smoothstep(0.,2.,capacity)*fade;
            rim=smoothstep(-4.,.2,depth)*smoothstep(.5,4.,capacity)*fade*(1.-puddle);
          }
        }
        float upward=smoothstep(.55,.95,normalDir.y);
        if(light==0.){
          float damp=upward*max(climate.z,(id==17 || id==18)?dampFilm:0.)*linked;
          if((id==17 || id==18) && detail>.5 && puddleReflections){
            // Porous damp substrate, saturated rim and smooth water layer.
            color=mix(color,color*.61+sky*(.018+.075*glass),damp);
            color*=1.-.22*rim;
            if(puddle>0.){
              vec2 uv=.5-.5*v.xz/(1.+abs(v.y));
              vec3 reflectedSky=textureLod(skyCapture,uv,0.).rgb;
              float fresnel=.075+.72*pow(1.-abs(v.y),4.);
              color=mix(color,mix(.67*color,reflectedSky,fresnel),puddle);
            }
          }else color=mix(color,color*.58+sky*(.07+.26*glass),damp);
          if(streetSnow && climate.w>0. && upward>0.){
            float cover=climate.w*(id==18 ? .35 : .92);
            if(distanceToEye<40. && (id==17 || id==18 || id==19)){
              // Stationary drifts fill joints and low spots first. Asphalt
              // stays exposed longer than the footpath and planting beds.
              float drift=noise(world.xz*.42);
              float hollow=textureLod(retention,world.xz*.25,0.).r;
              float load=climate.w*(id==18?.69:1.)+.21*hollow+.013*groove;
              float snow=smoothstep(.06,.73,load+.63*(drift-.5))*smoothstep(0.,.25,climate.w);
              cover=mix(snow,cover,smoothstep(22.,40.,distanceToEye));
              puddle*=1.-cover;
            }
            color=mix(color,vec3(.78,.86,.95)*skyLight*(.86-.73*night)+sunLight*sun*.33,cover*upward);
          }
        }
        color=mix(color,sky,airDepth*(.003+haze*haze*.245));
        if(cumulus>0. && distanceToEye*climate.y<7.)color=throughCumulus(color,-v,distanceToEye);
        color=bayFog(color,distanceToEye,night,climate.y);
        // Carry coverage through the opaque HDR pass. The final resolve
        // uses exactly this footprint, even along MSAA material boundaries.
        gl_FragColor=vec4(color,1.-puddle);
        #include <colorspace_fragment>
      }`,
  })
  function align(mesh:T.Mesh){
    mesh.rotation.x=-Math.PI/2
    mesh.position.set(0,waterLevel,bankZ)
    mesh.scale.set(2,2,2.65)
  }
  const blockers=terrainBlockers(solidCount)
  align(blockers)
  mountain.surfaces.add(blockers)
  let blockerIndex=0
  function place(mesh:T.Mesh,parent=group){
    align(mesh)
    mesh.castShadow=true
    receiveSun(mesh)
    parent.add(mesh)
    return mesh
  }
  function batch(geo:T.BufferGeometry,count:number,parent=group,shader=material){
    geo.setAttribute('surfaceId',new T.InstancedBufferAttribute(new Float32Array(count),1))
    const mesh=new T.InstancedMesh(geo,shader,count)
    place(mesh,parent)
    return mesh
  }
  const facade=new T.ShaderMaterial({
    vertexShader:material.vertexShader,fragmentShader:material.fragmentShader,
    uniforms:{...material.uniforms},defines:{...material.defines,FACADE_BOX:1},
  })
  for(const block of blocks.values()){
    block.mesh=batch(facadeBox(),block.count,group,facade)
    block.count=0
  }
  const meshes=[null,chamferedBox(),new T.CylinderGeometry(1,1,1,6),
    null,new T.IcosahedronGeometry(.5,0)].map((geo,k)=>geo && counts[k]?batch(geo,counts[k]!):null)
  const classic=new T.Group(),detailed=new T.Group()
  classic.visible=false
  group.add(classic,detailed)
  const trunks=batch(new T.CylinderGeometry(1,1,1,6),sites.length,classic)
  const crowns=batch(new T.IcosahedronGeometry(.5,0),sites.length*3,classic)
  // Paired cross sections share vertices along each sweep. No overlapping
  // boxes, cracks on the outside of bends, or normals broken at each joint.
  // Blender facade faces join the ribbon mesh, with no per-building draw calls.
  const pairs=counts[3]!+counts[6]!
  const points=new Float32Array(pairs*6)
  const pigment=new Float32Array(points.length)
  const ids=new Float32Array(pairs*2)
  const seeds=new Float32Array(ids.length)
  let stripSeed=0
  const faces:number[]=[]
  const paint=palette.map(value=>new T.Color(value))
  const m=new T.Matrix4(),q=new T.Quaternion(),origin=new T.Vector3(),end=new T.Vector3()
  const up=new T.Vector3(0,1,0),scale=new T.Vector3()
  const anchor=new T.Vector3(),localScale=new T.Vector3(1/20,1/20,1/26.5).multiplyScalar(1/128)
  const index=counts.map(()=>0)
  let pair=0
  let tree=-1
  for(let i=0;i<records.length;i+=8){
    if(i===sites[tree+1])tree++
    const part=tree<0?4:(i-sites[tree]!)/8
    const kind=records[i]!&255
    let id=records[i]!>>8
    const block=kind===0?blocks.get(blockKey(i)):undefined
    const j=block?block.count++:part===0?tree:part<4?tree*3+part-1:index[kind]!
    if(part>=4)index[kind]=j+1
    if(kind===5){
      anchor.fromArray(records,i+1).multiplyScalar(1/256)
      continue
    }
    if(kind===6){
      origin.fromArray(records,i+1).multiply(localScale).add(anchor)
      end.fromArray(records,i+4).multiply(localScale).add(anchor)
    }else origin.fromArray(records,i+1).multiplyScalar(1/256)
    if(kind===2 || kind===3)end.fromArray(records,i+4).multiplyScalar(1/256)
    if(kind===3 || kind===6){
      const v=pair++*2
      origin.toArray(points,v*3)
      end.toArray(points,v*3+3)
      paint[id]!.toArray(pigment,v*3)
      paint[id]!.toArray(pigment,v*3+3)
      ids[v]=ids[v+1]=id
      // Both triangles of each window share a single occupancy state.
      const flag=records[i+7]!
      if(flag>0){
        // One seed across a twisted glass wall, independent seeds for punched windows.
        const seed=kind===6 && id>=40 ? index[5]! : j
        stripSeed=(seed*.61803398875)%1
      }
      seeds[v]=seeds[v+1]=stripSeed
      if(flag===0)faces.push(v-2,v-1,v+1,v-2,v+1,v)
      if(flag<0)faces.push(v-2,v-1,v)
      continue
    }
    const mesh=block?block.mesh!:part===0?trunks:part<4?crowns:meshes[kind]!
    if(kind===2){
      // Light the diagonal braces on the taller atriums and the lanterns
      // already modelled on each quay. Leave structural piers unlit.
      const brace=id===1 && origin.z>3 && end.z>3 && Math.abs(origin.x-end.x)>.5
      if(brace && origin.x<0)id=35
      const radius=records[i+7]!/2048*(id===12 ? 1.48 : 1)
      scale.set(radius,origin.distanceTo(end),radius)
      origin.lerp(end,.5)
      q.setFromUnitVectors(up,end.sub(origin).normalize())
    }else{
      scale.fromArray(records,i+4).multiplyScalar(1/2048)
      q.identity()
    }
    mesh.setMatrixAt(j,m.compose(origin,q,scale))
    if(block && solid(i))blockers.setMatrixAt(blockerIndex++,m)
    mesh.setColorAt(j,paint[id]!)
    mesh.geometry.getAttribute('surfaceId').setX(j,id)
  }
  // Include the complete extents of objects crossing a block boundary.
  for(const {mesh} of blocks.values()){
    mesh!.computeBoundingBox()
    mesh!.boundingSphere=mesh!.boundingBox!.getBoundingSphere(new T.Sphere())
  }
  const surface=new T.BufferGeometry()
  surface.setAttribute('position',new T.BufferAttribute(points,3))
  surface.setAttribute('pigment',new T.BufferAttribute(pigment,3))
  surface.setAttribute('surfaceId',new T.BufferAttribute(ids,1))
  surface.setAttribute('stripSeed',new T.BufferAttribute(seeds,1))
  surface.setIndex(faces)
  surface.computeVertexNormals()
  place(new T.Mesh(surface,material)).userData.disposeRoom=()=>{pools.dispose();roofs.dispose();retention.dispose()}
  const prepareTrees=streetTrees(detailed,records,sites,state)
  return {...mountain,prepareTrees,
    walkFloor:walkingSurface(records,mountain.terrain),
    treeStyle(original:boolean){
      classic.visible=original
      detailed.visible=!original
    },
  }
}
