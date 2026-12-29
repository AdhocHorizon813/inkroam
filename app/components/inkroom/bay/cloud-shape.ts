import * as T from 'three'

// Bake the slowly changing part of the cloud into wind coordinates.
// Three periods of the 64³ billows fit one period of the humidity map.
// RG8 = unthresholded mass, local height. Leave the erosion to the shader.
export const cloudSpan=72, cloudFloor=.91, cloudCeiling=3.5
export function cloudShape(weather:T.Data3DTexture){
  const width=192, layers=24
  const data=new Uint8Array(width*width*layers*2)
  const field=weather.image.data as Uint8Array
  const index=(x:number,y:number,z:number)=>4*((x&63)+64*(y&63)+4096*(z&63))
  const {lerp,smoothstep,clamp}=T.MathUtils
  function horizontal(x:number,y:number,z:number){
    const i=Math.floor(x),k=Math.floor(z)
    return lerp(
      lerp(field[index(i,y,k)]!,field[index(i+1,y,k)]!,x-i),
      lerp(field[index(i,y,k+1)]!,field[index(i+1,y,k+1)]!,x-i),z-k)/255
  }
  function body(i:number){
    return (.57*field[i+3]!+.31*field[i+1]!+.12*field[i+2]!)/255
  }
  // Keep writes contiguous and evaluate the altitude slice just once.
  const coverage=new Float32Array(width*width)
  const tops=new Uint8Array(width*width)
  const bases=new Uint8Array(width*width)
  for(let z=0;z<width;z++)for(let x=0;x<width;x++){
    const u=(x+.5)/3,v=(z+.5)/3
    const moisture=horizontal(u-.5,10,v-.5)
    const eddy=horizontal(4*u-.5,43,4*v-.5)
    // A separate, slowly varying convection field breaks up the common
    // ceiling into shallow banks and rising lobes. Keep all fields periodic.
    const convection=horizontal(v-.5,31,-u-.5)
    coverage[x+z*width]=1.02*(moisture-.60)+.085*(convection-.54)
    tops[x+z*width]=Math.round(15*smoothstep(.72*convection+.28*moisture,.29,.76))
    // Quantise base height over its 0.7 km range (2.75 m per bin).
    const offset=.56*(.6-moisture)+.52*(eddy-.5)
    bases[x+z*width]=Math.round(255*clamp((offset+.34)/.70,0,1))
  }
  const billows=new Float32Array(64*64)
  const heights=new Uint8Array(16*256), erosion=new Float32Array(16*256)
  let offset=0
  for(let y=0;y<layers;y++){
    const altitude=lerp(cloudFloor,cloudCeiling,y/(layers-1))
    const level=altitude*3.33-.5
    const j=Math.floor(level)
    for(let z=0;z<64;z++)for(let x=0;x<64;x++){
      billows[x+64*z]=lerp(body(index(x,j,z)),body(index(x,j+1,z)),level-j)
    }
    // Tabulate the vertical profiles for 16 tower heights and 256 bases.
    for(let b=0;b<heights.length;b++){
      const base=cloudFloor+.70*(b&255)/255
      const top=lerp(2.15,cloudCeiling,(b>>8)/15)
      const h=clamp((altitude-base)/(top-base),0,1)
      heights[b]=Math.round(255*h)
      erosion[b]=.33*(1-smoothstep(h,0,.17)*(1-smoothstep(h,.36,1)))
    }
    let column=0
    for(let z=0;z<width;z++)for(let x=0;x<width;x++){
      const b=bases[column]!+256*tops[column]!
      const billow=billows[(x&63)+64*(z&63)]!
      const mass=billow+coverage[column++]!-erosion[b]!
      data[offset++]=Math.round(255*clamp(mass,0,1))
      data[offset++]=heights[b]!
    }
  }
  const texture=new T.Data3DTexture(data,width,width,layers)
  texture.format=T.RGFormat
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.minFilter=texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}
