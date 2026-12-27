import * as T from 'three'

// A pair of rising curls. Each sample expands in the camera plane, so
// even a steep view into the cup has depth and no crossed billboard edges.
export function steam(parent:T.Group,x:number,y:number,z:number,radius:number){
  const geometry=new T.InstancedBufferGeometry()
  const quad=new T.PlaneGeometry(2,2)
  geometry.setIndex(quad.index)
  geometry.setAttribute('position',quad.getAttribute('position'))
  geometry.instanceCount=56
  const time={value:0}
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time},
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float time;
      varying float opacity;
      varying vec2 uvSteam;
      void main(){
        float i=float(gl_InstanceID);
        float curl=step(28.,i);
        float age=fract(i/28.+time*(.31+curl*.05));
        float phase=time*1.36-age*6.2+curl*3.14;
        float radius=.17+age*.51;
        float drift=.15+age*.42;
        vec3 center=vec3(drift*sin(phase)+.13*sin(phase*2.2)+.43*age*age,
          .09+age*4.4,drift*cos(phase*.92)-.14*curl);
        vec4 p=modelViewMatrix*vec4(center,1.);
        p.xy+=position.xy*radius*length(modelViewMatrix[0].xyz);
        gl_Position=projectionMatrix*p;
        uvSteam=position.xy;
        opacity=smoothstep(0.,.14,age)*(1.-smoothstep(.18,1.,age))*(.018+.008*cos(phase*1.8));
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying float opacity;
      varying vec2 uvSteam;
      void main(){
        #include <logdepthbuf_fragment>
        float a=max(0.,1.-dot(uvSteam,uvSteam));
        gl_FragColor=vec4(.83,.78,.69,opacity*a*a);
        #include <colorspace_fragment>
      }`,
  }))
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,2.25,0),3)
  mesh.position.set(x,y,z)
  mesh.scale.setScalar(radius)
  parent.add(mesh)
  return (seconds:number,enabled:boolean)=>{
    mesh.visible=enabled && seconds>0
    time.value=seconds
  }
}
