// Standalone Edge/WebGL2 flight benchmark. See docs/inkroom-bay.md.
// Time actual hall draws, including GPU backpressure between frames.
// Split queries attribute work approximately to the nearest draw group.
import {createScene} from '../app/components/inkroom/scene'
import * as bay from '../app/components/inkroom/bay/hall'
import {conditions} from '../app/components/inkroom/bay/conditions'
import {viewpoints} from '../app/components/inkroom/bay/viewpoints'
import {bankZ,eyeY,eyeZ,personHeight,surveyMetres,surveyScale,waterLevel} from '../app/components/inkroom/bay/survey'
import {random} from '../app/components/inkroom/landscape'
async function init(){
  const canvas=document.createElement('canvas')
  document.body.append(canvas)
  canvas.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;display:block'
  const shore=await bay.loadShore()
  let renderer,gl,ext,step=()=>{},record=false,detail=false,draws=[],frame,active,prev=''
  const tags=new WeakMap()
  function label(m,c){
    if(m.isMeshDepthMaterial||m.isMeshDistanceMaterial)return 'shadow'
    if(c.userData.inkroomRiverReflection)return 'r-'+label(m,{userData:{}})
    if(c.userData.inkroomFloorReflection)return 'mirrorFloor'
    if(!tags.has(m)){
      const u=m.uniforms||{},src=m.fragmentShader||''
      const pass=m.defines?.SKY_PROBE?'probe'
        :src.includes('gl_FragColor=exp(-depth')?'projection'
        :u.terrainDepth?'mountainAir':u.wetLensEnabled?'post'
        :u.wakes?'water':u.furnitureMap?'oak':src.includes('throughCumulus')?'city'
        :src.includes('vec3 col=sky(ray)')?'sky'
        :src.includes('sqrt(max(col,vec3(0.))*.5)')?'terrain':'other'
      tags.set(m,pass)
    }
    return tags.get(m)
  }
  function segment(tag){
    if(!ext||tag===prev)return
    if(active)gl.endQuery(ext.TIME_ELAPSED_EXT)
    prev=tag
    active=null
    if(!tag)return
    active=gl.createQuery()
    gl.beginQuery(ext.TIME_ELAPSED_EXT,active)
    frame.q.push([tag,active])
  }
  function hook(r){
    renderer=r;gl=r.getContext();ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
    // Per-draw instrumentation only issues queries in split mode.
    const draw=r.renderBufferDirect.bind(r)
    r.renderBufferDirect=(c,s,g,m,o,group)=>{
      if(record&&detail)segment(label(m,c)+(m.defines?.CITY_CLOUDS?'-'+(m.defines.FACADE_BOX?'BoxGeometry':g.type):''))
      draw(c,s,g,m,o,group)
    }
  }
  const module={...bay,hall(...args){
    const h=bay.hall(...args)
    const render=h.render
    h.render=(r,...rest)=>{
      if(!renderer)hook(r)
      if(record){
        frame={at:performance.now(),q:[]}
        draws.push(frame)
        segment(detail?'prep':'all')
      }
      render(r,...rest)
      if(record){
        segment('')
        frame.cpu=performance.now()-frame.at
      }
    }
    return h
  }}
  const noop=()=>{}
  const original=Math.random
  let api
  try{
    Math.random=random(124)
    api=createScene(canvas,document.createElement('div'),{
      changed:noop,busy:noop,clock:()=>step(),preview:noop,blocked:()=>false,
      turn:noop,failed(){throw Error('context lost')},recovering:noop,
    },{id:'bay',module,shore})
  }finally{Math.random=original}
  const base={
    cumulus:true,cloudPrecision:100,mountainPrecision:100,riverPrecision:100,
    cloudShadows:true,cloudShadowSize:4096,cloudShadowRate:'frame',
    shadowSize:8192,shadowDistance:60,cloudPCSS:true,objectPCSS:true,
    exposure:true,gtao:true,dof:true,
  }
  api.conditions(conditions(base))
  api.time(820,'2026-07-08')
  await api.setEdition({pages:[{},{}],paint:async()=>document.createElement('canvas')},0,2)
  const [pier,walk,bridge,above]=viewpoints
  const room={x:0,y:eyeY,z:eyeZ,pitch:-.04,yaw:0,fov:48}
  // Street level next to the Skydive ring, facing inland. Snap to the
  // actual pavement with the same walking controller used in free view.
  const sign={
    x:3.7*surveyScale,z:eyeZ+(bankZ-18.6-eyeZ)*surveyScale,
    y:eyeY+(waterLevel+.295*2.65+(personHeight-.12)/surveyMetres-eyeY)*surveyScale,
    yaw:0,pitch:.045,fov:54,
  }
  const street={sign,avenue:{...sign,yaw:.18},cityWide:{...sign,fov:80},towardRiver:{...sign,yaw:Math.PI}}
  const poses={
    ...street,
    room,pier,walk,bridge,above,sky:{...above,pitch:.86,fov:68},
    wide:{...above,fov:88},zoom:{...bridge,fov:22},water:{...above,pitch:-1.05},
    turn:{...walk},fly:{...above},
    ridge:{...above,z:eyeZ+(-270-eyeZ)*surveyScale,y:eyeY+(32-eyeY)*surveyScale,yaw:0,pitch:.03},
  }
  if(!api.flyTo(room))throw Error('Free view unavailable')
  const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve))
  for(let i=0;i<7;i++)await raf()
  window.stopFlight=()=>{api.destroy();canvas.remove()}
  const debug=gl.getExtension('WEBGL_debug_renderer_info')
  window.device=[gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),canvas.width,canvas.height,!!ext]
  window.measure=async(name,n=36,split=false,opts={})=>{
    if(!Object.hasOwn(poses,name)||!Number.isInteger(n)||n<1)throw Error('Unknown pose or invalid frame count')
    api.conditions(conditions({...base,...opts}));api.time(820,'2026-07-08')
    api.walking(false)
    api.flyTo(poses[name])
    if(Object.hasOwn(street,name)){
      api.walking(true)
      const eye=api.snapshot()
      if(Math.hypot(eye.x-sign.x,eye.z-sign.z)>.01)throw Error('Street viewpoint unavailable')
    }
    for(let i=0;i<6;i++)await raf()
    draws=[];detail=split
    let k=0
    step=()=>{
      if(name==='turn')api.flyTo({...walk,yaw:walk.yaw+1.7*k/n})
      if(name==='fly')api.flyTo({...above,z:above.z-25*surveyScale*k/n})
      k++
    }
    if(ext)gl.getParameter(ext.GPU_DISJOINT_EXT)
    record=true
    for(let i=0;i<=n;i++)await raf()
    record=false;step=noop
    try{
      if(draws.length<2)throw Error('Too few frames. Keep the benchmark tab active.')
      const last=draws.at(-1).q.at(-1)?.[1]
      const deadline=performance.now()+5000
      while(last && !gl.getQueryParameter(last,gl.QUERY_RESULT_AVAILABLE)){
        if(performance.now()>deadline)throw Error('GPU query timeout')
        await raf()
      }
      if(ext&&gl.getParameter(ext.GPU_DISJOINT_EXT))throw Error('GPU disjoint')
    }catch(error){
      for(const f of draws)for(const [,query] of f.q)gl.deleteQuery(query)
      throw error
    }
    const count=draws.length-1
    const stats={},frames=[]
    for(let i=0;i<draws.length;i++){
      const f=draws[i],row={}
      for(const [tag,q] of f.q){
        row[tag]=(row[tag]||0)+gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6
        gl.deleteQuery(q)
      }
      if(i===draws.length-1)break
      row.cpu=f.cpu;row.ms=draws[i+1].at-f.at
      frames.push(row)
      for(const [tag,v] of Object.entries(row))stats[tag]=(stats[tag]||0)+v/count
    }
    stats.fps=1000/stats.ms
    stats.p95=frames.map(t=>t.ms).sort((a,b)=>a-b)[Math.ceil(.95*count)-1]
    return {stats:Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,+v.toFixed(2)])),frames}
  }
}
init().catch(e=>{window.error=e.stack;console.error(e)})
