import React, {useEffect,useRef,useState} from 'react';
import './scene.css';

export function Scene(){
  const ref=useRef(null);
  const control=useRef(null);
  const [ready,setReady]=useState(false);
  const [paused,setPaused]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    function change(){setPaused(motion.matches);}
    motion.addEventListener('change',change);
    return ()=>motion.removeEventListener('change',change);
  },[]);
  useEffect(()=>{
    let disposed=false;
    const url='/assets/kinetic.js';
    import(url).then(({mount})=>{
      if(disposed)return;
      control.current=mount(ref.current);
      setReady(Boolean(control.current));
    }).catch(()=>setReady(false));
    return ()=>{disposed=true;control.current?.dispose();};
  },[]);
  useEffect(()=>{control.current?.pause(paused);},[paused,ready]);
  return <>
    <div className="scene" aria-hidden="true">
      <img src="/stopwatch.webp" fetchPriority="high" width="1100" height="1100" alt=""/>
      <canvas ref={ref}/>
    </div>
    {ready && <div className="motion" role="group" aria-label="Motion"><span>Motion</span>
      <button aria-label="Turn motion on" aria-pressed={!paused} onClick={()=>setPaused(false)}>On</button>
      <button aria-label="Turn motion off" aria-pressed={paused} onClick={()=>setPaused(true)}>Off</button>
    </div>}
  </>;
}
