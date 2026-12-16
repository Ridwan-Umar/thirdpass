import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { DemoSection } from './scenarios.jsx';
import { Brand, Icon, ThemeSwitch } from './ui.jsx';
import './style.css';
import './workspace.css';

function Showcase() {
  const [hash,setHash] = useState(location.hash);
  useEffect(()=>{
    function change() { setHash(location.hash); window.scrollTo(0,0); }
    window.addEventListener('hashchange',change);
    return ()=>window.removeEventListener('hashchange',change);
  },[]);
  return <>
    <header><div className="bar showcase">
      <a href="#demo"><Brand/></a>
      <span>Hackathon judging</span>
      <strong><Icon name="play" size={17}/>Interactive demo</strong><ThemeSwitch/>
    </div></header>
    <DemoSection finalRound={hash==='#demo/final-round'} custom={hash==='#demo/custom'} example={SAMPLE_EXPO}/>
    <footer>This example resets when you reload the page.</footer>
  </>;
}

createRoot(document.getElementById('root')).render(<Showcase/>);
