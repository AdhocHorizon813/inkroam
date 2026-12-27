import * as T from 'three'
import { random } from '../landscape'
import { pooledAt } from './puddles'
import { nearZ, shoreline, surveyMetres, waterLevel } from './survey'

// Metres relative to the river. Match the two seawalls and the packed
// elevations of the asphalt, granite and raised curb in district.bin.
const unit=2.65*surveyMetres/256
const road=61*unit
export function rainSurface(x:number,z:number){
  const u=x/surveyMetres
  const t=Math.min(1,Math.max(0,(Math.abs(u)-20)/64))
  const inland=z>-600 ? z/surveyMetres-(nearZ-40*t*t*(3-2*t)) : shoreline(u)-z/surveyMetres
  if(inland<0)return 0
  if(inland<3.24)return 69*unit
  if(inland>5.9 && inland<6.66)return 72*unit
  return road
}

export const rainGrid=64, rainPitch=.9, ringLifetime=.68
const layerSize=rainGrid*rainGrid, slots=2*layerSize
const speedX=1.19,fallSpeed=9.4,speedZ=.74

// Two staggered grids bound the number of active drops and let each
// surface fetch just two impact records per pixel. No readback from GPU.
export function rainField(){
  const rng=random(6083)
  const hits=new Float32Array(slots*4)
  const streaks=new Float32Array(slots*4)
  const drops=Array.from({length:slots},()=>({
    x:Infinity,z:Infinity,height:0,land:0,strength:0,next:0,
  }))
  let last=-Infinity,until=-Infinity
  const lastImpact={value:-10}
  function step(time:number,cx:number,cz:number,rain:number,wet:number){
    const reset=time<last || time-last>.25
    last=time
    if(rain>0)until=time+1.6
    if(time>until)return 0
    let count=0
    const midX=Math.floor(cx/rainPitch),midZ=Math.floor(cz/rainPitch)
    const half=rainGrid/2,mask=rainGrid-1
    for(let i=0;i<slots;i++){
      const drop=drops[i]!
      const offset=i>=layerSize?.5:0
      const gx=midX+((i-midX+half)&mask)-half+offset
      const gz=midZ+((Math.floor(i/rainGrid)-midZ+half)&mask)-half+offset
      const cellX=gx*rainPitch,cellZ=gz*rainPitch
      // Recycled cells start empty. Jumping cameras must not synthesize
      // impacts at the destination or carry old rings along with the eye.
      if(reset || drop.x<cellX || drop.x>=cellX+rainPitch || drop.z<cellZ || drop.z>=cellZ+rainPitch){
        drop.x=cellX+rainPitch*.5;drop.z=cellZ+rainPitch*.5
        drop.strength=0
        drop.next=time+rng()*.82
        hits[i*4+3]=0
      }
      if(drop.strength && time>=drop.land){
        const {x,z,height,land,strength}=drop
        if(!height || pooledAt(x,z,height===road,wet)){
          lastImpact.value=time
          hits[4*i]=x;hits[4*i+1]=z;hits[4*i+2]=land
          hits[4*i+3]=height?strength:-strength
        }
        drop.strength=0
      }
      if(!drop.strength && time>=drop.next){
        drop.next=time+.77+.24*rng()
        if(rng()>=rain)continue
        drop.x=cellX+rainPitch*(.34+.32*rng())
        drop.z=cellZ+rainPitch*(.34+.32*rng())
        drop.height=rainSurface(drop.x,drop.z)
        drop.land=time+.55+.18*rng()
        drop.strength=.56+.44*rng()
      }
      if(!drop.strength)continue
      // Evaluate the airborne segment backwards from its exact crossing.
      // Never integrate through the surface, even on a slow frame.
      const left=drop.land-time
      const k=count++*4
      streaks[k]=(drop.x-speedX*left)/surveyMetres
      streaks[k+1]=waterLevel+(drop.height+fallSpeed*left)/surveyMetres
      streaks[k+2]=(drop.z-speedZ*left)/surveyMetres
      streaks[k+3]=drop.strength
    }
    return count
  }
  return {hits,streaks,step,lastImpact}
}

export function fallingRain(group:T.Group,night:T.IUniform<number>){
  const field=rainField()
  const texture=new T.DataTexture(field.hits,rainGrid,rainGrid*2,T.RGBAFormat,T.FloatType)
  texture.needsUpdate=true
  const geo=new T.InstancedBufferGeometry()
  const drops=new T.InstancedBufferAttribute(field.streaks,4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('drop',drops)
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3))
  geo.setIndex([0,1,2,2,1,3])
  const material=new T.ShaderMaterial({
    uniforms:{night},transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 drop;
      varying vec3 streak;
      void main(){
        vec3 tail=vec3(-${speedX},${fallSpeed},-${speedZ})*(.012+.012*drop.w)/${surveyMetres.toFixed(1)};
        vec4 p=modelViewMatrix*vec4(drop.xyz+tail*position.y,1.);
        vec2 tangent=(mat3(modelViewMatrix)*tail).xy;
        vec2 side=normalize(vec2(tangent.y,-tangent.x)+vec2(.000001));
        p.xy+=side*position.x*max(.009,.00165*abs(p.z));
        streak=vec3(position.xy,drop.w*smoothstep(.6,2.,-p.z)*(1.-smoothstep(40.,65.,-p.z)));
        gl_Position=projectionMatrix*p;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      uniform float night;
      varying vec3 streak;
      void main(){
        #include <logdepthbuf_fragment>
        float a=streak.z*(1.-abs(streak.x))*(1.-streak.y);
        gl_FragColor=vec4(mix(vec3(.85,.93,1.),vec3(.39,.54,.78),night),a*.6);
        #include <colorspace_fragment>
      }`,
  })
  const mesh=new T.Mesh(geo,material)
  mesh.frustumCulled=false
  mesh.visible=false
  mesh.userData.disposeRoom=()=>texture.dispose()
  group.add(mesh)
  const eye=new T.Vector3()
  return {
    uniforms:{rainHits:{value:texture},lastImpact:field.lastImpact},
    update(time:number,camera:T.Camera,rain:number,wet:number){
      group.worldToLocal(eye.copy(camera.position))
      if(eye.y-waterLevel>4.6){
        mesh.visible=false
        return
      }
      geo.instanceCount=field.step(time,eye.x*surveyMetres,eye.z*surveyMetres,rain,wet)
      mesh.visible=geo.instanceCount>0
      if(mesh.visible)drops.needsUpdate=true
      if(field.lastImpact.value===time)texture.needsUpdate=true
    },
  }
}
