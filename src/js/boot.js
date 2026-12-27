// Runs before first paint so the page never flashes the wrong theme. Kept as a file because the CSP blocks inline scripts.
(() => {
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch { /* storage blocked */ }
  if (saved === 'dark' || (!saved && matchMedia('(prefers-color-scheme: dark)').matches)) root.dataset.theme = 'dark';
  root.classList.add('js');
})();
