import * as T from 'three'

// A seeded panorama keeps the same river, field boundaries and houses all day.
export function random(seed: number) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
}
export function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

export function timber() {
  const r = random(733)
  return paint(1536, 768, c => {
    const image = c.createImageData(1536, 768)
    for (let y = 0; y < 768; y++) {
      const plank = Math.floor(y / 96)
      let grain = 0
      for (let x = 0; x < 1536; x++) {
        const v = y + 3 * Math.sin(x / 168 + y / 45) + 6 * Math.sin(x / 375 - y / 46)
          + 9 * Math.exp(-((x - (plank * 453 % 1450)) ** 2 / 7000)) * Math.sin(y / 23)
        grain = grain * .91 + (r() - .5) * 5
        const light = 10 * Math.sin(plank * 7) + Math.sin(v * 2.7) * 3 + grain
          + 9 * Math.sin(v / 5) + 5 * Math.sin(v * .65) - 18 * Math.pow(Math.abs(Math.cos(v * .41)), 14)
          + (r() - .5) * 12 - (y % 96 === 0 ? 46 : y % 96 === 1 ? -14 : 0)
        const i = (y * 1536 + x) * 4
        image.data.set([174 + light, 108 + light * .85, 67 + light * .65, 255], i)
      }
    }
    c.putImageData(image, 0, 0)
  })
}

const day = [
  // hour, zenith, horizon, valley, sun, skylight, direct strength, lamp
  [0,0x091632,0x38436b,0x40507a,0xffd7a6,0x8495cc,0,1],
  [5,0x394977,0xe6a996,0x9383a8,0xffbd83,0xb8bded,0,.85],
  [7,0x5b9cca,0xffe1b3,0xe6d7b9,0xffd1a3,0xffead2,0,.32],
  [11,0x3a99dd,0xd9f4fc,0xffffff,0xfff5e4,0xe5f6ff,0,.05],
  [13,0x328cce,0xfff3d5,0xfff6df,0xfff4dc,0xe1eeff,1.65,0],
  [16.5,0x4c90c2,0xffdfac,0xffe5bd,0xffdda2,0xd1e0ff,2.32,.12],
  [18.3,0x7469a3,0xff9256,0xe59372,0xffac68,0xf3bad1,1.24,.57],
  [19.15,0x273b80,0xc47a90,0x686498,0xffa565,0x9bacff,0,.93],
  [21,0x101d47,0x485382,0x485789,0xffda9b,0x889ce2,0,1],
  [24,0x091632,0x38436b,0x40507a,0xffd7a6,0x8495cc,0,1],
] as const

export function daylight(minutes: number) {
  const t = minutes / 60
  const i = day.findIndex(k => k[0] > t)
  const a = day[i - 1]!, b = day[i]!
  const f = T.MathUtils.smoothstep(t, a[0], b[0])
  const color = (j: number) => new T.Color(a[j]).lerp(new T.Color(b[j]), f)
  const amount = (j: number) => T.MathUtils.lerp(a[j]!, b[j]!, f)
  const slope = T.MathUtils.clamp(.12 + (18.9 - t) * .21, .09, 1.85)
  return { top: color(1), bottom: color(2), valley: color(3), sun: color(4), ambient: color(5),
    power: amount(6), lamp: amount(7), slope, dx: T.MathUtils.clamp((t - 15.2) * .32, -1.5, 1.2) }
}

