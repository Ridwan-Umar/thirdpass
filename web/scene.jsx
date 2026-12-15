import React, { useEffect, useRef } from 'react';
import './scene.css';

// The two visits shown together at 14:20 in the sample event.
const passes = [
  ['Orbit', 'Team Orbit', 'Table 01'],
  ['Prism', 'Team Prism', 'Table 05'],
  ['Noor', 'Noor', 'Judge · 14:20'],
  ['Dev', 'Dev', 'Judge · 14:20']
];

function Portrait({name}) {
  if(name==='Orbit') return <svg viewBox="0 0 52 52">
    <defs><linearGradient id="orbit" x2=".6" y2="1"><stop stopColor="#fff"/><stop offset=".42" stopColor="#cc9fff"/><stop offset="1" stopColor="#713aff"/></linearGradient></defs>
    <circle cx="26" cy="26" r="14" fill="url(#orbit)"/>
    <path d="M12 25C-10 47 45 26 44 15Q43 12 34 14" fill="none" stroke="white" strokeWidth="2.2"/>
    <circle cx="13" cy="11" r="1.6" fill="white"/>
  </svg>;
  if(name==='Prism') return <svg viewBox="0 0 52 52">
    <path fill="#dae5ff" d="M25 7 6 39l13-5Z"/><path fill="#8198ff" d="m25 7 13 32H6l13-5Z"/>
    <path fill="#acf6ff" d="m25 7 21 32h-8Z"/><path fill="#505aff" d="M19 34h17L25 7Z"/>
  </svg>;
  const dev=name==='Dev';
  return <svg viewBox="0 0 52 52">
    <circle cx="26" cy="26" r="26" fill={dev?'#a1c7ff':'#95efe1'}/>
    <path fill="#211838" d={dev?'M14 22Q7 8 21 8Q26 3 32 7Q46 5 38 24Z':'M9 43Q14 39 12 25Q10 6 26 6Q41 7 40 24Q39 37 44 43Z'}/>
    <path fill={dev?'#283c82':'#247b80'} d="M5 53Q7 37 26 37T47 53Z"/>
    <path fill="#c47958" d="M21 29h10v10q-5 7-10 0Z"/>
    <path fill="#ffbb8c" d={dev?'M15 20Q23 20 31 13L37 20V26Q34 36 26 36T15 26Z':'M15 21Q23 19 26 11Q28 17 37 21V26Q34 36 26 36T15 26Z'}/>
    <path d="M21 23v1m10-1v1m-8 6q3 2 6 0" stroke="#351e36" strokeWidth="1.7" strokeLinecap="round" fill="none"/>
    {dev && <path fill="#3b2638" d="M15 24q11 18 22 0-2 13-11 13T15 24"/>}
  </svg>;
}

function Connections() {
  const paths = ['M225 86 C382 76 349 164 535 169','M305 247 C435 252 393 185 535 185'];
  return <svg className="wires" viewBox="0 0 1200 390" fill="none">
    <defs>
      <filter id="bloom" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="5"/></filter>
      <radialGradient id="star"><stop stopColor="#fff"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></radialGradient>
    </defs>
    {[false,true].map(right=><g key={String(right)} transform={right?'translate(1200 0) scale(-1 1)':undefined}
      color={right?'#42f7ec':'#b17bff'}>
      {paths.map((d,i)=><g key={i} stroke="currentColor">
        <path d={d} strokeWidth="9" opacity=".55" filter="url(#bloom)"/>
        <path d={d} strokeWidth="2" opacity=".9"/>
        <path d={d} className="signal" pathLength="100" stroke="white" strokeLinecap="round" strokeWidth="3"/>
        <path d={d} transform={'translate(0 '+(i?-12:12)+')'} strokeDasharray="3 6" opacity=".45"/>
        <g transform={i?'translate(406 217)':'translate(368 121)'} stroke="none">
          <circle r="14" fill="url(#star)"/><circle r="3.5" fill="white"/>
        </g>
      </g>)}
      <path d="M0 198h243q25 0 52 13l195 90h110M0 216h221l198 97h181M0 235h193l165 85" stroke="currentColor" opacity=".21"/>
    </g>)}
  </svg>;
}

const dust = Array.from({length:108},(_,i)=>({
  left:((i*731)%997)/10+'%',top:((i*i*127+73)%991)/10+'%',
  opacity:(i%8+1)/12, animationDelay:-i*.41+'s'
}));

export function Scene() {
  const scene=useRef(null);
  useEffect(()=>{
    const node=scene.current;
    const parent=node.closest('.hero');
    function shift(e) {
      if(e.pointerType!=='mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const rect=parent.getBoundingClientRect();
      node.style.setProperty('--dx',((e.clientX-rect.left)/rect.width-.5)*18+'px');
      node.style.setProperty('--dy',((e.clientY-rect.top)/rect.height-.5)*14+'px');
    }
    function reset(){node.style.removeProperty('--dx');node.style.removeProperty('--dy');}
    parent.addEventListener('pointermove',shift);
    parent.addEventListener('pointerleave',reset);
    const observer=new IntersectionObserver(([entry])=>node.classList.toggle('paused',!entry.isIntersecting));
    observer.observe(node);
    return ()=>{observer.disconnect();parent.removeEventListener('pointermove',shift);parent.removeEventListener('pointerleave',reset);};
  },[]);
  return <div className="scene" ref={scene} aria-hidden="true">
    <div className="aurora"/>
    <div className="dust">{dust.map((style,i)=><i key={i} style={style}/>)}</div>
    <div className="ground"/>
    <div className="nodes">
      <Connections/>
      <div className="core"><img width="400" height="360" src="/stack.svg" fetchPriority="high" alt=""/></div>
      {passes.map(([name,title,caption])=><div className={'pass '+name} key={name}>
        <div><span><Portrait name={name}/></span><div><b>{title}</b><small>{caption}</small></div></div>
      </div>)}
    </div>
  </div>;
}
