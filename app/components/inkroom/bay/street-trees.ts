import * as T from 'three'
import { random } from '../landscape'
import { bankZ, surveyGLSL, surveyScale, waterLevel } from './survey'
import { castCoordinates, receiveSun, shadowFragment, shadowVertex } from './shadows'
import { cloudReceiver } from './cloud-shadows'
import type { BayWeather } from './valley-clouds'

// bay.py writes one upright beam followed by three overlapping leaf masses.
// Keep the survey's planting positions, including the gaps at landings.
export function treeRecord(data:Int16Array,i:number){
  return data[i]===0x302 && data[i+7]===45 && (data[i+8]!&255)===4 &&
    (data[i+16]!&255)===4 && (data[i+24]!&255)===4
}

const up=new T.Vector3(0,1,0)

function treeGeometry(){
  const rng=random(6107)
  function batch(){
    const points:number[]=[],normals:number[]=[],tones:number[]=[],anchors:number[]=[],faces:number[]=[]
    function vertex(p:T.Vector3,n:T.Vector3,tone:number,anchor=p){
      points.push(p.x,p.y,p.z)
      normals.push(n.x,n.y,n.z)
      anchors.push(anchor.x,anchor.y,anchor.z)
      return tones.push(tone)-1
    }
    function limb(a:T.Vector3,b:T.Vector3,r:number,tip:number,sides:number,anchor?:T.Vector3){
      const axis=b.clone().sub(a).normalize()
      const rotate=new T.Quaternion().setFromUnitVectors(up,axis)
      const first=tones.length
      for(let i=0;i<sides;i++){
        const t=i*2*Math.PI/sides
        const n=new T.Vector3(Math.cos(t),0,Math.sin(t)).applyQuaternion(rotate)
        const tone=-.7-.5*rng()
        vertex(a.clone().addScaledVector(n,r),n,tone,anchor)
        vertex(b.clone().addScaledVector(n,tip),n,tone,anchor)
        const u=first+2*i,v=first+2*((i+1)%sides)
        faces.push(u,u+1,v,v,u+1,v+1)
      }
    }
    function build(){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(points,3))
      g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
      g.setAttribute('tone',new T.Float32BufferAttribute(tones,1))
      g.setAttribute('anchor',new T.Float32BufferAttribute(anchors,3))
      g.setIndex(faces)
      return g
    }
    return {vertex,limb,faces,build}
  }
  const base=batch(),sprays=batch()
  const foot=new T.Vector3(0,.068,0),fork=new T.Vector3(.012,.39,-.009)
  base.limb(new T.Vector3(0,-.012,0),foot,.047,.029,8)
  base.limb(foot,fork,.029,.019,8)
  base.limb(fork,new T.Vector3(-.02,.98,.02),.02,.008,6)
  // Low, solid buttresses run into the soil with no gap beneath them.
  for(let i=0;i<5;i++){
    const t=i*2.4
    const radial=new T.Vector3(Math.sin(t),0,Math.cos(t))
    const side=new T.Vector3(Math.cos(t),0,-Math.sin(t))
    const toe=radial.clone().multiplyScalar(.075+.008*i)
    toe.y=-.003
    const shoulder=radial.clone().multiplyScalar(.049)
    shoulder.y=.021
    const v=sprays.vertex(foot.clone().addScaledVector(radial,.027),radial,-.88,foot)
    sprays.vertex(shoulder,up,-.94,foot)
    sprays.vertex(toe,up,-.58,foot)
    for(const sign of [-1,1]){
      const heel=radial.clone().multiplyScalar(.034).addScaledVector(side,sign*.024)
      heel.y=-.008
      sprays.vertex(heel,side.clone().multiplyScalar(sign),-.56,foot)
    }
    sprays.faces.push(v,v+1,v+3,v+3,v+1,v+2,v,v+4,v+1,v+1,v+4,v+2)
  }
  const hull=new T.IcosahedronGeometry(1).getAttribute('position')
  for(let k=0;k<10;k++){
    const angle=k*2.4+.38*rng()
    const spread=k===9?0:(.23+.045*rng())*(1.-.049*k)
    const radial=new T.Vector3(Math.cos(angle),0,Math.sin(angle))
    const center=radial.clone().multiplyScalar(spread)
    center.y=.63+.048*k+.045*rng()
    const joint=new T.Vector3(0,.46+.044*k,0).addScaledVector(radial,.082)
    const start=fork.clone().lerp(new T.Vector3(-.02,.98,.02),k*.065)
    base.limb(start,joint,.015,.011,3)
    base.limb(joint,center,.011,.004,3)
    // A shared opaque core casts stable shadows at all distances. Rounded
    // normals follow each branch's crown rather than the triangle faces.
    const r=.155+.046*rng(),tone=.68+.38*rng()
    const indices=new Map<string,number>()
    for(let i=0;i<hull.count;i++){
      const n=new T.Vector3().fromBufferAttribute(hull,i)
      const key=n.toArray().join(',')
      if(!indices.has(key)){
        const p=center.clone().addScaledVector(n,r)
        p.y+=n.y*.043
        indices.set(key,base.vertex(p,n,tone))
      }
      base.faces.push(indices.get(key)!)
    }
    // Distribute shoots over the lobe. Each shoot collapses into the
    // same core when receding, without alpha sorting or a camera-facing card.
    for(let j=0;j<30;j++){
      const y=(j+.5)/15-1,a=j*2.4+angle
      const s=Math.sqrt(1-y*y)
      const n=new T.Vector3(s*Math.cos(a),y,s*Math.sin(a))
      const anchor=center.clone().addScaledVector(n,r*.62)
      const tip=center.clone().addScaledVector(n,r*(.95+.36*rng()))
      tip.y+=.038*n.y
      sprays.limb(anchor,tip,.0034,.001,3,anchor)
      const side=new T.Vector3().crossVectors(n,up).normalize()
      const cross=new T.Vector3().crossVectors(n,side)
      for(let l=0;l<10;l++){
        const t=l*2.4+rng()*.54
        const across=side.clone().multiplyScalar(Math.cos(t)).addScaledVector(cross,Math.sin(t))
        const dir=across.clone().multiplyScalar(.75).addScaledVector(n,.2+.63*rng())
        dir.y+=.16
        const root=tip.clone().lerp(anchor,l*.045)
        const mid=root.clone().addScaledVector(dir,.036)
        const width=new T.Vector3().crossVectors(dir,n).normalize().multiplyScalar(.012+.009*rng())
        const normal=n.clone().addScaledVector(across,.45).normalize()
        const shade=tone*(.88+.64*rng())
        const v=sprays.vertex(root,normal,shade*.72,anchor)
        sprays.vertex(mid.clone().add(width),normal,shade,anchor)
        sprays.vertex(root.addScaledVector(dir,.060+.032*rng()),normal,shade*1.22,anchor)
        sprays.vertex(mid.sub(width),normal,shade,anchor)
        sprays.faces.push(v,v+1,v+2,v,v+2,v+3)
      }
    }
  }
  return [base.build(),sprays.build()] as const
}

