import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { surveyMetres } from './survey'

// A twinjet on a shallow approach beyond the towers, nose along +X.
export function airTraffic(parent:T.Group){
  const plane=new T.Group()
  plane.scale.setScalar(1/surveyMetres)
  const parts:T.BufferGeometry[]=[]
  function nacelle(x:number,y:number,z:number,r:number,length:number){
    parts.push(new T.CapsuleGeometry(r,length-2*r,4,10).toNonIndexed().rotateZ(Math.PI/2).translate(x,y,z))
  }
  nacelle(0,0,0,1.94,38)
  function foil(points:number[][],thickness:number){
    const outline=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    return new T.ExtrudeGeometry(outline,{depth:thickness,bevelEnabled:false})
  }
  for(const s of [-1,1]){
    parts.push(foil([[4,0],[-4,0],[-8,s*18],[-6.6,s*18]],.53).rotateX(Math.PI/2).translate(0,-.48,0))
    parts.push(foil([[-12,0],[-17,0],[-19,s*6],[-17,s*6]],.32).rotateX(Math.PI/2))
    nacelle(1,-2,s*6,1.1,4.9)
  }
  parts.push(foil([[-11,1],[-17,1],[-19,7],[-17,7]],.39).translate(0,0,-.195))
  const hull=new T.MeshStandardMaterial({color:0xc3cbdb,transparent:true,roughness:.47})
  plane.add(new T.Mesh(mergeGeometries(parts),hull))
  for(const part of parts)part.dispose()

  const bulbs=new T.BufferGeometry()
  bulbs.setAttribute('position',new T.Float32BufferAttribute([-7,-.6,-18,-7,-.6,18,-18.9,1,0,0,-2,0],3))
  const rgb=new T.Float32BufferAttribute(new Float32Array(12),3)
  bulbs.setAttribute('color',rgb)
  const lights=new T.Points(bulbs,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 light;
      void main(){
        light=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=clamp(42000./gl_Position.w,4.,24.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec3 light;
      void main(){
        #include <logdepthbuf_fragment>
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(light,exp(-24.*d*d));
        #include <colorspace_fragment>
      }`,
  }))
  plane.add(lights)
  parent.add(plane)
  return (seconds:number,enabled:boolean,night:number,climate:T.Vector4)=>{
    const t=(seconds+22)%167,pass=Math.floor((seconds+22)/167)
    plane.visible=enabled && t<84
    if(!plane.visible)return
    const dir=pass%2?-1:1
    const fade=T.MathUtils.smoothstep(Math.min(t,84-t),0,12)*Math.exp(-300*climate.y)*(1-.84*climate.x)
    hull.opacity=fade
    plane.position.set(dir*(t-42)*7.8,65-.19*t+6*(pass%3),-287+.82*t)
    plane.rotation.set(0,(dir===1?0:Math.PI)-dir*.105,-.024,'YXZ')
    const flash=(t%1.24)
    const strobe=flash<.085 || (flash>.17 && flash<.25)?1.85:0
    const glow=fade*(.25+.75*night)
    rgb.setXYZ(0,glow+strobe*fade,strobe*fade,strobe*fade)
    rgb.setXYZ(1,strobe*fade,glow+strobe*fade,glow*.23+strobe*fade)
    rgb.setXYZ(2,glow,glow,glow)
    rgb.setXYZ(3,flash>.59 && flash<.74?1.6*fade:0,0,0)
    rgb.needsUpdate=true
  }
}
