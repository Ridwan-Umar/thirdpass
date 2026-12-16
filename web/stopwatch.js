import {
  Group, Mesh, CylinderGeometry, TorusGeometry, MeshBasicMaterial, CanvasTexture,
  SRGBColorSpace, CircleGeometry, LatheGeometry, Vector2, BoxGeometry, ShaderMaterial
} from 'three';

// A small studio reflected in the case. The dark dividers separate the softboxes.
const steel = new ShaderMaterial({
  vertexShader:`
    varying vec3 normalV, point;
    void main(){
      normalV = normalMatrix * normal;
      point = (modelMatrix * vec4(position,1.)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
    }`,
  fragmentShader:`
    varying vec3 normalV, point;
    void main(){
      vec3 n = normalize(normalV);
      vec3 r = reflect(vec3(0.,0.,-1.),n);
      float h = r.y + .32*r.x;
      float v = .19 + .56*smoothstep(-.12,.3,h) + .62*exp(-pow(abs(h+.54)*4.,2.));
      v -= .54*smoothstep(.06,.4,r.x)*(1.-smoothstep(.05,.58,abs(h-.38)));
      v += .75*exp(-pow(abs(r.x+.6)*9.,2.)) + .65*exp(-pow(abs(h-.68)*14.,2.));
      v += .5*exp(-pow(abs(r.x-.72)*19.,2.)) + .16*max(0.,n.z);
      float grain=fract(sin(dot(floor(point.xy*500.),vec2(18.19,43.9)))*4632.);
      vec3 color=mix(vec3(.94,.95,1.),vec3(1.,.95,.88),smoothstep(.1,.45,-h))*v;
      color+=.045*grain + .26*pow(1.-abs(n.z),4.);
      gl_FragColor=vec4(color,1.);
    }`
});

function faceTexture(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d');
  c.translate(512,512);
  const paper=c.createRadialGradient(-120,-140,65,0,0,515);
  paper.addColorStop(0,'#fffefa');
  paper.addColorStop(.85,'#f3f0e9');
  paper.addColorStop(1,'#aca8a1');
  c.fillStyle=paper;
  c.fillRect(-512,-512,1024,1024);
  c.textAlign='center';
  c.textBaseline='middle';
  const ink='#15171a';
  function ticks(count,r,scale){
    for(let i=0;i<count;i++){
      c.save();
      c.rotate(i*2*Math.PI/count);
      c.fillStyle=ink;
      const thick=(i%25===0?9:i%5===0?5:2)*scale;
      c.fillRect(-thick/2,-r,thick,(i%25===0?47:i%5===0?36:18)*scale);
      c.restore();
    }
  }
  ticks(300,475,1);
  c.fillStyle=ink;
  c.font='600 68px Arial';
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    c.fillText(i?i*5:60,Math.sin(a)*374,-Math.cos(a)*374);
  }
  c.save();
  c.translate(0,-194);
  c.beginPath();c.arc(0,0,118,0,Math.PI*2);c.fillStyle='#e1dfd9';c.fill();
  ticks(100,110,.49);
  c.font='bold 30px Arial';c.fillStyle=ink;
  c.fillText('30',0,-61);c.fillText('10',55,32);c.fillText('20',-55,32);
  c.rotate(.86);c.fillRect(-4,-88,8,113);c.beginPath();c.arc(0,0,12,0,7);c.fill();
  c.restore();
  c.fillStyle=ink;c.font='bold 55px Arial';c.fillText('ThirdPass',0,155);
  c.font='25px monospace';c.fillText('1 / 5  S E C',0,209);
  const texture=new CanvasTexture(canvas);
  texture.colorSpace=SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

export function buildWatch(){
  const watch=new Group();
  const ink=new MeshBasicMaterial({color:0x191a1d});
  const enamel=new MeshBasicMaterial({color:0xff580e});
  function add(parent,geometry,material,x=0,y=0,z=0){
    const part=new Mesh(geometry,material);
    part.position.set(x,y,z);
    parent.add(part);
    return part;
  }
  // Profile in radius and depth, revolved around the face normal.
  const shell=new LatheGeometry([
    [0,-.23],[.97,-.23],[1.045,-.22],[1.087,-.19],[1.11,-.15],
    [1.119,-.1],[1.12,.075],[1.114,.1],[1.10,.107],[1.11,.115],
    [1.109,.147],[1.097,.175],[1.073,.201],[1.025,.22],[.993,.212],
    [.975,.196],[.963,.16],[.963,.105],[0,.105]
  ].map(p=>new Vector2(...p)),128);
  add(watch,shell,steel).rotation.x=Math.PI/2;
  function ring(r,t,z,m){
    return add(watch,new TorusGeometry(r,t,12,128),m,0,0,z);
  }
  ring(1.112,.007,.108,ink);
  ring(1.117,.006,-.09,ink);
  ring(.958,.013,.16,ink);
  ring(.975,.009,.19,enamel);
  add(watch,new CircleGeometry(.961,128),new MeshBasicMaterial({map:faceTexture()}),0,0,.15);
  const hand=new Group();
  watch.add(hand);
  add(hand,new BoxGeometry(.021,1.03,.01),enamel,0,.356,.177);
  add(hand,new BoxGeometry(.055,.19,.011),enamel,0,-.168,.177);
  add(watch,new CircleGeometry(.061,40),ink,0,0,.186);
  add(watch,new CircleGeometry(.035,40),enamel,0,0,.189);
  const glass=new ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 v; void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v; void main(){
      float a=dot(v,vec2(.46,.88));
      float shine=.18*smoothstep(.14,.5,a)+.17*exp(-pow(6.*abs(a-.57),2.));
      gl_FragColor=vec4(1.,1.,1.,shine+.09*pow(length(v),8.));
    }`
  });
  add(watch,new CircleGeometry(.953,96),glass,0,0,.202);
  for(const angle of [-.73,0,.73]){
    const group=new Group();
    watch.add(group);
    group.rotation.z=angle;
    const r=angle ? .122 : .158;
    const knob=(radius,h,y,mat=steel)=>add(group,new CylinderGeometry(radius,radius,h,48),mat,0,y,0);
    knob(.093,.16,1.155);
    knob(.103,.024,1.17,ink);
    knob(r,.125,1.27);
    knob(r+.004,.022,1.331);
    if(!angle){
      knob(.16,.026,1.208,enamel);
      for(let i=0;i<36;i++){
        const a=i*Math.PI/18;
        add(group,new CylinderGeometry(.01,.01,.092,6),steel,.158*Math.cos(a),1.27,.158*Math.sin(a));
      }
      add(group,new TorusGeometry(.278,.031,12,64),steel,0,1.39,-.065);
    }
  }
  return {watch,hand};
}
