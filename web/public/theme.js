// Apply the saved preference before painting the first screen, including the PWA.
try {
  if (localStorage.getItem('thirdpass-theme') === 'dark') {
    document.documentElement.dataset.theme = 'dark';
  }
} catch { /* Storage may be disabled. */ }