export function landscape(scene: T.Group) {
  const r = random(290)
  function plane(z: number, map: T.Texture) {
    const layer = new T.Mesh(new T.PlaneGeometry(32, 14), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
    layer.position.set(0, 1.9, z)
    layer.renderOrder = -20 + z
    scene.add(layer)
    return layer
  }
  const sky = new T.Mesh(new T.PlaneGeometry(38, 19), new T.ShaderMaterial({
    uniforms: { topColor: { value: new T.Color() }, horizon: { value: new T.Color() }, sun: { value: new T.Vector2() }, strength: { value: 1 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 p;
      void main(){
        p=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec2 p; uniform vec3 topColor,horizon; uniform vec2 sun; uniform float strength;
      void main(){
        #include <logdepthbuf_fragment>
        float d=length((p-sun)*vec2(2.,1.));
        vec3 c=mix(horizon,topColor,smoothstep(.418,.717,p.y));
        c+=vec3(1.,.65,.24)*strength*(exp(-16.*d)*.53+2.*(1.-smoothstep(.016,.0175,d)));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  }))
  sky.position.set(0, 2.2, -11)
  scene.add(sky)
  const stars = plane(-10.7, paint(1536, 672, c => {
    c.fillStyle = '#ffeecb'
    for (let i = 0; i < 740; i++) c.fillRect(r()*1536,r()*400,r()*2,1.3)
  }))
  const clouds = plane(-10, paint(2048, 896, c => {
    // Vary the clouds without advancing the seeded terrain generator.
    const offset=Math.random()
    for (let k = 0; k < 42; k++) {
      const x = ((r()+offset)%1)*2048, y = 130 + r()*346, size = 12 + r()*62
      for (let j = 0; j < 55; j++) {
        const a = (r()-.5)*4, rad = (.12+r()*.42)*size
        const h = y - (1-Math.abs(a)*.5)*size*r()*.8
        c.fillStyle = j < 35 ? '#fff9e8e6' : '#c3cedb55'
        c.beginPath()
        c.ellipse(x+a*size, j<35?h:y, rad*1.6, rad*(j<35?.48:.18), 0, 0, Math.PI*2)
        c.fill()
      }
    }
  }))
  const hills = plane(-8, paint(2048,896,c => {
    const colors = ['#a5b6cb','#91adbd','#668ca4','#537e83','#51877a','#48756a','#395f5c']
    colors.forEach((color,k) => {
      const ridge = new Float32Array(2048)
      let noise = 0
      for (let x = 0; x < 2048; x++) {
        noise = noise*.955 + (r()-.5)*2.2
        const y = 423 + 22*k + 17*Math.sin(x*.012 + k*2.5) + 5*Math.sin(x*.043 + k)
          + 38*Math.cos((x-906)*.012) + noise
        ridge[x] = y
        c.fillStyle = color
        c.fillRect(x,y,1,896-y)
        c.fillStyle = '#fcf6c01f'
        c.fillRect(x,y,1,r()*19)
      }
      for(let i=0;i<1700;i++) {
        const x=Math.floor(r()*2048), y=ridge[x]!+r()*62
        c.fillStyle=r()<.42?'#ffeaba24':'#2047591f'
        c.fillRect(x,y,1+r()*13,.4+r()*1.6)
      }
    })
    // The river winds between opposing sunlit slopes, narrowing into the pass.
    for (let y = 480; y < 896; y++) {
      const d = (y-480)/400
      const x = 927 + Math.sin(d*29)*Math.sqrt(d)*121-85*d
      c.fillStyle = '#a7cbd4'
      c.fillRect(x,y,1+64*d,1)
      c.fillStyle = '#fff1bd'
      c.fillRect(x+r()*17*d,y,46*d*r(),1)
    }
    for (const sign of [1,-1]) {
      for(let i=0;i<3;i++) {
        const base = 576+i*41
        for(let x=0;x<2048;x++){
          const dx=(x-900)*sign
          if(dx<60)continue
          const y=base-dx*.41+Math.sin(dx*.04+i)*6+r()*2
          c.fillStyle=['#8d9c5d','#81965c','#3c705b'][i]!
          c.fillRect(x,y,1,310)
          c.fillStyle='#ffe78c7a'
          c.fillRect(x,y,1,6+4*Math.sin(x*.076)+r()*3)
          if(r()<.58) {
            c.fillStyle='#335c50'
            c.fillRect(x,y+12+r()*25,2,2+r()*8)
          }
        }
      }
    }
  }))
  const windows:number[][]=[]
  const houses = plane(-6.7, paint(2048,896,c => {
    for (let i=0;i<430;i++) {
      const x = r()*2048, y = 558+r()*136-Math.abs(x-913)*.21, w = 5+r()*18
      if(Math.abs(x-913)<48) continue
      c.fillStyle = '#365b45'
      c.beginPath();c.ellipse(x,y+w*.54,w*1.42,w*.48,0,0,6.29);c.fill()
      c.fillStyle = '#f6ddaf'
      c.fillRect(x,y,w,w*.53)
      c.fillStyle='#ae8a6d'
      c.fillRect(x+w*.74,y,w*.26,w*.53)
      c.fillStyle=r()<.5?'#95614e':'#595067'
      c.beginPath(); c.moveTo(x-1,y); c.lineTo(x+w*.22,y-w*.28); c.lineTo(x+w*.83,y-w*.28)
      c.lineTo(x+w+1,y); c.fill()
      c.fillStyle='#435660'
      for(let j=0;j<2;j++) c.fillRect(x+w*(.12+.32*j),y+w*.15,w*.14,w*.21)
      if(r()<.53)windows.push([x+w*.12,y+w*.15,w*.15])
    }
  }))
  const trees = plane(-4.5, paint(2048,896,c => {
    // Small sprays frame the view, leaving the river and the sun unobstructed.
    const colors=['#163933','#25553d','#4a733c','#77963c','#abb651','#f2dc78']
    function spray(x:number,y:number,s:number){
      for(let j=0;j<110;j++){
        const a=r()*6.28, d=Math.sqrt(r())*s
        const u=x+Math.cos(a)*d,v=y+Math.sin(a)*d*.69
        c.fillStyle=colors[Math.floor((1-Math.sin(a))*1.45+r()*3)]!
        c.beginPath();c.ellipse(u,v,1+r()*4,1+r()*1.5,r()*3,0,6.29);c.fill()
      }
    }
    for(const side of [-1,1]){
      for(let i=0;i<36;i++){
        const y=242+i*8, x=(side===1?1200:539)-side*(r()*54+Math.max(0,390-y)*.66)
        spray(x,y,31+r()*45)
      }
    }
  }))
  const lights = plane(-6.69, paint(2048,896,c => {
    c.fillStyle='#ffe1a0'; c.shadowColor='#ff9d4a'; c.shadowBlur=5
    for(const [x,y,w] of windows) c.fillRect(x!,y!,w!,w!)
  }))
  return {
    relight(l: ReturnType<typeof daylight>) {
      const u = sky.material.uniforms
      u.topColor!.value.copy(l.top); u.horizon!.value.copy(l.bottom)
      u.sun!.value.set(.397+l.dx*.14,.52+l.slope*.115)
      u.strength!.value = l.power*.5
      for(const p of [hills,houses,trees,clouds]) p.material.color.copy(l.valley)
      stars.material.opacity = Math.pow(l.lamp, 8)
      lights.material.opacity = Math.pow(l.lamp, 5)
      clouds.material.opacity = .75-l.lamp*.52
    },
    move(t:number) {
      clouds.position.x = .9*Math.sin(t*.019)
      trees.position.x = Math.sin(t*.8)*.036 + Math.cos(t*1.44)*.012
    },
  }
}
