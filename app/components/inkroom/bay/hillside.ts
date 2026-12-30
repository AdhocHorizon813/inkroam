import * as T from 'three'
import { random } from '../landscape'
import { bankZ } from './survey'

const {smoothstep,lerp}=T.MathUtils

// Both shores use the same triangle diagonal. Read positions live so the
// south bank also follows the road after grading.
export function terrainSampler(grid:T.PlaneGeometry,side:number,shore:number){
  const {width,height,widthSegments:cols,heightSegments:rows}=grid.parameters
  const p=grid.getAttribute('position')
  const col=(x:number)=>cols*(.5+side*x/width)
  const row=(z:number)=>side*(z-shore)*rows/height
  const stride=cols+1
  function ground(x:number,z:number){
    const u=col(x),v=row(z)
    if(u<0 || u>=cols || v<0 || v>=rows)return -Infinity
    const i=Math.floor(v)*stride+Math.floor(u)
    const a=u%1,b=v%1,upper=a+b<1
    return p.getY(upper?i:i+stride+1)*Math.abs(1-a-b)
      +p.getY(i+1)*(upper?a:1-b)+p.getY(i+stride)*(upper?b:1-a)
  }
  return {p,col,row,stride,ground}
}

function gradeRoad(grid:T.PlaneGeometry){
  const {p,col,row,stride,ground}=terrainSampler(grid,-1,bankZ)
  const waypoints=[
    [0,188],[-59,197],[-108,212],[-158,211],[-207,233],[-246,227],
    [-283,245],[-263,262],[-169,241],[-108,253],[-53,237],[3,241],
    [44,223],[94,230],[152,223],[212,242],[252,236],[293,269],
    [255,284],[217,267],[152,278],[108,259],[42,289],[-15,275],[-75,292],
    [-173,281],[-225,306],[-187,325],[-111,318],[-47,344],[22,324],[95,327],
    [148,308],[218,333],[273,321],[334,340],[352,376],[290,365],[239,381],
    [188,351],[105,374],[52,356],[-18,375],[-74,365],[-126,383],[-217,357],
    [-278,377],[-330,366],[-374,397],[-327,422],[-241,399],[-160,438],[-90,410],
    [-26,435],[45,404],[122,416],[178,398],[226,424],[198,457],[122,451],
    [23,477],[-68,458],[-137,486],[-220,472],[-281,504],[-249,533],
    [-189,517],[-98,546],[-32,516],[48,528],[128,503],[202,520],[271,490],
    [339,482],[400,423],[388,341],[326,268],[302,211],[220,198],[160,188],
  ] as const
  const path=new T.CatmullRomCurve3(waypoints.map(([x,d])=>new T.Vector3(x,0,bankZ-d)))
  path.arcLengthDivisions=4096
  const track=path.getSpacedPoints(Math.ceil(path.getLength()))
  const heights=track.map(v=>ground(v.x,v.z))
  // Smooth rock noise and limit longitudinal grade in both directions.
  for(const [i,v] of track.entries()){
    const samples=heights.slice(Math.max(0,i-8),i+9)
    v.y=samples.reduce((sum,y)=>sum+y,0)/samples.length
  }
  // Round the transitions into steeper stretches rather than cutting
  // straight ramps through entire spurs.
  const grade=track.map((_,i)=>.187+.096*Math.sin(i*.083)+.042*Math.cos(i*.19))
  for(const step of [1,-1]){
    for(let i=step>0?1:track.length-2;track[i];i+=step){
      const v=track[i]!,last=track[i-step]!
      const rise=v.y-last.y,limit=grade[i]!
      if(rise>0) v.y=last.y+limit*Math.tanh(rise/limit)
    }
  }
  // Signed distance for interpolation across the road, absolute distance
  // to reject sign changes between adjacent passes of the switchback.
  // Store distance along the route as well, for the pools below the lamps.
  const road=new T.BufferAttribute(new Float32Array(p.count*3).fill(12),3)
  const level=new Float32Array(p.count)
  for(let i=1;i<track.length;i++){
    const a=track[i-1]!,b=track[i]!
    const dx=b.x-a.x,dz=b.z-a.z
    const cx=Math.round(col(a.x)),cz=Math.round(row(a.z))
    for(let r=cz-5;r<=cz+5;r++)for(let c=cx-5;c<=cx+5;c++){
      const k=r*stride+c,x=p.getX(k)-a.x,z=p.getZ(k)-a.z
      const t=T.MathUtils.clamp((x*dx+z*dz)/(dx*dx+dz*dz),0,1)
      const d=Math.hypot(x-t*dx,z-t*dz)
      if(d>=road.getY(k))continue
      road.setXYZ(k,dx*z-dz*x>0?d:-d,d,i-1+t)
      level[k]=lerp(a.y,b.y,t)
    }
  }
  for(let k=0;k<p.count;k++){
    const d=road.getY(k)
    if(d<8)p.setY(k,lerp(level[k]!,p.getY(k),smoothstep(d,3.3,8)))
  }
  grid.setAttribute('road',road)
  return {track,ground}
}

