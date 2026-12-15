// The HTML starts dark. Restore an explicit light preference before first paint.
try {
  if (localStorage.getItem('thirdpass-theme') === 'light') {
    document.documentElement.dataset.theme = 'light';
  }
} catch { /* Keep the default when storage is blocked. */ }
