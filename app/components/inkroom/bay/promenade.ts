import * as T from 'three'
import { random } from '../landscape'
import { nearZ, pavementY, personHeight, shoreline, surveyMetres } from './survey'
import type { BayWeather } from './valley-clouds'

// Quay top, quantised just like the packed survey. Walk between the
// coping, benches and trees rather than using the boulevard centreline.
function inlet(x:number){
  return nearZ-40*T.MathUtils.smoothstep(Math.abs(x),20,84)
}

// A moving figure is too small for the district's kilometre-wide shadow
// atlas. Project the feet and torso onto the pavement in a single batch.
function footfalls(count:number,state:BayWeather){
  const geometry=new T.PlaneGeometry(1,1)
  const stance=new T.InstancedBufferAttribute(new Float32Array(count*2),2)
  geometry.setAttribute('stance',stance)
  const mesh=new T.InstancedMesh(geometry,new T.ShaderMaterial({
    uniforms:{sunDir:state.sunDir,sunLight:state.sunLight,night:state.night},
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec2 stance;
      varying vec2 p,a,b,reach;
      uniform vec3 sunDir;
      void main(){
        vec3 dir=sunDir*mat3(instanceMatrix);
        reach=-dir.xz/max(.34*length(dir),dir.y);
        p=position.xy*(abs(reach)*1.8+1.65)+.81*reach;
        a=vec2(stance.x,.097);
        b=vec2(stance.y,-.097);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p.x,.012,p.y,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec2 p,a,b,reach;
      uniform vec3 sunLight;
      uniform float night;
      float segment(vec2 start,vec2 end){
        vec2 v=end-start;
        return length(p-start-v*clamp(dot(p-start,v)/max(dot(v,v),.0001),0.,1.));
      }
      void main(){
        #include <logdepthbuf_fragment>
        vec2 hip=reach*.88;
        float legs=min(segment(a,hip),segment(b,hip));
        float body=segment(hip,reach*1.44);
        float foot=min(length(p-a),length(p-b));
        float shade=min(legs-.07,min(body-.18,length(p-reach*1.62)-.106));
        float opacity=.36*exp(-foot*7.)+.44*sunLight.r*(1.-smoothstep(-.04,.14,shade));
        gl_FragColor=vec4(0.,0.,0.,opacity*(1.-.38*night));
      }`,
  }),count)
  mesh.frustumCulled=false
  return {mesh,stance}
}

export function promenade(parent:T.Group,state:BayWeather){
  const rng=random(7721)
  const coats=[0x8c3c32,0xe6c799,0x365d70,0x304038,0xc09046,0x4a3549,0xd6d2c9,0x26354b]
  const choose=(colors:number[])=>new T.Color(colors[Math.floor(rng()*colors.length)]!)
  const people:{
    path:T.CatmullRomCurve3;length:number;start:number;speed:number;phase:number
    offset:number;scale:number;coat:T.Color;skin:T.Color;pants:T.Color;bag:boolean
  }[]=[]
  // Separate paths either side of the bridge ramps. Arc length keeps
  // the pace constant around the two bends below the study.
  for(const [a,b,bank] of [[-198,-9,1],[6,198,1],[-92,136,-1]] as const){
    for(const sign of [-1,1]){
      const points=[]
      for(let x=a;x<=b;x++){
        const z=bank===1?shoreline(x):inlet(x)
        points.push(new T.Vector3(x,pavementY,z-bank*(sign>0?.67:1.78)))
      }
      const path=new T.CatmullRomCurve3(sign>0?points:points.reverse())
      path.arcLengthDivisions=points.length*2
      const length=path.getLength()
      const speed=(1.15+rng()*.35)/surveyMetres
      for(let s=rng()*4;s<length;s+=2.4+rng()*5.6){
        const pair=rng()<.29
        for(let i=0;i<(pair?2:1);i++){
          people.push({path,length,start:s+i*.035,speed,phase:rng()*6.28,
            offset:pair?i*.114-.057:.055*(rng()-.5),scale:(.91+rng()*.15)*personHeight/1.75/surveyMetres,
            coat:choose(coats),skin:choose([0xb57854,0x865337,0xe1b08b,0xd79c76]),
            pants:choose([0x232633,0x344456,0x65514a,0x282c29]),bag:rng()<.34})
        }
      }
    }
  }
  // One draw call for the entire crowd. Pose only nearby walkers.
  const mesh=new T.InstancedMesh(new T.SphereGeometry(.5,8,6),new T.MeshStandardMaterial({roughness:.9}),people.length*17)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  const shade=footfalls(people.length,state)
  parent.add(mesh,shade.mesh)
  const hair=new T.Color(0x261c1b),leather=new T.Color(0x3b2b22)
  const eye=new T.Vector3(),pos=new T.Vector3(),front=new T.Vector3()
  const root=new T.Matrix4(),part=new T.Matrix4(),size=new T.Vector3()
  function shape(x:number,y:number,z:number,w:number,h:number,d:number,color:T.Color,angle=0){
    part.makeRotationZ(angle).scale(size.set(w,h,d)).setPosition(x,y,z).premultiply(root)
    mesh.setMatrixAt(mesh.count,part)
    mesh.setColorAt(mesh.count++,color)
  }
  function limb(x:number,y:number,x2:number,y2:number,z:number,width:number,color:T.Color){
    shape((x+x2)/2,(y+y2)/2,z,width,Math.hypot(x2-x,y2-y)+.115,width,color,Math.atan2(x2-x,y-y2))
  }
  return (seconds:number,enabled:boolean,camera:T.Camera,shadows:boolean)=>{
    mesh.visible=shade.mesh.visible=false
    if(!enabled)return
    parent.worldToLocal(camera.getWorldPosition(eye))
    mesh.count=shade.mesh.count=0
    for(const p of people){
      const u=((p.start+seconds*p.speed)%p.length)/p.length
      p.path.getPointAt(u,pos)
      const distance=pos.distanceToSquared(eye)
      if(distance>90*90)continue
      p.path.getPointAt(Math.min(1,u+.0004),front).sub(pos)
      pos.z+=p.offset
      root.makeRotationY(Math.atan2(-front.z,front.x)).scale(size.setScalar(p.scale)).setPosition(pos)
      const phase=(p.phase+seconds*p.speed/(1.42*p.scale))%1
      const hip=.884-.029*Math.cos(phase*4*Math.PI)
      const contact=shadows && distance<32*32
      shape(.012,hip+.29,0,.32,.75,.47,p.coat,-.06)
      shape(.042,hip+.73,0,.213,.269,.19,p.skin)
      shape(.012,hip+.80,0,.209,.17,.201,hair)
      if(p.bag)shape(-.144,hip+.31,0,.18,.48,.35,leather)
      for(const side of [-1,1]){
        // During stance, foot speed cancels forward motion. Lift the
        // ankle on recovery and solve the knee from the two endpoints.
        const t=(phase+(side>0?.5:0))%1
        const foot=t<.5?.355-1.42*t:-.355*Math.cos((t-.5)*2*Math.PI)
        if(contact)shade.stance.setComponent(shade.mesh.count,side>0?0:1,foot+.05)
        const ankle=.094+(t>.5?.134*Math.sin((t-.5)*2*Math.PI):0)
        const drop=hip-ankle,dist=Math.hypot(drop,foot)
        const bend=Math.sqrt(Math.max(0,.426**2-dist**2/4))/dist
        const knee=foot*.5+drop*bend,ky=hip-drop*.5+foot*bend
        const z=side*.097
        limb(0,hip,knee,ky,z,.172,p.pants)
        limb(knee,ky,foot,ankle,z,.121,p.pants)
        shape(foot+.058,ankle-.037,z,.261,.113,.118,hair)
        const swing=-foot*.54
        limb(.015,hip+.52,swing*.55,hip+.23,side*.223,.137,p.coat)
        limb(swing*.55,hip+.23,swing+.085,hip-.016,side*.231,.109,p.coat)
        shape(swing+.085,hip-.048,side*.231,.09,.137,.092,p.skin)
      }
      if(contact)shade.mesh.setMatrixAt(shade.mesh.count++,root)
    }
    shade.mesh.visible=shade.mesh.count>0
    shade.mesh.instanceMatrix.needsUpdate=shade.stance.needsUpdate=true
    mesh.visible=mesh.count>0
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
}
