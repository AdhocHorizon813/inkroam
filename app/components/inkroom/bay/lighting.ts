import * as T from 'three'
import { floorY } from './survey'
import { rainGlass } from './rain-glass'
import type { fallingRain } from './rainfall'
import { exposureMeter, optics } from './optics'
import type { Conditions } from './conditions'

// Resolve scene-linear light once, before the reading layer and controls.
// Reconstruct view-space distances so contact shadows stay attached as the
// camera moves from the entrance to the desk.
export function lighting(group:T.Group,glass:T.Vector3,ceilingY:number,climate:T.Vector4,
  impacts:ReturnType<typeof fallingRain>['uniforms']){
  const frame=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1),
    minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,
  })
  const size=new T.Vector2()
  const meter=exposureMeter(frame.texture)
  let reflections=true,lensDrops=true
  const uniforms={
    ...impacts,
    wetness:{value:0},meter:{value:null as T.Texture|null},focusDistance:{value:0},
    gtao:{value:false},exposure:{value:true},dof:{value:false},
    image:{value:frame.texture},depth:{value:frame.depthTexture},
    logFar:{value:1},invProjection:{value:new T.Matrix4()},pixels:{value:size},
    reading:{value:0},night:{value:1},detail:{value:1},contactShadows:{value:true},
    glass:{value:glass},paneY:{value:new T.Vector2(floorY+.12,ceilingY-.14)},
    wetLensEnabled:{value:false},
    eyeAxes:{value:new T.Matrix3()},eye:{value:new T.Vector3()},post:{value:true},
  }
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D image,depth;
      uniform vec2 pixels;
      uniform mat4 invProjection;
      uniform float reading,night,detail,logFar;
      uniform bool contactShadows,post,wetLensEnabled;
      vec3 positionAt(vec2 uv){
        float z=texture2D(depth,uv).r;
        // Invert Three's perspective log depth along the view-space ray.
        vec3 ray=(invProjection*vec4(uv*2.-1.,0.,1.)).xyz;
        return ray*((exp2(z*logFar)-1.)/-ray.z);
      }
      ${rainGlass}
      vec3 neighbor(vec3 p,vec2 offset){
        vec3 a=positionAt(st+offset)-p,b=p-positionAt(st-offset);
        return abs(a.z)<abs(b.z)?a:b;
      }
      ${optics}
      vec3 surfaceNormal(vec3 p){
        vec3 dx=neighbor(p,vec2(1.,0.)/pixels);
        vec3 dy=neighbor(p,vec2(0.,1.)/pixels);
        vec3 norm=cross(dx,dy);
        norm/=max(.000000001,length(norm));
        return norm;
      }
      float contact(vec3 p,vec3 norm){
        vec3 dx=neighbor(p,vec2(1.,0.)/pixels);
        float radius=clamp(-p.z*.049,.105,1.5);
        float span=min(67.,radius/max(length(dx),.0001));
        float occlusion=0.;
        int taps=detail>1.?24:14;
        vec2 dir=vec2(.7071,.7071);
        for(int i=0;i<taps;i++){
          float t=(float(i)+.5)/float(taps);
          dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
          vec2 offset=round(dir*(1.+span*t*t));
          vec3 v=positionAt(st+offset/pixels)-p;
          float d=length(v);
          occlusion+=max(0.,(dot(norm,v)-radius*.009)/max(.000001,d)-.05)*(1.-smoothstep(.1,1.,d/radius));
        }
        return 1.-clamp(2.13*occlusion/float(taps),0.,.66);
      }
      vec3 halo(vec2 uv,float level){
        vec3 c=textureLod(image,uv,level).rgb;
        return max(c-vec3(.13),vec3(0.));
      }
      void main(){
        vec3 p=positionAt(st);
        vec4 sceneColor=textureLod(image,st,0.);
        vec3 raw=sceneColor.rgb;
        vec3 col=raw;
        if(glass.x>.001 && eye.z> -6.27)col=wetPane(col,st,p);
        if(post){
          if(dof)col=aperture(col,-p.z);
          float pool=wetness>.01?clamp(1.-sceneColor.a,0.,1.):0.;
          if(-p.z<1700. && ((contactShadows && -p.z<154.) || gtao || pool>.01)){
            vec3 n=surfaceNormal(p);
            if(pool>.01)col=wetGround(col,p,n,pool);
            if(contactShadows && p.z> -154.)col*=contact(p,n);
            if(gtao && dot(n,n)>.5)col*=ambient(p,n);
          }
          // Keep emission in the linear buffer. Glass, moonlight and bridge
          // lamps spread into neighbouring pixels without lifting black levels.
          vec3 bloom=halo(st,2.)*.24+halo(st,3.5)*.34+halo(st,5.)*.46;
          col+=bloom*.41*night*night*smoothstep(24.,47.,-p.z);
          if(exposure)col*=texture2D(meter,vec2(.5)).r;
          vec2 lens=st-.5;
          col*=1.-dot(lens,lens)*.48;
          vec3 shoulder=max(col-.74,0.);
          col=min(col,vec3(.74))+.26*shoulder/(shoulder+.26);
        }
        if(wetLensEnabled)col=wetLens(col,st);
        gl_FragColor=vec4(mix(col,raw,reading),1.);
        #include <colorspace_fragment>
      }`,
  }))
  quad.frustumCulled=false
  const screen=new T.OrthographicCamera()
  const anchor=new T.Group()
  anchor.userData.disposeRoom=()=>{
    meter.dispose()
    frame.dispose()
    quad.geometry.dispose()
    quad.material.dispose()
  }
  group.add(anchor)
  return {
    invalidate:meter.invalidate,
    quality(level:number){
      uniforms.detail.value=level
      const samples=[0,2,4][level]!
      if(samples!==frame.samples)frame.dispose()
      frame.samples=samples
    },
    conditions(s:Conditions){
      reflections=s.reflections
      lensDrops=s.lensDrops
      uniforms.contactShadows.value=s.contactShadows
      uniforms.gtao.value=s.gtao
      uniforms.dof.value=s.dof
      uniforms.exposure.value=s.exposure
    },
    night(amount:number){uniforms.night.value=amount},
    render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,read:number){
      const hdr=renderer.extensions.has('EXT_color_buffer_float')
      uniforms.post.value=!!uniforms.detail.value && hdr
      const wet=glass.x>.001 && camera.position.z> -6.27
      const {x,y,z}=camera.position
      const outside=Math.abs(x)>21 || y>ceilingY || y<floorY || z< -6.5 || z>45.5
      uniforms.wetLensEnabled.value=outside && lensDrops && glass.y>.005
      if(read===1 || (!uniforms.post.value && !wet && !uniforms.wetLensEnabled.value)){
        renderer.render(scene,camera)
        return
      }
      if(!hdr)frame.texture.type=T.UnsignedByteType
      renderer.getDrawingBufferSize(size)
      frame.setSize(size.x,size.y)
      uniforms.logFar.value=Math.log2(camera.far+1)
      uniforms.invProjection.value.copy(camera.projectionMatrixInverse)
      uniforms.reading.value=read
      uniforms.wetness.value=reflections?climate.z:0
      uniforms.focusDistance.value=camera.position.length()<8?camera.position.distanceTo(new T.Vector3(0,.05,.18)):0
      renderer.setRenderTarget(frame)
      renderer.render(scene,camera)
      uniforms.eyeAxes.value.setFromMatrix4(camera.matrixWorld)
      uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld)
      if(uniforms.post.value && uniforms.exposure.value)uniforms.meter.value=meter.update(renderer,screen,size)
      renderer.setRenderTarget(null)
      renderer.render(quad,screen)
    },
  }
}
