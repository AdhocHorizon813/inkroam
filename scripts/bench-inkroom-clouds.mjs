// Optional browser benchmark. Bundle as described in docs/inkroom-bay.md.
// Import the actual scene so sky, terrain, lights and mirrors use production shaders.
import * as T from 'three'
import { selectClouds } from '../app/components/inkroom/bay/valley-clouds'
import { waterfront } from '../app/components/inkroom/bay/waterfront'
import { loadShore } from '../app/components/inkroom/bay/shore'
import { conditions } from '../app/components/inkroom/bay/conditions'
import { random } from '../app/components/inkroom/landscape'
import { eyeY, eyeZ, surveyScale } from '../app/components/inkroom/bay/survey'

async function benchmark(seed) {
  const renderer = new T.WebGLRenderer({ preserveDrawingBuffer: true, logarithmicDepthBuffer: true })
  const gl = renderer.getContext()
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(48, 2, .2, 42000)
  const shore = await loadShore()
  const previous = Math.random
  let bay
  try {
    Math.random = random(seed)
    bay = waterfront(scene, shore)
  } finally {
    Math.random = previous
  }
  const sky = scene.children[0].children.find(m => m.material?.fragmentShader?.includes('vec3 sky('))
  const original = sky.material
  const u = original.uniforms
  // Isolate a ray ending 650 survey units away. This removes mesh cost
  // from the measurement without modifying the volume function.
  const sample = 'vec3 col=sky(ray);'
  if (!original.fragmentShader.includes(sample)) throw Error('Sky entry point changed')
  const clipped = new T.ShaderMaterial({
    uniforms: { ...u, cloudPrecision: u.mountainPrecision },
    side: original.side, vertexShader: original.vertexShader,
    fragmentShader: original.fragmentShader.replace(sample,
      'vec4 a=mountainAir(ray,650.,horizon,.5,false);vec3 col=a.rgb+a.a*vec3(.06,.09,.12);'),
  })
  const meshes = []
  scene.traverse(m => {
    if (!m.material) return
    // The terrain colour/depth pass feeds the visible-surface air pass.
    const volume = !!m.material.uniforms?.heights || (!m.material.defines?.CITY_CLOUDS &&
      [m.material.vertexShader, m.material.fragmentShader].some(s => s?.includes('mountainAir(')))
    meshes.push({ m, visible: m.visible, volume })
  })
  const px = new Uint8Array(4)
  function draw({ mode='sky', w=192, h=96, level=2, quality=100, mt=quality, time=750, t=20,
    pitch=.28, x=0, y=eyeY, z=eyeZ, yaw=0, fov=48, weather={}, loops=0 } = {}) {
    renderer.setSize(w, h)
    camera.fov = fov
    camera.aspect = w/h
    camera.updateProjectionMatrix()
    camera.position.set(x*surveyScale, eyeY+(y-eyeY)*surveyScale, eyeZ+(z-eyeZ)*surveyScale)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    bay.quality(level)
    bay.conditions(conditions({ cloudPrecision: quality, mountainPrecision: mt, riverPrecision: 25, ...weather }), true)
    bay.time(time)
    bay.move(t, 0)
    if (mode === 'clip') selectClouds(clipped, u)
    sky.material = mode === 'clip' ? clipped : original
    for (const {m, visible, volume} of meshes) {
      m.visible = mode === 'all' ? visible : mode === 'ridge' ? volume : m === sky
    }
    const times = []
    for (let i=0; i<=loops; i++) {
      const start = performance.now()
      // Include the history pass in the timer. Advance the wind during
      // repeated draws so the benchmark actually exercises reprojection.
      if (loops) bay.move(t+i/36, 0)
      if (mode === 'all') bay.prepare(renderer, camera)
      else if (mode !== 'clip') bay.prepareClouds?.(renderer, camera)
      renderer.render(scene, camera)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      if (gl.getError() || gl.isContextLost()) throw Error('WebGL failure')
      if (i) times.push(performance.now()-start)
    }
    if (!loops) return renderer.domElement.toDataURL()
    return times
  }
  window.drawClouds = draw
  document.body.append(renderer.domElement)
  const cases = {
    sky: {}, clipped: {mode:'clip', h:80, fov:10, pitch:.07},
    medium: {level:1}, low: {level:0, quality:25},
  }
  const report = document.createElement('pre')
  document.body.append(report)
  report.textContent = 'Seed ' + seed + ' / noise ' + u.weather.value.image.data.slice(0,8).join() + '\n'
  for (const [name, options] of Object.entries(cases)) {
    const times = draw({...options, loops:5}).map(v => Math.round(v*10)/10)
    report.textContent += name + '  ' + times.join(', ') + ' ms  median ' + times.toSorted((a,b)=>a-b)[2] + ' ms\n'
  }
  draw({w:640, h:320})
  document.title = 'Done'
}

benchmark(Number(new URLSearchParams(location.search).get('seed') ?? 124)).catch(error => {
  document.title = 'Failed'
  document.body.append(String(error))
  console.error(error)
})