// Only the short-range occlusion at the root. The sun and close shadow
// map still project the actual trunk, limbs and crowns across the path.
function rootShadows(detail:T.InstancedMesh){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 offset;
      varying float weight;
      void main(){
        offset=position.xy;
        weight=instanceColor.r;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(offset.x*.18,.005,-offset.y*.18,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec2 offset;
      varying float weight;
      void main(){
        #include <logdepthbuf_fragment>
        float d=dot(offset,offset);
        float shade=.48*exp(-16.*d)+.22*exp(-4.6*d);
        gl_FragColor=vec4(0.,0.,0.,weight*shade);
      }`,
  })
  const shadow=new T.InstancedMesh(new T.PlaneGeometry(2,2),material,0)
  shadow.instanceMatrix=detail.instanceMatrix
  shadow.instanceColor=detail.instanceColor
  shadow.frustumCulled=false
  return shadow
}

export function streetTrees(group:T.Group,data:Int16Array,sites:number[],state:BayWeather){
  const [core,shoots]=treeGeometry()
  const material=new T.ShaderMaterial({
    uniforms:{...state},side:T.DoubleSide,
    vertexShader:`
      ${shadowVertex}
      varying vec3 sitePosition;
      attribute float tone;
      attribute vec3 anchor;
      uniform float seconds,windStrength;
      varying vec3 shade,axis;
      varying vec3 local;
      varying float dist;
      void main(){
        vec3 p=mix(anchor,position,instanceColor.r);
        mat4 m=modelMatrix*instanceMatrix;
        if(windStrength>0. && seconds>0.){
          vec2 site=instanceMatrix[3].xz;
          float gust=sin(dot(site,vec2(.56,.19))+seconds*1.37);
          float flutter=sin(seconds*3.76+site.y+p.y*3.2+p.x);
          float bend=windStrength*p.y*p.y*(gust*.031+flutter*(tone>0.?.012:.004));
          p.xz+=bend*vec2(.91,.41);
        }
        vec3 world=(m*vec4(p,1.)).xyz;
        vec3 n=normalize(mat3(m)*normal);
        ${castCoordinates}
        axis=n;
        local=p;
        shade=vec3(tone,instanceColor.g,clamp(p.y,0.,1.));
        dist=length(cameraPosition-world)/${surveyScale.toFixed(1)};
        sitePosition=world;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      ${shadowFragment}
      ${cloudReceiver}
      varying vec3 sitePosition;
      ${surveyGLSL}
      uniform vec3 leaves,sunDir,sunLight,skyLight,horizon;
      uniform float night,airDepth;
      uniform vec4 climate;
      varying vec3 shade,axis;
      varying vec3 local;
      varying float dist;
      void main(){
        #include <logdepthbuf_fragment>
        vec3 n=normalize(axis);
        bool leaf=shade.x>0.;
        vec3 color=leaf ? mix(vec3(.065,.16,.036),vec3(.145,.206,.052),shade.y)*leaves
                        : vec3(.115,.067,.037);
        if(!leaf && dist<6.){
          vec2 grain=local.xz*950.+sin(local.y*37.+local.zx*84.)*1.6;
          float ridges=sin(grain.x)*sin(grain.y*.81);
          color*=1.+.22*ridges*(1.-smoothstep(1.,6.,dist));
        }
        float exposure=leaf ? .48+.32*shade.z+.20*n.y : .56+.26*shade.z;
        color*=abs(shade.x)*exposure;
        color=mix(color,vec3(.72,.80,.89),climate.w*smoothstep(.36,.98,n.y));
        float facing=dot(n,sunDir);
        float direct=max(0.,facing)+(leaf?.23*max(0.,-facing):0.);
        color*=skyLight*(.45+.16*n.y)*(1.-night*.86)+sunLight*direct*streetSunlight(dist)*cloudSun(surveyPoint(sitePosition))*1.72;
        color=mix(color,horizon,.18*airDepth*smoothstep(115.,355.,dist));
        gl_FragColor=vec4(bayFog(color,dist,night,climate.y),1.);
        #include <colorspace_fragment>
      }`,
  })
  const base=new T.InstancedMesh(core,material,sites.length)
  const detail=new T.InstancedMesh(shoots,material,sites.length)
  detail.count=0
  detail.instanceColor=new T.InstancedBufferAttribute(new Float32Array(sites.length*3),3).setUsage(T.DynamicDrawUsage)
  const roots=rootShadows(detail)
  base.castShadow=true
  receiveSun(base)
  detail.receiveShadow=true
  detail.frustumCulled=false
  detail.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const rng=random(217),matrix=new T.Matrix4(),color=new T.Color()
  const trees=sites.map((i,j)=>{
    const center=new T.Vector3(data[i+1]!/128,waterLevel+data[i+3]!*2.65/256,bankZ-data[i+2]!/128)
    const height=(data[i+6]!-data[i+3]!)*2.65/256
    const width=(data[i+12]!+data[i+20]!+data[i+28]!)/1536
    matrix.makeRotationY(rng()*Math.PI*2)
    matrix.scale(new T.Vector3(width,height*1.13,width*(.78+.22*rng()))).setPosition(center)
    const tint=rng()
    base.setMatrixAt(j,matrix)
    base.setColorAt(j,color.setRGB(1,tint,0))
    center.y+=height*.69
    return {center,tint}
  })
  group.add(base,detail,roots)
  const eye=new T.Vector3()
  const last=new T.Vector3(Infinity,0,0)
  let radius=0
  return (camera:T.Camera,contact:boolean)=>{
    roots.visible=contact
    group.worldToLocal(camera.getWorldPosition(eye))
    const reach=state.detail.value===2?16:state.detail.value===1?10:6
    if(radius===reach && eye.distanceToSquared(last)<.01)return
    radius=reach
    last.copy(eye)
    let count=0
    for(let j=0;j<trees.length;j++){
      const {center,tint}=trees[j]!
      const d2=eye.distanceToSquared(center)
      if(d2>=reach*reach)continue
      const growth=1-T.MathUtils.smoothstep(Math.sqrt(d2),reach*.48,reach)
      base.getMatrixAt(j,matrix)
      detail.setMatrixAt(count,matrix)
      detail.setColorAt(count++,color.setRGB(growth,tint,0))
    }
    detail.count=roots.count=count
    if(count){
      for(const attr of [detail.instanceMatrix,detail.instanceColor!]){
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,count*attr.itemSize)
        attr.needsUpdate=true
      }
    }
  }
}
