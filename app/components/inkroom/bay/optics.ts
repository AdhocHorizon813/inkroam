import * as T from 'three'
import { surveyGLSL, unitsPerMetre, waterLevel } from './survey'
import { rainRipples } from './rain-ripples'

// The scene already resolves to a mipmapped linear HDR buffer. Meter a
// centre-weighted grid on the GPU and retain only two single-pixel targets.
export function exposureMeter(image:T.Texture){
  const target=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  let front=target(),back=target(),last=0
  const uniforms={image:{value:image},previous:{value:front.texture},adapt:{value:1},lod:{value:1}}
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D image,previous;
      uniform float adapt,lod;
      void main(){
        float sum=0.;
        for(int y=0;y<5;y++)for(int x=0;x<5;x++){
          vec2 uv=.5+(vec2(float(x),float(y))-2.)*.163;
          vec3 c=textureLod(image,uv,lod).rgb;
          sum+=log(max(.002,dot(c,vec3(.2126,.7152,.0722))));
        }
        float gain=clamp(pow(.105/exp(sum/25.),.32),.7,1.84);
        if(adapt<1.)gain=mix(texture2D(previous,vec2(.5)).r,gain,adapt);
        gl_FragColor=vec4(gain,0.,0.,1.);
      }`,
  }))
  quad.frustumCulled=false
  return {
    invalidate(){last=0},
    update(renderer:T.WebGLRenderer,screen:T.Camera,size:T.Vector2){
      const now=performance.now()
      uniforms.adapt.value=last?1-Math.exp(-(now-last)/460):1
      last=now
      uniforms.lod.value=Math.max(0,Math.log2(Math.min(size.x,size.y))-3)
      uniforms.previous.value=front.texture
      renderer.setRenderTarget(back)
      renderer.render(quad,screen)
      const old=front;front=back;back=old
      return front.texture
    },
    dispose(){
      front.dispose();back.dispose();quad.geometry.dispose();quad.material.dispose()
    },
  }
}

export const optics=`
  ${surveyGLSL}
  uniform sampler2D meter;
  uniform float wetness,focusDistance;
  uniform bool gtao,exposure,dof;
  const float halfPi=1.57079633;
  // GTAO cosine integral in a slice through the eye ray. Trace the
  // positive and negative horizons independently against log depth.
  float arc(float h,float angle){
    return .25*(cos(angle)+2.*h*sin(angle)-cos(2.*h-angle));
  }
  float ambient(vec3 p,vec3 n){
    vec3 v=normalize(-p);
    float radius=clamp(-p.z*.085,.25,22.);
    float projected=radius*pixels.y/(-2.*p.z*invProjection[1][1]);
    if(projected<2.)return 1.;
    float sum=0.;
    int slices=detail>1.?4:3;
    for(int i=0;i<slices;i++){
      float phi=(float(i)+.17)*3.14159265/float(slices);
      vec2 dir=vec2(cos(phi),sin(phi));
      vec3 axis=normalize(cross(vec3(dir,0.),v));
      vec3 tangent=cross(v,axis);
      vec3 projectedN=n-axis*dot(axis,n);
      float weight=length(projectedN);
      float angle=atan(dot(projectedN,tangent),max(.00001,dot(projectedN,v)));
      vec2 horizon=vec2(-1.);
      for(int j=1;j<=5;j++){
        float stepLen=float(j*j)/25.;
        vec2 delta=round(dir*(1.+min(90.,projected)*stepLen))/pixels;
        for(int k=0;k<2;k++){
          vec2 uv=st+delta*(k==0?1.:-1.);
          if(any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.))))continue;
          vec3 d=positionAt(uv)-p;
          float r=length(d);
          float h=dot(v,d)/max(r,.00001)-.018;
          horizon[k]=max(horizon[k],mix(h,-1.,smoothstep(.22,1.,r/radius)));
        }
      }
      vec2 a=acos(clamp(horizon,-1.,1.));
      sum+=weight*(arc(min(a.x,angle+halfPi),angle)+arc(max(-a.y,angle-halfPi),angle));
    }
    return mix(1.,clamp(sum/float(slices),.22,1.),.78);
  }

  ${rainRipples}
  // Trace only pooled water. Misses retain the district's sky probe.
  vec3 wetGround(vec3 base,vec3 p,vec3 n,float pool){
    vec3 world=surveyPoint(eye+eyeAxes*p);
    float h=world.y-(${waterLevel});
    if(h<.59 || h>.77 || (eyeAxes*n).y<.93 || -p.z>1700.)return base;
    vec3 view=eyeAxes*normalize(-p);
    float pixel=-2.*p.z*invProjection[1][1]/(pixels.y*${unitsPerMetre});
    vec3 waves=rainWaves(world.xz,glass.z,1.,pixel/sqrt(max(.05,view.y)));
    vec2 slope=.085*waves.xy;
    vec3 up=normalize(vec3(slope.x,1.,slope.y))*eyeAxes;
    vec3 dir=reflect(normalize(p),up);
    float stepSize=max(.22,-p.z*.013),dist=stepSize;
    for(int i=0;i<26;i++){
      vec3 r=p+dir*dist;
      if(r.z>=-.02)break;
      vec2 uv=.5-.5*r.xy/(r.z*vec2(invProjection[0][0],invProjection[1][1]));
      if(any(lessThan(uv,vec2(.001)))||any(greaterThan(uv,vec2(.999))))break;
      float gap=positionAt(uv).z-r.z;
      if(gap>0.){
        if(gap>stepSize*2.+.35)break;
        float lo=dist-stepSize,hi=dist;
        for(int j=0;j<4;j++){
          float mid=(lo+hi)*.5;
          r=p+dir*mid;
          uv=.5-.5*r.xy/(r.z*vec2(invProjection[0][0],invProjection[1][1]));
          if(positionAt(uv).z>r.z)hi=mid;else lo=mid;
        }
        vec2 edge=min(uv,1.-uv);
        float fade=smoothstep(.0,.07,min(edge.x,edge.y));
        vec3 bounce=textureLod(image,uv,1.8-1.48*pool+.52*glass.y).rgb;
        base=mix(base,bounce,fade*pool*(.22+.62*pow(1.-abs(dot(dir,up)),3.)));
        break;
      }
      stepSize*=1.21;
      dist+=stepSize;
    }
    return mix(base,rainLight(base,waves,view.xz,night),pool);
  }
  vec3 aperture(vec3 base,float distanceZ){
    float focal=focusDistance>0.?focusDistance:max(.1,-positionAt(vec2(.5)).z);
    float coc=abs(1.-focal/max(.01,distanceZ));
    float radius=smoothstep(.12,1.,coc)*min(16.,pixels.y*.014)*mix(1.,.22,smoothstep(12.,110.,focal));
    if(radius<.6)return base;
    vec3 sum=base;
    float weights=1.;
    vec2 dir=vec2(1.,0.);
    for(int i=0;i<16;i++){
      dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
      vec2 uv=st+dir*radius*sqrt((float(i)+.5)/16.)/pixels;
      float other=-positionAt(uv).z;
      float w=distanceZ>focal?smoothstep(.9,1.18,other/focal):1.;
      vec3 light=textureLod(image,uv,max(0.,log2(radius)-2.)).rgb;
      w*=1.+min(2.,dot(light,vec3(.42)));
      sum+=light*w;weights+=w;
    }
    return sum/weights;
  }
`