// All houses and trees share two draws and the mountains' air and fog.
function instances(group:T.Group,material:T.ShaderMaterial){
  function batch(geometry:T.BufferGeometry){
    const matrices:T.Matrix4[]=[],colors:number[]=[],light:number[]=[]
    function add(x:number,y:number,z:number,w:number,h:number,d:number,color:number,yaw=0,power=0,warm=0){
      matrices.push(new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(w,h,d)).setPosition(x,y,z))
      colors.push(color)
      light.push(power,warm)
    }
    function flush(){
      geometry.setAttribute('fixture',new T.InstancedBufferAttribute(new Float32Array(light),2))
      const mesh=new T.InstancedMesh(geometry,material,matrices.length)
      const tint=new T.Color()
      matrices.forEach((m,i)=>{
        mesh.setMatrixAt(i,m)
        mesh.setColorAt(i,tint.setHex(colors[i]!))
      })
      group.add(mesh)
    }
    return {add,flush}
  }
  const blocks=batch(new T.BoxGeometry())
  const crowns=batch(new T.IcosahedronGeometry(.5,0))
  return {box:blocks.add,crown:crowns.add,finish(){blocks.flush();crowns.flush()}}
}

export function hillside(group:T.Group,grid:T.PlaneGeometry,material:T.ShaderMaterial){
  const {track,ground}=gradeRoad(grid)
  const {box,crown,finish}=instances(group,material)
  const points:number[]=[],lamps:number[]=[]
  const rng=random(7106)
  const stone=0x786d62,steel=0x393939,wood=0x84513a,glass=0x375269
  function tree(x:number,z:number){
    const y=ground(x,z),h=.83+1.32*rng(),pine=rng()<.36
    const w=pine?.23*h:.62*h
    box(x,y+.18*h,z,.075,.68*h,.075,0x554435)
    crown(x,y+.63*h,z,w,h*(pine?.98:.69),w,pine?0x234236:0x456131,rng()*6)
    if(pine)crown(x,y+.91*h,z,w*.68,h*.75,w*.68,0x315745,x)
    if(!pine) crown(x+w*.25,y+.56*h,z+w*.19,w*.82,h*.49,w*.8,0x36532b,rng()*6)
  }

  const lights=random(936)
  let nextLot=0
  for(let i=5;i<track.length-5;i++){
    const at=track[i]!,next=track[i+1]!
    // Orient balconies toward the bay on either leg of a hairpin.
    const yaw=Math.atan((at.z-next.z)/(next.x-at.x))
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const X=(u:number,v:number)=>at.x+c*u+s*v
    const Z=(u:number,v:number)=>at.z-s*u+c*v
    const grade=(u:number,v:number)=>ground(X(u,v),Z(u,v))
    function block(u:number,y:number,v:number,w:number,h:number,d:number,color:number,power=0,warm=0){
      box(X(u,v),y,Z(u,v),w,h,d,color,yaw,power,warm)
      if(power && color===glass){
        points.push(X(u,v+d/2+.012),y,Z(u,v+d/2+.012))
        lamps.push(w,warm,power*.51)
      }
    }
    // One shaded head every 40 m, on the uphill side of the road.
    if(i%4===1){
      const warm=.12+.74*lights()
      const power=.34+.69*lights()
      const y=grade(0,-.76)
      block(0,y+.37,-.76,.018,.79,.018,steel)
      block(0,y+.76,-.67,.024,.023,.2,steel)
      block(0,y+.75,-.56,.063,.033,.104,steel)
      block(0,y+.727,-.56,.053,.016,.087,0xffedbc,power,warm)
      points.push(X(0,-.53),y+.722,Z(0,-.53))
      lamps.push(.28+.12*lights(),warm,power*.55)
    }
    // Irregular stands above the road. Leave the lower verge for house lots.
    if(rng()<.31){
      for(let j=0;j<4;j++){
        const u=rng()*4-2,v=-1.85-rng()*7
        tree(X(u,v),Z(u,v))
      }
    }
    if(i<nextLot || at.y<2 || c<.66)continue
    nextLot=i+6+Math.floor(rng()*3)
    if(rng()<.18){ nextLot+=Math.floor(10+rng()*34);continue }
    const span=2.45+rng()*1.3
    const edge=span/2
    const corners=[grade(-edge,1.45),grade(edge,1.45),grade(-edge,3.7),grade(edge,3.7),grade(0,3.7)]
    const base=Math.max(...corners)+.08, bottom=Math.min(...corners)-.28
    if(base-bottom>2 || base-at.y>.56)continue
    const plaster=rng()<.5?0xd2bfa5:0xb5b0a2
    const trim=rng()<.52?wood:steel
    const warm=rng()
    // Stone podium, entrance steps, terrace and a set-back upper storey.
    block(0,(base+bottom)/2,2.58,span,base-bottom,2.24,stone)
    for(let step=0;step<4;step++){
      const y=lerp(grade(0,.7),base,(step+1)/4)
      block(0,y-.28,.82+.19*step,.87,.56,.2,stone)
    }
    block(0,base,2.63,span+.19,.1,2.38,plaster)
    block(0,base+.18,3.76,span,.035,.035,steel)
    for(const x of [-edge,0,edge])block(x,base+.11,3.76,.032,.16,.032,steel)
    // Timber sunshade over the sitting terrace and a planted parapet.
    if(i%3!==0){
      for(const x of [-edge+.16,-edge+1.02])block(x,base+.26,3.61,.024,.43,.024,wood)
      for(let k=0;k<8;k++)block(-edge+.1+k*.14,base+.48,3.4,.039,.027,.51,wood)
      block(-edge+.59,base+.45,3.61,1.03,.029,.034,wood)
    }
    block(edge-.48,base+.093,3.54,.76,.091,.19,stone)
    block(edge-.48,base+.19,3.54,.72,.14,.17,0x466332)
    block(-.38,base+.24,1.49,.043,.065,.052,0xffd9a4,.48,warm)
    const floors=rng()<.72?2:1
    for(let j=0;j<floors;j++){
      const y=base+.49*j,u=j?span*.13:0,v=3.13-j*.26,w=j?span*.68:span
      block(u,y+.245,2.34,w,.49,2*(v-2.34),plaster)
      block(u,y+.5,2.39,w+.18,.077,2*(v-2.26),trim)
      block(u-w*.32,y+.24,v,w*.19,.45,.08,trim)
      for(let k=0;k<3;k++){
        const power=rng()<.36?0:.43+rng()*.67
        block(u+w*(.094+k*.2),y+.244,v,w*.184,.31,.035,glass,power,warm)
      }
      block(u,y+.24,4.68-v,w*.46,.25,.036,glass)
      block(u+w*.5,y+.245,2.36,.03,.29,.63,glass)
    }
    if(rng()<.53)block(-edge*.6,base+.39,2.16,.24,.78,.32,stone)
    tree(X(edge+.65,2.4),Z(edge+.65,2.4))
    if(rng()<.6) tree(X(-edge-.54,3.7),Z(-edge-.54,3.7))
  }
  finish()
  return {points,lamps,track,ground}
}
