import * as T from 'three'
import type { bayDaylight } from './daylight'
import { bankZ, nearZ, shoreline, waterLevel } from './survey'

const { smoothstep, lerp }=T.MathUtils

// A fixed lattice keeps the watershed identical across quality levels,
// reflection passes and visits to the room.
function sample(x:number,z:number){
  let n=Math.imul(x,1597334677)^Math.imul(z,3812015801)
  n=Math.imul(n^(n>>>16),2246822519)
  return ((n^(n>>>13))>>>0)/2147483648-1
}
function noise(x:number,z:number){
  const a=Math.floor(x),b=Math.floor(z)
  const u=smoothstep(x-a,0,1),v=smoothstep(z-b,0,1)
  return lerp(lerp(sample(a,b),sample(a+1,b),u),lerp(sample(a,b+1),sample(a+1,b+1),u),v)
}
function falloff(x:number,width:number){
  return Math.exp(-((x/width)**2))
}

function elevation(x:number,inland:number,south:boolean){
  const rim=Math.max(Math.abs(x)-200,inland-(south?172:111))
  const rise=smoothstep(rim,0,78)*smoothstep(inland,0,72)
  if(!rise)return 0

  // Three offset divides. Warp the valleys across the slope before
  // carving branching spurs, keeping the centre of the bay open.
  const u=x+32*noise(x*.008,inland*.011)+7*noise(x*.037,inland*.023)
  const v=inland+37*noise(x*.006-6,inland*.009)+10*noise(x*.018,inland*.021)
  const foothills=falloff(v-243-.14*u,61)*(12+22*falloff(u+91,96))
  const middle=falloff(v-377+.08*u,74)*(23+34*falloff(u-143,115))
  const back=falloff(v-537-.035*u,89)*(36+37*falloff(u+168,155))
  let px=u*.013,pz=v*.006
  let relief=0,weight=1
  for(let k=0;k<5;k++){
    const ridge=1-Math.abs(noise(px,pz))
    relief+=weight*(ridge*ridge-.48)
    weight*=.52
    const nx=1.92*px+.68*pz
    pz=1.92*pz-.68*px
    px=nx
  }
  const mass=foothills+middle+back
  return rise*Math.max(1.2,4+mass+relief*(3.3+.23*mass)+.48*noise(x*.59,inland*.52))
}

const fragmentShader=`
  uniform vec3 sunDir,sunLight,skyLight,horizon;
  uniform float night,dusk;
  uniform sampler2D heights;
  uniform vec2 uvScale;
  varying vec3 world,slope;
  varying vec2 atlas;
  float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yxz+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float grove(vec2 p){
    vec2 a=floor(p),u=smoothstep(0.,1.,fract(p));
    return mix(mix(hash(a),hash(a+vec2(1,0)),u.x),
               mix(hash(a+vec2(0,1)),hash(a+1.),u.x),u.y);
  }
  float visibility(float height){
    // March toward the current sun over the same relief as the mesh.
    float cover=0.,d=3.;
    for(int i=0;i<10;i++){
      float terrain=texture2D(heights,atlas+sunDir.xz*uvScale*d).r*112.;
      cover=max(cover,(terrain-height-1.)/d-sunDir.y);
      d*=1.56;
    }
    return 1.-smoothstep(.01,.22,cover);
  }
  void main(){
    float h=world.y-(${waterLevel}+.54);
    vec3 n=normalize(slope);
    float dist=length(world-cameraPosition);
    vec2 p=world.xz+world.y*vec2(.39,-.63);
    float wood=.48*grove(p*.064)+.32*grove(p*.25)+.20*grove(p*.86);
    float stone=smoothstep(.22,.56,1.-n.y+.27*(wood-.5));
    vec3 leaf=mix(vec3(.017,.059,.058),vec3(.091,.182,.094),wood);
    vec3 surface=mix(leaf,vec3(.19,.18,.16),stone);
    float sun=max(0.,dot(n,sunDir))*visibility(h);
    vec3 foliage=surface*(skyLight*(.28+.34*n.y)+sunLight*sun*1.43)*(.58+.83*wood);
    foliage*=1.-night*.91;
    // Air light builds over distance, with mist settling in the valleys.
    float veil=1.-exp(-max(0.,dist-175.)*.00128);
    float mist=exp(-max(0.,h)*.047)*(.18+.13*dusk)*smoothstep(145.,370.,dist);
    vec3 air=mix(horizon*vec3(.49,.70,.88),vec3(.004,.012,.032),night);
    vec3 col=mix(foliage,air,clamp(veil+mist,0.,.94));
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }`

export function hinterland(group:T.Group,state:ReturnType<typeof bayDaylight>['uniforms']){
  for(const side of [-1,1]){
    const south=side<0
    const cols=south?960:410,rows=south?376:188
    const grid=new T.PlaneGeometry(1840,870,cols,rows)
    const p=grid.getAttribute('position')
    const data=new Uint8Array(p.count)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)*side,inland=435-p.getY(i)
      const shore=south?lerp(shoreline(x),bankZ,smoothstep(inland,0,64)):nearZ
      const h=elevation(x,inland,south)
      p.setXYZ(i,x,waterLevel+.54+h,shore+side*inland)
      data[i]=Math.round(255*Math.min(h/112,1))
    }
    grid.computeVertexNormals()
    const heights=new T.DataTexture(data,cols+1,rows+1,T.RedFormat)
    heights.minFilter=heights.magFilter=T.LinearFilter
    heights.needsUpdate=true
    const material=new T.ShaderMaterial({
      uniforms:{
        ...state,heights:{value:heights},
        uvScale:{value:new T.Vector2(side/1840,side/870)},
        gridSize:{value:new T.Vector2(cols+1,rows+1)},
      },
      vertexShader:`
        varying vec3 world,slope;
        varying vec2 atlas;
        uniform vec2 gridSize;
        void main(){
          world=position;
          slope=normal;
          atlas=(vec2(uv.x,1.-uv.y)*(gridSize-1.)+.5)/gridSize;
          gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,
      fragmentShader,
    })
    const mesh=new T.Mesh(grid,material)
    mesh.userData.disposeRoom=()=>heights.dispose()
    group.add(mesh)
  }
}
