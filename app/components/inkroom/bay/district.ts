import * as T from 'three'
import type { BayWeather } from './valley-clouds'
import { hinterland } from './highlands'
import { bankZ, waterLevel } from './survey'
import { shadowFragment, shadowVertex, castCoordinates, receiveSun } from './shadows'

// Same material order as scripts/art/bay.py. Intensities below are in linear space.
const palette=[0x506175,0x92a1aa,0xe7d4ad,0x273748,0xad3419,
  0x193348,0x2e6176,0x254364,0x635244,0x578196,
  0x40e9ff,0xdfeeff,0xffbb68,0xff6b19,0xff282c,0xff1961,0x228aff,
  0xa5a49b,0x454a50,0x486247,0x345337,0x476a46,0x587444,
  0xad6a4d,0xdbc2a0,0xae8154,0x338989,0x445167,
  0xffb467,0xf49c62,0xccddff,0xffe1be,0xa6b0d4,0xffb262,
  0xffce8c,0xb1e5e6,0x67b8fd,0xffc780,0x8bceff,0xffac52]

const emission=[
  0,0,0,0,0, 0,0,0,0,0,
  .53,.48,.81,1.1,1.72,.71,.74, // legacy lamps and markers
  0,0,0,0,0,0, 0,0,0,0,0,
  .93,.24,1.04,.92,.32,1.52,     // apartments, offices, retail
  .97,.87,.84,1.38,1.05,1.2,    // crowns, arches, deck, piers
]

function chamferedBox(){
  const points=new T.Shape()
  points.moveTo(-.4,-.5)
  for(const [x,y] of [[.4,-.5],[.5,-.4],[.5,.4],[.4,.5],[-.4,.5],[-.5,.4],[-.5,-.4]] as const)
    points.lineTo(x,y)
  points.closePath()
  // Extrude along the building's vertical axis.
  return new T.ExtrudeGeometry(points,{depth:1,bevelEnabled:false}).translate(0,0,-.5)
}

