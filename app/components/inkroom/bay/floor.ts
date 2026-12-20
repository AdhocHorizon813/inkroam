import { shadowVertex,castCoordinates,shadowFragment,receiveSun } from './shadows'
import * as T from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'

// Vertical blur approximates the long specular streaks seen at grazing
// angles on varnished oak. The joints and grain stay in world space.
const shader = {
  name:'BayOak',
  uniforms:{
    color:{value:null}, textureMatrix:{value:null}, tDiffuse:{value:null},
    sunColor:{value:new T.Color()},skyLight:{value:new T.Color()},
    radiance:{value:null}, detail:{value:1}, sunDir:{value:new T.Vector3()},ceilingY:{value:0},direct:{value:0},night:{value:1}, mirror:{value:1},
  },
  vertexShader:`
    ${shadowVertex}
    uniform mat4 textureMatrix;
    varying vec4 reflected;
    varying vec3 world;
    void main(){
      reflected=textureMatrix*vec4(position,1.);
      world=(modelMatrix*vec4(position,1.)).xyz;
      vec3 n=vec3(0.,1.,0.);
      ${castCoordinates}
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader:`
    ${shadowFragment}
    uniform sampler2D tDiffuse,radiance;
    uniform float detail;
    uniform float night,mirror,direct,ceilingY;
    uniform vec3 sunDir,sunColor,skyLight;
    varying vec4 reflected;
    varying vec3 world;
    float grainHash(vec2 p){return fract(sin(dot(p,vec2(37.1,115.3)))*4197.887);}
    void main(){
      #include <logdepthbuf_fragment>
      vec2 board=vec2(world.x*2.65,world.z*.34);
      board.y+=grainHash(vec2(floor(board.x),1.));
      vec2 edge=.5-abs(fract(board)-.5);
      vec2 aa=max(fwidth(vec2(world.x*2.65,world.z*.34)),vec2(.001));
      vec2 jointWidth=vec2(.012,.0017);
      vec2 gap=(1.-smoothstep(jointWidth-aa*.5,jointWidth+aa*.5,edge))*min(vec2(1.),jointWidth/aa);
      float joint=max(gap.x,gap.y);
      float id=grainHash(floor(board));
      float vein=sin(world.x*235.+sin(world.z*1.2+world.x*3.)+id*10.);
      vec3 ray=normalize(world-cameraPosition);
      float fresnel=pow(1.-abs(ray.y),3.);
      float pores=grainHash(floor(world.xz*vec2(91.,3.)));
      float grain=.77+.19*id+.05*vein+.11*pores;
      vec3 oak=mix(vec3(.104,.077,.064)*skyLight,vec3(.008,.013,.022),night);
      float slope=ray.x/(-min(ray.z,-.001));
      float windowX=abs(slope*(cameraPosition.z+6.5));
      float frame=1.-smoothstep(20.,21.,windowX);
      frame*=.26+.74*smoothstep(.03,.52,min(abs(windowX-7.),abs(windowX-11.4)));
      float u=.5+slope*(cameraPosition.z+83.)/134.64+.002*(vein+pores-.5);
      vec3 band=textureLod(radiance,vec2(u,.32),3.3).rgb;
      band+=.64*textureLod(radiance,vec2(u,.408),4.4).rgb;
      vec3 light=mix(skyLight*.72,.24*mix(band,vec3(dot(band,vec3(.2126,.7152,.0722))),.55)*band,night)*frame;
      if(mirror>.0){
        vec2 uv=reflected.xy/reflected.w;
        vec3 sum=vec3(0.);
        float jitter=grainHash(floor(gl_FragCoord.xy));
        float extent=.05+.13*smoothstep(-6.,15.,world.z);
        int samples=detail>1.?39:17;
        for(int i=0;i<samples;i++){
          float t=(float(i)+jitter)*2./float(samples)-1.;
          vec2 offset=vec2(.0025*sin(float(i)*4.4+vein)+.0015*(id-.5),t*extent);
          sum+=texture2D(tDiffuse,uv+offset).rgb*(1.-abs(t)*.75);
        }
        light=mix(light,sum/(float(samples)*.625),mirror);
      }
      float falloff=1.-smoothstep(-4.,24.,world.z)*.88;
      vec3 scatter=band*band*vec3(.92,1.08,1.32)*night*frame;
      vec3 col=oak*(.28+.6*falloff)+(light*mix(.36,.71,night)+scatter*.18)*fresnel*falloff;
      col+=vec3(.054,.021,.008)*exp(-.18*dot(world.xz,world.xz))*night;
      vec2 aperture=world.xy+sunDir.xy*(world.z+6.5)/max(-sunDir.z,.001);
      float beam=(1.-smoothstep(ceilingY-.11,ceilingY+.06,aperture.y))*(1.-smoothstep(20.52,20.78,abs(aperture.x)));
      col+=vec3(.128,.084,.056)*sunColor*direct*sunlight()*beam;
      col*=grain*(1.-joint*.42);
      col*=.26+.74*smoothstep(.5,1.25,length(world.xz/vec2(3.65,2.85)));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
}

export function oakFloor(group:T.Group,radiance:T.Texture,floorY:number,ceilingY:number) {
  const floor=new Reflector(new T.PlaneGeometry(43,52),{
    shader, textureWidth:640, textureHeight:360, multisample:0, clipBias:.001,
  })
  floor.position.set(0,floorY,19.45)
  floor.rotation.x=-Math.PI/2
  receiveSun(floor)
  group.add(floor)
  const target=floor.getRenderTarget()
  const uniforms=(floor.material as T.ShaderMaterial).uniforms
  uniforms.radiance!.value=radiance
  uniforms.ceilingY!.value=ceilingY
  const render=floor.onBeforeRender
  let width=640
  floor.onBeforeRender=function(renderer,scene,camera,geometry,material,drawGroup) {
    if(camera.position.y<=floor.position.y)return
    const strength=width ? T.MathUtils.smoothstep(camera.position.z,4,9) : 0
    uniforms.mirror!.value=strength
    if(!strength) return
    const aspect=(camera as T.PerspectiveCamera).aspect
    target.setSize(Math.round(width*Math.min(aspect,1)),Math.round(width/Math.max(aspect,1)))
    render.call(this,renderer,scene,camera,geometry,material,drawGroup)
  }
  floor.userData.disposeRoom=()=>target.dispose()
  return {
    quality(level:number) { width=[0,896,1920][level]!; uniforms.detail!.value=level },
    time(amount:number,direct:number,dir:T.Vector3,sunColor:T.Color,skyLight:T.Color) {
      uniforms.sunColor!.value.copy(sunColor)
      uniforms.skyLight!.value.copy(skyLight)
      uniforms.sunDir!.value.copy(dir)
      uniforms.night!.value=amount
      uniforms.direct!.value=direct
    },
  }
}
