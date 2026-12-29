// A convective cell over the far shore. Positions and radii use the same
// virtual kilometres as the low deck. Only rays entering its bounds
// evaluate the rising lobes, downwind ice shelf and their self-shadow.
export const thunderhead=`
  vec3 cellCentre(){
    return vec3(-5.+2.8*sin(.016*seconds),0.,-27.);
  }
  vec2 cellRange(vec3 eye,vec3 ray,float farD){
    if(convection.x<=0.)return vec2(farD,-1.);
    vec3 q=eye-cellCentre();
    vec2 x=slab(q.x,ray.x,-21.,14.,farD);
    vec2 z=slab(q.z,ray.z,-11.,11.,farD);
    vec2 y=slab(q.y,ray.y,.8-.5*farD*farD/earth,14.,farD);
    return vec2(max(x.x,max(y.x,z.x)),min(x.y,min(y.y,z.y)));
  }

  float cellTop(){
    return 5.5+4.7*convection.x+2.5*convection.y;
  }
  float lobe(vec3 p,vec3 centre,vec3 radius){
    return 1.-length((p-centre)/radius);
  }
  float cellDensity(vec3 p,bool fine){
    float storm=convection.y;
    float base=1.38-.48*storm;
    float h=(p.y-base)/(cellTop()-base);
    if(h<=0. || h>=1.08)return 0.;
    vec3 local=p-cellCentre();
    // Let the cauliflowers boil upwards under a wind-sheared cap.
    vec3 flow=local*vec3(.031,.042,.031)+vec3(.0013,-.0023,.0004)*seconds;
    vec4 swirl=textureLod(weather,flow,0.);
    vec3 q=vec3(local.x+2.1*h,h,local.z);
    q+=(swirl.rgb-.48)*vec3(2.4,.09,2.);
    float core=lobe(q,vec3(0.,.45,0.),vec3(4.7,.58,4.1));
    float updraft=lobe(q,vec3(.7,.74,-.6),vec3(3.1,.32,3.3));
    float flank=lobe(q,vec3(4.3,.35,.8),vec3(3.45,.39,3.2));
    float bank=lobe(q,vec3(-4.2,.28,-.3),vec3(3.6,.34,3.5));
    float foot=lobe(q,vec3(.2,.115,.1),vec3(8.4+2.*storm,.185,5.6));
    float mass=max(max(core,updraft),max(foot,max(flank,bank)));
    // At the inversion the updraft fans out much farther downwind.
    float shelf=lobe(q,vec3(-2.5-1.8*storm,.872,0.),vec3(7.1+4.4*storm,.112,4.8+2.*storm));
    mass=max(mass,shelf*.53);
    mass+=.45*(swirl.a-.5)+.29*(swirl.g-.46);
    if(mass<-.18)return 0.;
    if(fine && mass<.42){
      vec4 edge=textureLod(weather,flow*3.7+swirl.rgb*.12,0.);
      mass+=.21*(edge.g-.47)+.14*(edge.a-.5);
      if(detail>0. && cloudPrecision>.5)
        mass+=.104*(textureLod(weather,flow*11.+edge.rgb*.08,0.).b-.46);
    }
    float profile=smoothstep(0.,.067,h)*(1.-smoothstep(.95,1.08,h));
    return convection.x*profile*smoothstep(-.095,.235,mass);
  }

  vec3 cellLight(vec3 p,vec3 light,float phase,vec3 radiance,vec3 haze,float d){
    float h=clamp(p.y/cellTop(),0.,1.);
    float storm=convection.y;
    float tau=1.2*cellDensity(p+light*.46,false)
             +3.2*cellDensity(p+light*1.95,false);
    vec3 beam=exp(-tau*vec3(1.45,.51,.15));
    float sun=dot(beam,vec3(.69*phase,.23,.105));
    float lift=smoothstep(.09,.93,h);
    vec3 fill=mix(skyLight*vec3(.14,.17,.24),vec3(.012,.019,.045),night);
    vec3 source=(fill*(.56+1.16*lift)+radiance*sun)*mix(1.-.65*storm,1.,lift);
    source*=1./max(1.,max(source.r,max(source.g,source.b)));
    vec3 glow=(p-cellCentre()-vec3(1.3,4.6,2.9))/vec3(3.8,2.4,2.3);
    source+=vec3(.26,.31,.52)*convection.z*exp(-dot(glow,glow));
    return mix(source,haze,1.-exp(-.009*max(d-9.,0.)));
  }
`
