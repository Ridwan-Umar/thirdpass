import React from 'react';

const paths = {
  moon:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  menu:'M3 6h18M3 12h18M3 18h18', close:'M5 5l14 14M19 5 5 19', minus:'M5 12h14',
  expand:'M14 4h6v6M20 4l-8 8M10 20H4v-6M4 20l8-8',
  spark:'M10 3c1 7 2 8 8 9-6 1-7 2-8 9-1-7-2-8-8-9 6-1 7-2 8-9ZM19 2v6m-3-3h6',
  eye:'M2 12q10-16 20 0-10 16-20 0 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  copy:'M9 9h12v12H9z M15 5V3H3v12h2',
  events:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  play:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M10 8.5v7l5-3.5z',
  lab:'M9 3h6 M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3 M8 14h8',
  plus:'M5 12h14M12 5v14', arrow:'M4 12h16m-6-6 6 6-6 6', back:'M20 12H4m6-6-6 6 6 6',
  right:'M9 6l6 6-6 6', search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
  grid:'M3 4h18v16H3z M3 9h18M9 4v16m6-16v16', list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2z M7 3v4m10-4v4M3 10h18',
  users:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M2 21v-2q0-4 8-4t8 4v2 M17 5q5 3 0 6m2 5q3 1 3 4',
  person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2q0-5 8-5t8 5v2z',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
  check:'M5 12l4 4L19 6', swap:'M3 8h17l-4-4M21 16H4l4 4',
  reset:'M4 4v6h6 M4 10a8 8 0 1 1 1 7',
  link:'M10 13a5 5 0 0 1 0-7l2-2a5 5 0 0 1 7 7l-2 2M14 11a5 5 0 0 1 0 7l-2 2a5 5 0 0 1-7-7l2-2',
  shield:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8 12l3 3 5-6'
};

export function Icon({name,size=18}) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

export function Brand() {
  return <span className="brand"><svg width="33" height="34" viewBox="0 0 32 34" aria-hidden="true">
    {[15,8,1].map((y,i)=><path key={y} transform={'translate(0 '+y+')'} d="M2 8 15 1Q16 0 17 1L30 8Q32 9 30 10L17 17Q16 18 15 17L2 10Q0 9 2 8"
      fill={['#391ba8','#6743f1','#967aff'][i]} stroke="var(--surface)" strokeWidth="1.4"/>)}
  </svg>ThirdPass</span>;
}

export function dateLabel(date) {
  return new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
}
export const stateOf = v => v.completedAt ? 'Complete' : v.startedAt ? 'In progress' : v.delayedAt ? 'Delayed' : 'Scheduled';

export function Badge({children}) {
  return <span className="badge" data-state={children}>{children}</span>;
}

export function Progress({done,total}) {
  return <div className="track" aria-hidden="true"><i style={{width:(total ? 100*done/total : 0)+'%'}}/></div>;
}

export function ThemeSwitch() {
  const [dark,setDark] = React.useState(document.documentElement.dataset.theme==='dark');
  function toggle() {
    const theme=dark?'light':'dark';
    document.documentElement.dataset.theme=theme;
    try { localStorage.setItem('thirdpass-theme',theme); } catch {}
    setDark(!dark);
  }
  const label=dark?'Switch to light mode':'Switch to dark mode';
  return <button className="theme-button" title={label} aria-label={label} onClick={toggle}>
    <Icon name={dark?'sun':'moon'} size={19}/>
  </button>;
}

export function Loading({children}) {
  return <div className="loading" role="status"><i aria-hidden="true"/>{children}</div>;
}
