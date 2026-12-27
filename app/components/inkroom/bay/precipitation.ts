import * as T from 'three'
import { random } from '../landscape'
import { surveyGLSL, waterLevel } from './survey'

// A repeating world-space volume moves with the eye. Snow and rain
// remain outside the hall even from the overhead reading position.
export function precipitation(group:T.Group,seconds:T.IUniform<number>,night:T.IUniform<number>,climate:T.IUniform<T.Vector4>){
  const rng=random(3119)
  const geometry=new T.BufferGeometry()
  const count=32000
  geometry.setAttribute('position',new T.BufferAttribute(Float32Array.from({length:count*3},()=>rng()),3))
  const material=new T.ShaderMaterial({
    uniforms:{seconds,night,climate,snow:{value:0},amount:{value:0}},transparent:true,depthWrite:false,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      ${surveyGLSL}
      uniform float seconds,snow,amount;
      uniform vec4 climate;
      varying float alpha;
      void main(){
        float speed=mix(23.,3.1,snow);
        vec3 shift=vec3(2.9,-speed,1.8)*seconds*(.72+.52*position.x);
        shift.xz+=snow*vec2(sin(seconds+position.z*75.),cos(.76*seconds+position.x*60.))*1.9;
        vec3 span=vec3(174.,110.,174.);
        vec3 delta=mod(position*span+shift-cameraPosition,span)-span*.5;
        vec3 p=cameraPosition+delta;
        float density=float(gl_VertexID)/${count}.;
        alpha=(1.-smoothstep(47.,86.,length(delta)))*smoothstep(density,density+.035,amount*1.035);
        alpha*=exp(-climate.y*length(delta)/surveyScale);
        // Near the surface the fallingRain particles own the entire
        // descent and collision. Keep this volume for high/distant rain.
        if(snow<.5){
          vec3 site=surveyPoint(p);
          float t=clamp((abs(site.x)-20.)/64.,0.,1.);
          vec3 d=(site.x-vec3(-8.,68.,-92.))/vec3(38.,48.,36.);
          float edge=site.z>-60.?site.z-(28.-40.*t*t*(3.-2.*t)):
            -140.+dot(vec3(-8.,18.,12.),exp(-d*d))-site.z;
          float h=site.y-(${waterLevel})-(edge>=0.?.7:0.);
          alpha*=max(smoothstep(.45,.71,h),smoothstep(46.,65.,length(delta.xz)));
        }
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
  })
  const flakes=material.clone()
  flakes.uniforms={seconds,night,climate,snow:{value:1},amount:{value:0}}
  const rain=new T.Points(geometry,material),snow=new T.Points(geometry,flakes)
  rain.frustumCulled=snow.frustumCulled=false
  rain.visible=snow.visible=false
  group.add(rain,snow)
  return (rainfall:number,snowfall:number)=>{
    geometry.setDrawRange(0,Math.ceil(count*Math.min(1,1.035*Math.max(rainfall,snowfall))))
    rain.visible=rainfall>0
    snow.visible=snowfall>0
    material.uniforms.amount!.value=rainfall
    flakes.uniforms.amount!.value=snowfall
  }
}
