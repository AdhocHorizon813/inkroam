// Use the hall's world-space pane, not screen UVs, for both stationary
// beads and rivulets. The same pane coordinates survive a camera move.
export const rainGlass=`
  uniform mat3 eyeAxes;
  uniform vec3 eye,glass;
  uniform vec2 paneY;
  vec3 beadHash(vec2 cell){
    vec3 p=fract(cell.xyx*vec3(.1031,.103,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.xxy+p.yzz)*p.zyx);
  }
  // xy is the scaled displacement from the bead centre, z the coverage.
  vec3 lensDrop(vec2 delta,vec2 radii,float pixel,float weight){
    vec2 q=delta/radii;
    float edge=clamp(.55*pixel/radii.x,.036,.94);
    float alpha=1.-smoothstep(1.-edge,1.+edge,length(q));
    return vec3(q,alpha*weight*smoothstep(.22,.81,radii.x/pixel));
  }
  vec3 beads(vec2 p,float pitch,float pixel,float seed){
    vec2 grid=p/pitch;
    vec3 h=beadHash(floor(grid)+seed);
    vec2 delta=(fract(grid)-.5-.68*(h.xy-.5))*pitch;
    float age=fract(glass.z*(.031+h.x*.054)+h.z);
    float life=smoothstep(0.,.08,age)*(1.-smoothstep(.71,1.,age));
    float amount=smoothstep(h.z-.12,h.z+.08,glass.x);
    float r=pitch*(.025+.098*h.y*h.y)*(.72+.28*life);
    delta.y+=r*.29*age;
    return lensDrop(delta,vec2(r,r*(1.+.39*h.y)),pixel,amount*life);
  }
  vec3 trickle(vec2 p,float pixel,out float wake){
    float column=floor(p.x/.71);
    vec3 h=beadHash(vec2(column,31.79));
    float time=glass.z*(.39+.84*h.z)+h.y*14.;
    // Vary the speed as the advancing bead pins to and releases from the glass.
    float slide=time+.38*sin(time*2.26)+.048*sin(time*2.67);
    float y=p.y+slide;
    float cycle=floor(y/4.3);
    vec3 jitter=beadHash(vec2(column,cycle));
    float height=mod(y,4.3)-.56-jitter.y*1.67;
    float x=(fract(p.x/.71)-.5)*.71-.34*(jitter.x-.5);
    x+=.044*sin(p.y*3.+h.x*58.)+.012*sin(12.*p.y+h.y*14.);
    float r=.038+.043*jitter.z;
    float amount=smoothstep(.03,.58,glass.y)*smoothstep(jitter.x-.16,jitter.x+.16,glass.x);
    float trail=smoothstep(0.,.1,height)*(1.-smoothstep(.18,1.94,height))*amount;
    wake=trail*(1.-smoothstep(.48*r,1.45*r+pixel,abs(x)));
    vec3 head=lensDrop(vec2(x,height),vec2(r,r*1.48),pixel,amount);
    float row=p.y*7.3+column;
    float bead=fract(sin(floor(row)*12.79)*1789.);
    vec3 tail=lensDrop(vec2(x,(fract(row)-.5)/7.3),vec2(.019,.031)*(.4+bead),pixel,trail);
    vec3 thread=lensDrop(vec2(x,0.),vec2(.012+.007*jitter.y,1.),pixel,trail*.42);
    if(thread.z>tail.z)tail=thread;
    return head.z>tail.z?head:tail;
  }
  vec3 panePoint(vec2 uv){
    vec3 v=(invProjection*vec4(uv*2.-1.,0.,1.)).xyz;
    return eyeAxes*(v/-v.z);
  }
  // Unlike window beads these stay on the lens when the camera turns.
  // Stagger impacts and let larger drops accelerate down the glass.
  vec3 wetLens(vec3 color,vec2 uv){
    float pixel=1./pixels.y;
    vec2 aspect=vec2(pixels.x/pixels.y,1.);
    vec2 grid=uv*aspect*8.;
    vec3 seed=beadHash(floor(grid)+57.);
    float clock=glass.z*(.18+.26*seed.y)+seed.z;
    vec3 h=beadHash(floor(grid)+floor(clock)*3.19);
    float age=fract(clock);
    float coverage=smoothstep(.005,.13,glass.y)*smoothstep(h.z-.09,h.z+.07,.06+.46*glass.y);
    coverage*=smoothstep(.0,.05,age)*(1.-smoothstep(.59,1.,age));
    if(coverage<.002)return color;
    vec2 delta=(fract(grid)-.5-.54*(h.xy-.5))*.125;
    float radius=.0026+.0092*seed.x*seed.x;
    delta.y+=radius*(age*age*1.43-.52);
    vec3 bead=lensDrop(delta,vec2(radius,radius*(1.+.48*age)),pixel,coverage);
    if(bead.z<.002)return color;
    vec2 tap=clamp(uv-bead.xy*.029/aspect,vec2(.001),vec2(.999));
    vec3 refracted=textureLod(image,tap,.75).rgb;
    vec2 glint=bead.xy-vec2(-.24,.48);
    float shine=exp(-dot(glint,glint)*35.);
    float rim=smoothstep(.38,1.,dot(bead.xy,bead.xy));
    vec3 highlight=mix(vec3(.82,.91,1.),vec3(.18,.25,.49),night);
    return mix(color,refracted*(.94-.41*rim)+highlight*(.77*shine+.064*rim),.89*bead.z);
  }
  vec3 wetPane(vec3 color,vec2 uv,vec3 viewPos){
    vec3 ray=panePoint(uv);
    float distanceZ=(eye.z+6.5)/max(.0001,-ray.z);
    vec2 p=eye.xy+ray.xy*distanceZ;
    float pixel=max(.0001,max(length(dFdx(p)),length(dFdy(p))));
    if(ray.z>=0. || -viewPos.z<=distanceZ || abs(p.x)>20.67 || p.y<paneY.x || p.y>paneY.y)return color;
    float frame=min(abs(abs(p.x)-7.),abs(abs(p.x)-11.4));
    if(frame<.07)return color;
    float wake;
    vec3 drop=trickle(p,pixel,wake);
    vec3 fixedBead=beads(p,.43,pixel,8.9);
    if(pixel<.06){
      vec3 fine=beads(p+13.98,.173,pixel,73.16);
      if(fine.z>fixedBead.z)fixedBead=fine;
    }
    fixedBead.z*=1.-wake;
    if(fixedBead.z>drop.z)drop=fixedBead;
    float fade=smoothstep(.23,1.4,eye.z+6.5)*smoothstep(0.,.16,glass.x);
    if(drop.z+wake<.003)return color;
    vec2 q=drop.xy;
    float r=clamp(dot(q,q),0.,1.);
    // The convex cap inverts a small patch of the skyline. Reject taps
    // that would pull a nearer book, lamp or mullion into the refraction.
    vec2 bend=-q*(.032+.049*r)*vec2(pixels.y/pixels.x,1.);
    vec2 tap=clamp(uv+bend,vec2(.001),vec2(.999));
    float behind=-positionAt(tap).z;
    vec3 lens=color;
    if(behind*max(0.,-panePoint(tap).z)>eye.z+6.5){
      lens=textureLod(image,tap,.68).rgb+max(vec3(0.),textureLod(image,tap,2.).rgb-.08)*.58;
    }
    vec2 glint=q-vec2(-.28,.49);
    float spec=exp(-dot(glint,glint)*34.);
    float rim=smoothstep(.41,.97,r);
    float lower=exp(-abs(r-.56)*6.)*max(0.,-q.y);
    vec3 sky=mix(vec3(.64,.81,1.),vec3(.16,.24,.39),night);
    vec3 bead=lens*(.87-.59*rim)+sky*(spec*1.32+lower*.49+.041*rim);
    vec3 streak=color*(1.-.16*wake)+sky*.036*wake;
    return mix(color,mix(streak,bead,drop.z),fade);
  }
`
