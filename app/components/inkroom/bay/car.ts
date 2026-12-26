import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { surveyGLSL } from './survey'
import type { BayWeather } from './valley-clouds'

// One metre-scale car faces +X. Part codes distinguish paint, glass, tyres,
// bright trim and the two lamp colours within the same instanced draw.
export function carBody(state:BayWeather){
  const parts:T.BufferGeometry[]=[]
  function add(geo:T.BufferGeometry,kind:number){
    geo.deleteAttribute('uv')
    geo.setAttribute('part',new T.Float32BufferAttribute(new Float32Array(geo.attributes.position!.count).fill(kind),1))
    parts.push(geo)
  }
  function box(kind:number,x:number,y:number,z:number,w:number,h:number,d:number,roll=0){
    add(new T.BoxGeometry(w,h,d).rotateX(roll).translate(x,y,z),kind)
  }
  function merge(){
    const geometry=mergeGeometries(parts)
    for(const part of parts)part.dispose()
    parts.length=0
    return geometry
  }
  // Distant silhouettes use the same paint and glass as the close model.
  box(0,0,.55,0,4.42,.69,1.82)
  box(1,-.24,1.14,0,2.56,.51,1.53)
  box(0,-.24,1.43,0,2,.08,1.45)
  const distant=merge()
  // Chamfered belt line, raked glass and a painted roof.
  function shell(kind:number,rows:number[][]){
    const points:number[]=[],indices:number[]=[]
    for(const [i,row] of rows.entries()){
      const [y,a,b,r]=row as [number,number,number,number]
      points.push(a+.22,y,-r,a,y,-r+.15,a,y,r-.15,a+.22,y,r,
        b-.22,y,r,b,y,r-.15,b,y,-r+.15,b-.22,y,-r)
      if(i)for(let j=0;j<8;j++){
        const p=(i-1)*8+j,q=(i-1)*8+(j+1)%8
        indices.push(p,q,q+8,p,q+8,p+8)
      }
    }
    const top=(rows.length-1)*8
    for(let i=1;i<7;i++)indices.push(top,top+i,top+i+1,0,i+1,i)
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    add(geo,kind)
  }
  shell(0,[[.21,-2.12,2.12,.83],[.47,-2.24,2.24,.92],[.79,-2.2,2.18,.91],[.92,-1.74,1.55,.86]])
  shell(1,[[.914,-1.85,1.42,.853],[1.43,-1.17,.69,.72]])
  shell(0,[[1.416,-1.2,.71,.736],[1.49,-1.09,.63,.68]])
  box(2,2.228,.53,0,.048,.25,.82)
  box(2,-2.21,.38,0,.044,.09,1.47)
  box(3,-2.226,.6,0,.038,.14,.44)
  for(const s of [-1,1]){
    box(2,-.29,1.18,s*.793,.09,.54,.046,-s*.24)
    box(0,.91,1.01,s*.951,.2,.11,.235)
    box(4,2.198,.683,s*.585,.066,.117,.33)
    box(5,-2.213,.705,s*.58,.057,.135,.34)
    for(const x of [-1.43,1.43]){
      add(new T.CylinderGeometry(.332,.332,.235,10).rotateX(Math.PI/2).translate(x,.332,s*.848),2)
      add(new T.CylinderGeometry(.209,.209,.025,8).rotateX(Math.PI/2).translate(x,.332,s*.97),3)
    }
  }
  const geometry=merge()
  const material=new T.ShaderMaterial({
    uniforms:{...state},
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float part;
      uniform vec3 sunDir,sunLight,skyLight;
      uniform float night;
      varying vec3 colorOut;
      varying float distanceToEye;
      void main(){
        vec4 eye=modelViewMatrix*instanceMatrix*vec4(position,1.);
        distanceToEye=length(eye);
        vec3 n=normalize(mat3(instanceMatrix)*normal);
        float sun=max(dot(n,sunDir),0.);
        vec3 paint=part<.5?instanceColor:part<1.5?vec3(.031,.079,.127)
          :part<2.5?vec3(.014,.017,.021):vec3(.43,.45,.47);
        colorOut=paint*(skyLight*(.38+.23*n.y)*(1.-night*.84)+sunLight*sun*1.25);
        vec3 v=normalize(mat3(modelViewMatrix)*n);
        float spec=pow(max(0.,dot(v,normalize(mat3(viewMatrix)*sunDir-normalize(eye.xyz)))),24.);
        colorOut+=sunLight*spec*(part==1.?.72:.16);
        if(part>3.5)colorOut=(part<4.5?vec3(.73,.88,1.):vec3(1.,.025,.004))*(.18+night*2.8);
        gl_Position=projectionMatrix*eye;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      ${surveyGLSL}
      #include <logdepthbuf_pars_fragment>
      varying vec3 colorOut;
      varying float distanceToEye;
      uniform float night;
      uniform vec4 climate;
      void main(){
        #include <logdepthbuf_fragment>
        gl_FragColor=vec4(bayFog(colorOut,distanceToEye/surveyScale,night,climate.y),1.);
        #include <colorspace_fragment>
      }`,
  })
  return {geometry,distant,material}
}

// A shared pass for directional lamp halos, beams on the pavement and
// tyre contact. Never add a Three light or shadow map per car.
export function carLights(state:BayWeather){
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[]
  // The two pairs of lamp faces, followed by the beam and underbody.
  for(const [i,x] of [2.26,-2.26,0,0].entries()){
    for(const side of i<2?[-1,1]:[0]){
      const base=vertices.length/3
      for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]] as const){
        if(i<2)vertices.push(x,.69,side*.58)
        else if(i===2)vertices.push(6.1+u*4,.08,v*2.05)
        else vertices.push(u*2.58,.055,v*1.18)
        uv.push(u,v)
      }
      indices.push(base,base+1,base+2,base,base+2,base+3)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  const screen={value:655}
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{...state,screen},
    vertexShader:`
      ${surveyGLSL}
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float screen,night;
      uniform vec4 climate;
      varying vec4 tint;
      varying vec2 coord;
      flat varying int kind;
      void main(){
        coord=uv;
        vec4 eye=modelViewMatrix*instanceMatrix*vec4(position,1.);
        float distanceToEye=length(eye)/surveyScale;
        float gate=smoothstep(.025,.66,night)*exp(-climate.y*distanceToEye*.008);
        kind=position.y>.5?0:position.y>.07?1:2;
        if(kind==0){
          vec3 axis=normalize(mat3(modelViewMatrix)*instanceMatrix[0].xyz);
          float facing=-sign(position.x)*dot(axis,normalize(eye.xyz));
          float metre=length(instanceMatrix[0].xyz)*surveyScale;
          float px=metre*screen*projectionMatrix[1][1]*.5/max(.01,-eye.z);
          float size=clamp(.56*px,3.,38.);
          eye.xy+=uv*(size/max(px,.001))*metre;
          vec3 lamp=position.x>0.?vec3(.76,.89,1.):vec3(1.,.037,.008);
          tint=vec4(lamp*1.5,gate*smoothstep(-.62,.15,facing)*min(1.,px*1.75));
        }else if(kind==1){
          tint=vec4(.61,.74,1.,gate*.32);
        }else{
          tint=vec4(0.,0.,0.,.56);
        }
        gl_Position=projectionMatrix*eye;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec4 tint;
      varying vec2 coord;
      flat varying int kind;
      void main(){
        #include <logdepthbuf_fragment>
        float r=dot(coord,coord),a;
        if(kind==0)a=exp(-12.*r)+.16*exp(-3.7*r);
        else if(kind==1){
          float t=coord.x*.5+.5;
          a=(1.-smoothstep(.08,1.,t))*exp(-3.*pow(abs(coord.y)/(.49+t*.5),2.));
        }else a=1.-smoothstep(.49,1.,max(abs(coord.x),abs(coord.y)));
        gl_FragColor=vec4(tint.rgb,a*tint.a);
        #include <colorspace_fragment>
      }`,
  })
  return {geometry,material,screen}
}
