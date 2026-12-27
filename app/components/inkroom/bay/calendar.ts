import * as T from 'three'
import { random } from '../landscape'
import { shoreline, surveyScale, waterLevel } from './survey'

export function calendar(day:string,minutes:number){
  const month=Number(day.slice(5,7)),date=Number(day.slice(8,10))
  const holiday=month===12 || (month===1 && date<=6)
  const midnight=month===1 && date===1 && minutes<10
  // Interpolate foliage colours between monthly mid-season samples.
  const colors=[0x927e6b,0x9d976e,0xbee084,0xcaf891,0x9be69b,0x7fca93,
    0x75b883,0x91bd77,0xd4c363,0xff8737,0xcf6036,0xa68760]
  const leaves=new T.Color(colors[month-1]!).lerp(new T.Color(colors[month%12]!), (date-1)/31)
  return {holiday,midnight,leaves}
}

// Both strings of bulbs and ballistic shells use the survey space and
// participate in the water mirror. No extra scene lights or timers.
export function festivities(parent:T.Group){
  const rng=random(1249)
  const bulbs:number[]=[],colors:number[]=[]
  for(const side of [-1,1]){
    for(let i=0;i<1120;i++){
      const x=(i-560)*.15
      const y=waterLevel+1.47-.47*Math.sin(Math.PI*(x/4-Math.floor(x/4)))
      const z=side>0?shoreline(x)-2.2:28-40*T.MathUtils.smoothstep(Math.abs(x),20,84)+2.2
      if(side>0 && Math.abs(x)<6)continue
      bulbs.push(x,y,z)
      colors.push(...(i%9<6?[1,.54,.14]:i%9===6?[1,.06,.025]:[.11,.85,.49]))
    }
  }
  function batch(points:number[],rgb:number[],size:number){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,
      uniforms:{power:{value:0},scale:{value:size},fog:{value:0}},
      vertexShader:`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 tint;
        uniform float power,scale,fog;
        void main(){
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          #include <logdepthbuf_vertex>
          float d=scale*projectionMatrix[1][1]/max(gl_Position.w,1.);
          gl_PointSize=clamp(2.+d,2.,22.);
          tint=color*power*min(1.,d)*exp(-fog*length((modelViewMatrix*vec4(position,1.)).xyz)/${surveyScale.toFixed(1)});
        }`,
      fragmentShader:`
        #include <logdepthbuf_pars_fragment>
        varying vec3 tint;
        void main(){
          #include <logdepthbuf_fragment>
          vec2 q=gl_PointCoord-.5;
          float r=dot(q,q);
          gl_FragColor=vec4(tint*(exp(-48.*r)+.17*exp(-12.*r)),1.);
          #include <colorspace_fragment>
        }`,
    })
    const dots=new T.Points(geometry,material)
    parent.add(dots)
    return dots
  }
  const strings=batch(bulbs,colors,1080)
  const sparks=Array.from({length:210},()=>new T.Vector3()
    .setFromSphericalCoords(3.8+rng()*4.3,Math.acos(2*rng()-1),rng()*Math.PI*2))
  const trail=5,count=sparks.length*trail*3
  const shells=batch(new Array(count*3).fill(0),new Array(count*3).fill(0),5300)
  shells.frustumCulled=false
  const palette=[new T.Color(1,.34,.08),new T.Color(.17,.71,1),new T.Color(1,.08,.28),new T.Color(1,.8,.39)]
  return (seconds:number,night:number,fog:number,lights:boolean,show:boolean)=>{
    strings.visible=lights && night>.05
    strings.material.uniforms.power!.value=night*1.65
    strings.material.uniforms.fog!.value=fog
    shells.visible=show && seconds>0 && night>.4
    if(!shells.visible)return
    shells.material.uniforms.power!.value=night*2.2
    shells.material.uniforms.fog!.value=fog
    const pos=shells.geometry.getAttribute('position'),rgb=shells.geometry.getAttribute('color')
    let index=0
    for(let s=0;s<3;s++){
      const cycle=seconds/5+s/3
      const age=5*(cycle%1)
      const id=Math.floor(cycle)*3+s
      const tint=palette[id%4]!
      const x=18+Math.sin(id*32.1)*17,z=-116+5*Math.cos(id*13)
      const height=waterLevel+18+8*Math.sin(id*10.4)**2
      if(age<1.22){
        for(let k=0;k<26;k++){
          const u=Math.max(0,(age-.012*k)/1.22)
          pos.setXYZ(index,x,waterLevel+(height-waterLevel)*u*(1.55-.55*u),z)
          rgb.setXYZ(index++,1-k/26,.48*(1-k/26),.09)
        }
        continue
      }
      for(const [i,v] of sparks.entries())for(let k=0;k<trail;k++){
        const t=Math.max(0,age-1.22-k*.04)
        const d=1.36*(1-Math.exp(-t*.93))
        const f=(1-k/trail)*(1-T.MathUtils.smoothstep(t,.7+(i%13)*.09,3.25))*(.78+.22*Math.sin(t*17+i))
        pos.setXYZ(index,x+d*v.x,height+d*v.y-.49*t*t,z+d*v.z)
        rgb.setXYZ(index++,tint.r*f,tint.g*f,tint.b*f)
      }
    }
    shells.geometry.setDrawRange(0,index)
    pos.needsUpdate=rgb.needsUpdate=true
  }
}
