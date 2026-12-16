import {
  Scene, OrthographicCamera, WebGLRenderer, Mesh, PlaneGeometry,
  DoubleSide, ShaderMaterial, Vector3, Group
} from 'three';
import {buildWatch} from './stopwatch.js';

// Fold the surface in local space, then use its actual slope to reflect the studio lights.
const vertexShader = `
  varying vec3 point, slope;
  varying vec2 st;
  uniform float time, layer, spread;
  float fold(vec2 p){
    float x=p.x, z=p.y, t=time*.85+layer*.19;
    float curl=.55*pow(abs(x*.5),2.)+.19*z*z;
    float wave=.21*sin(3.*x+1.68*z+t)+.15*cos(3.5*z-1.9*x-.74*t)
              +.071*sin(4.*x-3.9*z+cos(t))+.036*cos(6.*x+4.3*z+t);
    return curl + wave*(.48+spread*.36+length(p)*.15)-.45;
  }
  void main(){
    vec2 p=position.xy;
    st=uv;
    float y=fold(p);
    vec3 n=normalize(vec3(y-fold(p+vec2(.012,0.)),.012,y-fold(p+vec2(0.,.012))));
    slope=normalMatrix*n;
    vec4 world=modelMatrix*vec4(p.x,y,p.y,1.);
    point=world.xyz;
    gl_Position=projectionMatrix*viewMatrix*world;
  }`;
const fragmentShader = `
  uniform vec3 tint;
  uniform float layer, spread;
  varying vec3 point, slope;
  varying vec2 st;
  void main(){
    vec3 n = normalize(slope);
    if(n.z<0.) n=-n;
    vec3 r=reflect(vec3(0.,0.,-1.),n);
    float a=dot(r,normalize(vec3(.72,.95,.28)));
    float b=dot(r,normalize(vec3(-.96,.66,.45)));
    float spec=.43*exp(-pow(abs(a-.21)*3.6,2.))+.32*exp(-pow(abs(b+.14)*6.,2.));
    float edge=min(min(st.x,st.y),min(1.-st.x,1.-st.y));
    float ao=layer<.5 ? 1.-.88*exp(-1.15*dot(point.xz,point.xz))*(1.-spread*.42)
                        : .54+.46*exp(-7.*edge)+spread*.14;
    float brightness=.39+.21*n.z+.21*r.x+.15*r.y+spec*.89;
    vec3 col=tint*brightness;
    col+=vec3(.98,.97,1.)*(spec*.13+.15*pow(1.-n.z,3.)+.18*(1.-smoothstep(0.,.006,edge)));
    col+=vec3(.055,.04,.015)*max(0.,-r.x)*n.z;
    col*=ao;
    float grain=fract(sin(dot(floor(st*990.),vec2(18.19,43.9)))*4632.);
    gl_FragColor=vec4(col+.057*(grain-.5),1.);
  }`;

