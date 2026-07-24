import { loadTemplates } from './templates.js';

async function boot() {
  await loadTemplates();

  // Import modules only after templates are present in the DOM.
  await import('./state.js');
  await import('./navigation.js');
  await import('./validators.js');
  await import('./dashboard.js');
  await import('./auth.js');
  await import('./transactions.js');
  await import('./services.js');
  await import('./profile.js');
  await import('./chat.js');
  await import('./stripe.js');
  await import('./app.js');
}

boot().catch((err) => {
  console.error(err);
  // Hide loader so the error is visible
  const loader = document.getElementById('auth-loader');
  if (loader) loader.style.display = 'none';
  const root = document.getElementById('screens-root') || document.body;
  root.insertAdjacentHTML(
    'afterbegin',
    `<div style="padding:16px;font-family:system-ui;color:#b00020;background:#fff3f3;border:1px solid #ffd0d0;border-radius:12px;margin:16px;">
      <strong>App failed to start.</strong>
      <div style="margin-top:6px;font-size:12px;opacity:.9">${String(err?.message || err)}</div>
    </div>`
  );
});

