import * as T from 'three'
import district from './district.bin?url'
import bankDay from './bank-day.webp'
import bankNight from './bank-night.webp'
import bridgeDay from './viaduct-day.webp'
import bridgeNight from './viaduct-night.webp'

// Decode before swapping rooms. A failed request leaves the current room intact.
export async function loadShore() {
  const load=async(url:string)=>{
    const image=new Image()
    image.src=url
    await image.decode()
    return image
  }
  const geometry=fetch(district).then(response=>{
    if(!response.ok || !response.body) throw new Error('Missing waterfront geometry')
    return new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()
  })
  const [day,night,bridge,lamps,model]=await Promise.all([
    load(bankDay),load(bankNight),load(bridgeDay),load(bridgeNight),geometry,
  ])
  return { day, night, bridge, lamps, model }
}
export type Shore = Awaited<ReturnType<typeof loadShore>>

// Blender rendered against transparent film. Premultiplying before building
// the mip chain keeps subpixel stay cables and rooftops free of black fringes.
export function plate(image:HTMLImageElement) {
  const texture=new T.Texture(image)
  texture.premultiplyAlpha=true
  texture.needsUpdate=true
  return texture
}