// The hero is decorative. Fall back to the still render on devices without WebGL.
export function mount(canvas) {
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if(!context) return;
  const renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true});
  const scene=new Scene();
  const camera=new OrthographicCamera(-3.42,3.42,3.42,-3.42,.1,40);
  camera.position.set(0,5,10);
  camera.lookAt(0,0,0);
  const {watch,hand}=buildWatch();
  const stack=new Group();
  scene.add(stack,watch);
  const time={value:0},spread={value:0};
  const foil=new PlaneGeometry(4.52,3.72,92,72);
  const silver=[.96,.97,1], graphite=[.34,.34,.39];
  const layers=[silver,graphite,[1.26,1.26,.026],[1.16,1.11,.07],[1,.98,.92],graphite,
    [.51,.49,.52],[1.35,.59,.12],silver].map((color,i)=>{
    const sheet=new Mesh(foil,new ShaderMaterial({
      uniforms:{time,spread,layer:{value:i},tint:{value:new Vector3(...color)}},
      vertexShader,fragmentShader,side:DoubleSide
    }));
    stack.add(sheet);
    return sheet;
  });
  const hero=canvas.closest('.hero');
  let frame,active=false,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,last=0,elapsed=0,x=0,y=0,dx=0,dy=0,hover=0,target=0;
  function paint(){
    const t=elapsed;
    time.value=t;
    if(!paused){
      x+=(dx-x)*.07;
      y+=(dy-y)*.07;
      hover+=(target-hover)*.07;
    }
    const lift=.5-.5*Math.cos(t*1.12);
    const scroll=paused?0:Math.min(1,Math.max(0,-hero.getBoundingClientRect().top/hero.clientHeight));
    spread.value=.12+lift*.61+hover*.24+scroll*.35;
    layers.forEach((sheet,i)=>{
      sheet.position.y=.22-i*(.172+spread.value*.087);
      sheet.rotation.y=-.6+Math.sin(i*2.4)*.042+i*.006+spread.value*.076*Math.cos(i);
    });
    stack.rotation.y=x*.12+.045*Math.sin(.83*t);
    stack.rotation.z=.06+x*.034;
    stack.position.y=-.02+scroll*.14;
    watch.position.set(.11+x*.13,.72+spread.value*.67+y*.07,.12+.08*lift);
    watch.rotation.set(-.91+.14*lift+y*.16,-.35+x*.34+.16*Math.sin(.98*t),-.39+.1*Math.sin(t*.84)-scroll*.55,'YXZ');
    hand.rotation.z=-Math.PI*2*(8+Math.floor(t*5)/5)/60;
    renderer.render(scene,camera);
  }
  function animate(now){
    if(!active||paused||document.hidden) return;
    if(now-last>30){
      elapsed+=Math.min((now-last)/1000,.08);
      last=now;
      paint();
    }
    frame=requestAnimationFrame(animate);
  }
  function resume(){
    cancelAnimationFrame(frame);
    last=performance.now();
    if(active&&!paused&&!document.hidden) frame=requestAnimationFrame(animate);
  }
  function resize(){
    const size=Math.min(1260,Math.ceil(canvas.clientWidth*Math.min(2,devicePixelRatio)));
    renderer.setSize(size,size,false);
    if(context.isContextLost())return;
    paint();
    canvas.dataset.ready='true';
  }
  function move(e){
    if(e.pointerType!=='mouse')return;
    const box=canvas.getBoundingClientRect();
    dx=Math.max(-1,Math.min(1,2*(e.clientX-box.left)/box.width-1));
    dy=Math.max(-1,Math.min(1,1-2*(e.clientY-box.top)/box.height));
    target=Math.hypot(dx,dy)<.84?1:0;
  }
  function reset(){dx=dy=target=0;}
  function lost(){canvas.removeAttribute('data-ready');active=false;resume();}
  function restored(){resize();active=true;resume();}
  const observer=new IntersectionObserver(([entry])=>{active=entry.isIntersecting;resume();});
  observer.observe(canvas);
  const bounds=new ResizeObserver(resize);
  bounds.observe(canvas);
  hero.addEventListener('pointermove',move);
  hero.addEventListener('pointerleave',reset);
  canvas.addEventListener('webglcontextlost',lost);
  canvas.addEventListener('webglcontextrestored',restored);
  document.addEventListener('visibilitychange',resume);
  return {
    pause(value){paused=value;resume();},
    dispose(){
      cancelAnimationFrame(frame);
      bounds.disconnect();
      observer.disconnect();
      hero.removeEventListener('pointermove',move);
      hero.removeEventListener('pointerleave',reset);
      canvas.removeEventListener('webglcontextlost',lost);
      canvas.removeEventListener('webglcontextrestored',restored);
      document.removeEventListener('visibilitychange',resume);
      scene.traverse(obj=>{
        obj.geometry?.dispose();
        obj.material?.map?.dispose();
        obj.material?.dispose();
      });
      renderer.dispose();
    }
  };
}