export function district(group:T.Group,model:ArrayBuffer,state:BayWeather){
  const { night,horizon,solar,sunDir,sunLight,skyLight }=state
  hinterland(group,state)
  const records=new Int16Array(model)
  const counts=[0,0,0,0,0]
  for(let i=0;i<records.length;i+=8){
    const k=records[i]!&255
    counts[k]=counts[k]!+1
  }
  const material=new T.ShaderMaterial({
    uniforms:{night,horizon,solar,sunDir,sunLight,skyLight,emission:{value:emission}},
    vertexShader:`
      ${shadowVertex}
      centroid varying vec3 world,albedo,n;
      varying vec2 fixture;
      attribute float surfaceId;
      #ifndef USE_INSTANCING
        attribute vec3 pigment;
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
        n=normalize(transpose(inverse(mat3(m)))*normal);
        ${castCoordinates}
        float seed=0.;
        #ifdef USE_INSTANCING
          vec3 site=instanceMatrix[3].xyz;
          seed=fract(dot(fract(site*vec3(.1031,.11369,.13787)),vec3(13.71,57.37,29.74)));
        #endif
        fixture=vec2(surfaceId,seed);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      ${shadowFragment}
      centroid varying vec3 world,albedo,n;
      varying vec2 fixture;
      uniform float night;
      uniform vec3 solar;
      uniform float emission[${emission.length}];
      uniform vec3 horizon,sunDir,sunLight,skyLight;
      void main(){
        vec3 v=normalize(cameraPosition-world);
        // Subpixel cables can extrapolate the normal outside the triangle
        // under MSAA. Bound the specular lobe before it reaches the HDR mips.
        vec3 normalDir=n*inversesqrt(max(dot(n,n),.000001));
        float sun=clamp(dot(normalDir,sunDir),0.,1.)*sunlight();
        float reflection=pow(clamp(dot(reflect(-sunDir,normalDir),v),0.,1.),48.);
        float glass=pow(1.-clamp(dot(normalDir,v),0.,1.),3.);
        float h=clamp((world.y-(${waterLevel}))*.15,0.,1.);
        float haze=smoothstep(139.,355.,length(cameraPosition-world));
        vec3 sky=mix(mix(horizon,skyLight*vec3(.12,.43,.91),.76),vec3(.029,.044,.122),night);
        vec3 diffuse=(albedo*(.18+.31*h)*skyLight+(.017+.24*glass)*sky)*(1.-night*.82);
        diffuse+=sunLight*sun*(albedo*2.3+reflection*(1.-.92*abs(normalDir.y)));
        int id=int(fixture.x+.5);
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
            +sunLight*reflection*.61;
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
          }else if(id==12){
            // Lamps along the promenade. Adjacent stretches share a colour.
            gate=smoothstep(.025,.52,night);
            float pier=smoothstep(.22,.94,cos(world.x*.36));
            light=2.2+2.9*pier;
          }else if(id>=37){
            gate=smoothstep(.055,.68,night);
          }else if(id==33){
            gate=smoothstep(.03,.54,night);
          }
          vec3 lamp=mix(vec3(dot(albedo,vec3(.2126,.7152,.0722))),albedo,.84);
          if(id==12)lamp=mix(vec3(1.,.56,.22),vec3(.84,.88,1.),.5+.5*sin(world.x*.18));
          color=mix(diffuse,lamp*light,gate);
        }
        float ground=exp(-max(0.,world.y-(${waterLevel}))*.78);
        vec3 quay=mix(vec3(1.,.46,.18),vec3(.32,.45,1.),.5+.5*sin(world.x*.143));
        color+=night*ground*quay*(.029+.027*cos(world.x*.78));
        color=mix(color,sky,.003+haze*haze*.245);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  })
  function place(mesh:T.Mesh){
    mesh.rotation.x=-Math.PI/2
    mesh.position.set(0,waterLevel,bankZ)
    mesh.scale.set(2,2,2.65)
    mesh.castShadow=true
    receiveSun(mesh)
    group.add(mesh)
    return mesh
  }
  const meshes=[new T.BoxGeometry(),chamferedBox(),new T.CylinderGeometry(1,1,1,6),
    null,new T.IcosahedronGeometry(.5,0)].map((geo,k)=>{
    if(!geo)return null
    const count=counts[k]!
    geo.setAttribute('surfaceId',new T.InstancedBufferAttribute(new Float32Array(count),1))
    const mesh=new T.InstancedMesh(geo,material,count)
    place(mesh)
    return mesh
  })
  // Paired cross sections share vertices along each sweep. No overlapping
  // boxes, cracks on the outside of bends, or normals broken at each joint.
  const points=new Float32Array(counts[3]!*6)
  const pigment=new Float32Array(points.length)
  const ids=new Float32Array(counts[3]!*2)
  const faces:number[]=[]
  const paint=palette.map(value=>new T.Color(value))
  const m=new T.Matrix4(),q=new T.Quaternion(),origin=new T.Vector3(),end=new T.Vector3()
  const up=new T.Vector3(0,1,0),scale=new T.Vector3()
  const index=counts.map(()=>0)
  for(let i=0;i<records.length;i+=8){
    const kind=records[i]!&255
    let id=records[i]!>>8
    const j=index[kind]!
    index[kind]=j+1
    origin.fromArray(records,i+1).multiplyScalar(1/256)
    if(kind===2 || kind===3)end.fromArray(records,i+4).multiplyScalar(1/256)
    if(kind===3){
      const v=j*2
      origin.toArray(points,v*3)
      end.toArray(points,v*3+3)
      paint[id]!.toArray(pigment,v*3)
      paint[id]!.toArray(pigment,v*3+3)
      ids[v]=ids[v+1]=id
      if(!records[i+7])faces.push(v-2,v-1,v+1,v-2,v+1,v)
      continue
    }
    const mesh=meshes[kind]!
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
    mesh.setColorAt(j,paint[id]!)
    mesh.geometry.getAttribute('surfaceId').setX(j,id)
  }
  const surface=new T.BufferGeometry()
  surface.setAttribute('position',new T.BufferAttribute(points,3))
  surface.setAttribute('pigment',new T.BufferAttribute(pigment,3))
  surface.setAttribute('surfaceId',new T.BufferAttribute(ids,1))
  surface.setIndex(faces)
  surface.computeVertexNormals()
  place(new T.Mesh(surface,material))
}
