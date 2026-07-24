export async function loadTemplates() {
  const screensRoot = document.getElementById('screens-root');
  const modalsRoot = document.getElementById('modals-root');
  if (!screensRoot || !modalsRoot) {
    throw new Error('Template roots not found in index.html');
  }

  const [screensHtml, modalsHtml] = await Promise.all([
    fetch('pages/screens.html').then(r => {
      if (!r.ok) throw new Error('Failed to load pages/screens.html');
      return r.text();
    }),
    fetch('pages/modals.html').then(r => {
      if (!r.ok) throw new Error('Failed to load pages/modals.html');
      return r.text();
    })
  ]);

  screensRoot.innerHTML = screensHtml;
  modalsRoot.innerHTML = modalsHtml;
}

