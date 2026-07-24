// ══════════════════════════════════════
// BOOTSTRAP — load templates then init
// ══════════════════════════════════════

async function loadTemplate(url, rootId) {
  const res  = await fetch(url);
  const html = await res.text();
  document.getElementById(rootId).innerHTML = html;
}

await loadTemplate('./pages/screens.html', 'screens-root');
await loadTemplate('./pages/modals.html',  'modals-root');

// Apply stored theme to body after templates are injected
if (localStorage.getItem('velox_admin_theme') === 'dark') {
  document.body.classList.add('dark');
  const icon  = document.getElementById('themeIcon');
  const label = document.getElementById('themeLabel');
  if (icon)  icon.textContent  = '☀️';
  if (label) label.textContent = 'Light Mode';
}

await import('./app.js');
