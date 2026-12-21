import * as T from 'three'
import { random } from '../landscape'
import { surveyGLSL, waterLevel } from './survey'

// A repeating world-space volume moves with the eye. Snow and rain
// remain outside the hall even from the overhead reading position.
export function precipitation(group:T.Group,seconds:T.IUniform<number>,night:T.IUniform<number>){
  const rng=random(3119)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(Float32Array.from({length:14000*3},()=>rng()),3))
  const snow={value:0}
  const drops=new T.Points(geometry,new T.ShaderMaterial({
    uniforms:{seconds,night,snow},transparent:true,depthWrite:false,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      ${surveyGLSL}
      uniform float seconds,snow;
      varying float alpha;
      void main(){
        float speed=mix(23.,3.1,snow);
        vec3 shift=vec3(2.9,-speed,1.8)*seconds*(.72+.52*position.x);
        shift.xz+=snow*vec2(sin(seconds+position.z*75.),cos(.76*seconds+position.x*60.))*1.9;
        vec3 span=vec3(174.,110.,174.);
        vec3 delta=mod(position*span+shift-cameraPosition,span)-span*.5;
        vec3 p=cameraPosition+delta;
        alpha=1.-smoothstep(47.,86.,length(delta));
        if((abs(p.x)<21. && p.z> -7. && p.z<46. && p.y<11.)
          || surveyPoint(p).y<${waterLevel} || length(delta)<5.)alpha=0.;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        #include <logdepthbuf_vertex>
        gl_PointSize=clamp(mix(480.,160.,snow)/max(1.,gl_Position.w),mix(7.,1.8,snow),mix(32.,9.,snow));
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying float alpha;
      uniform float snow,night;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p=gl_PointCoord-.5;
        float rain=(1.-smoothstep(.012,.077,abs(p.x-.12*p.y)))*(1.-abs(p.y)*2.);
        float flake=1.-smoothstep(.12,.48,length(p));
        gl_FragColor=vec4(mix(vec3(.85,.93,1.),vec3(.39,.54,.78),night),
          alpha*mix(.43*rain,.84*flake,snow));
        #include <colorspace_fragment>
      }`,
  }))
  drops.frustumCulled=false
  drops.visible=false
  group.add(drops)
  return (rain:boolean,flakes:boolean)=>{
    drops.visible=rain||flakes
    snow.value=flakes?1:0
  }
}
