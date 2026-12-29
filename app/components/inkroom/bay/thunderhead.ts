// The volume follows the same curved altitude and virtual km as the low deck.
export const thunderhead=`
  vec3 cellCentre(){
    return vec3(-5.+2.8*sin(.016*seconds),0.,-27.);
  }
  float cellBase(){return 1.38-.48*convection.y;}
  float cellDepth(){return 5.5+4.7*convection.x+2.5*convection.y-cellBase();}
  vec2 cellRange(vec3 eye,vec3 ray,float farD){
    if(convection.x<=0.)return vec2(farD,-1.);
    vec3 q=eye-cellCentre();
    vec2 x=slab(q.x,ray.x,-21.,14.,farD);
    vec2 z=slab(q.z,ray.z,-10.,10.,farD);
    vec2 y=slab(q.y,ray.y,cellBase()-.5*farD*farD/earth,cellBase()+1.1*cellDepth(),farD);
    return vec2(max(x.x,max(y.x,z.x)),min(x.y,min(y.y,z.y)));
  }

  // h is relative to the moving condensation base. Stretch the ice plume
  // downwind and broaden the cold outflow without inflating the whole cell.
  vec2 cellField(vec3 q,float h){
    float skirt=1.-smoothstep(.04,.36,h);
    float ice=smoothstep(.65,.9,h);
    q.x+=h*(1.35+1.05*convection.y);
    q.xz/=1.+convection.y*(vec2(.21,.29)*skirt+vec2(.39,.36)*ice);
    vec3 uv=vec3((q.x+16.)/28.,(10.*h+.8)/12.,(q.z+9.)/18.);
    return textureLod(stormField,uv,0.).rg;
  }
  vec3 cellFlow(vec3 q){
    return q*.059+vec3(.0017,-.0031,.0005)*seconds;
  }
  float boil(vec4 n){
    return 1.31*(n.g-.45)+.79*(n.r-.5)+.52*(n.b-.46);
  }
  vec2 cellDensity(vec3 p,float fine){
    float h=(p.y-cellBase())/cellDepth();
    if(h<=0. || h>=1.1)return vec2(0.);
    vec3 q=p-cellCentre();
    vec2 field=cellField(q,h);
    float mass=4.*field.r-2.;
    if(mass<-.96)return vec2(0.);
    float ice=smoothstep(.73,.89,h)*smoothstep(2.,6.,-q.x);
    vec3 flow=cellFlow(q);
    vec4 n=textureLod(weather,flow,0.);
    mass+=boil(n)*mix(.86,.42,ice)*smoothstep(-.96,-.3,mass);
    if(mass<-.63)return vec2(0.);
    if(mass<1.){
      // Blend the samples, not their coordinates. Interpolating the
      // frequency across the cap would fold the field at its boundary.
      vec3 uv=flow*3.1+vec3(.07,-.06,.08)*(n.rgb-.5);
      vec4 edge=textureLod(weather,uv,0.);
      if(ice>.01)edge=mix(edge,textureLod(weather,uv*vec3(.42,1.6,1.),0.),ice);
      mass+=.49*(edge.g-.45)+.36*(edge.a-.5)+.24*(edge.b-.46);
      if(fine>.01 && mass<.57)
        mass+=fine*.21*(textureLod(weather,uv.zxy*2.61+edge.rgb*.057,0.).g-.46);
    }
    float base=smoothstep(0.,.063,h+.046*(n.a-.5))*smoothstep(0.,.02,h);
    float mask=base*(1.-smoothstep(1.025,1.1,h));
    return vec2(convection.x*mask*smoothstep(-.23,.49,mass),field.g);
  }

  // Resolve the nearest billow, but use only filtered macro relief for
  // distant blockers. Neither light tap repeats the detailed density path.
  float cellShadow(vec3 p,vec3 light){
    vec3 q=p-cellCentre()+light*.34;
    float h=(q.y-cellBase())/cellDepth();
    float nearMass=4.*cellField(q,h).r-2.+.82*boil(textureLod(weather,cellFlow(q),0.));
    float farH=h+light.y*1.38/cellDepth();
    float farMass=cellField(q+light*1.38,farH).r;
    return convection.x*(1.62*smoothstep(-.29,.54,nearMass)
        +3.55*smoothstep(.35,.73,farMass)*(1.-smoothstep(.95,1.08,farH)));
  }

  vec3 cellLight(vec3 p,vec3 light,float phase,vec3 radiance,vec3 haze,float d,vec2 medium){
    float h=clamp((p.y-cellBase())/cellDepth(),0.,1.);
    float storm=convection.y;
    float tau=cellShadow(p,light)+.31*medium.x;
    vec3 beam=exp(-tau*vec3(1.17,.44,.127));
    float powder=1.-exp(-4.*medium.x);
    float sun=dot(beam,vec3(.78*phase,.29,.125))*(.68+.44*powder);
    float rim=beam.x*(1.-powder)*min(phase,3.);
    float lift=smoothstep(.04,.96,h);
    float openSky=medium.y;
    vec3 fill=mix(skyLight*vec3(.21,.245,.31),vec3(.016,.023,.05),night);
    fill*=.29+.69*lift+.57*openSky+.27*beam.y;
    vec3 direct=radiance*(sun+.27*rim);
    direct*=mix(1.,.32+.96*lift,dusk);
    vec3 source=(fill+direct)*mix(1.-.62*storm,1.,lift);
    float peak=max(source.r,max(source.g,source.b));
    float excess=max(peak-.64,0.);
    source*=(peak-excess+.34*excess/(.34+excess))/max(peak,.00001);
    if(convection.z>.001){
      // Two embedded discharge paths per cycle. Light diffuses around
      // their bends and attenuates through the dense foreground column.
      vec3 q=p-cellCentre();
      float side=mod(seconds,17.)<10.?1.:-1.;
      q.x-=side*(1.4+.45*(q.y-4.5)+.56*sin(q.y*2.1));
      q.z-=2.25+.54*cos(q.y*1.73);
      q.y=(q.y-4.6)*.53;
      float glow=1./(1.+dot(q,q));
      source+=vec3(.46,.56,.92)*convection.z*glow*(.62+.56*openSky);
    }
    return mix(source,haze,1.-exp(-.007*max(d-9.,0.)));
  }
`
