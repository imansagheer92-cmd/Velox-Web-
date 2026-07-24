// ══════════════════════════════════════
// NAVIGATION & UI HELPERS
// ══════════════════════════════════════

export function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo(0, 0);

  // Clear notification badge when opening notifications
  if (id === 'notifications') {
    const badge = document.querySelector('.notif-badge');
    if (badge) badge.style.display = 'none';
  }

  // Reset forgot password screen to form view whenever navigated to
  if (id === 'forgotPass') {
    const form    = document.getElementById('forgotFormView');
    const success = document.getElementById('forgotSuccessView');
    if (form)    form.style.display    = 'block';
    if (success) success.style.display = 'none';
    const input = document.getElementById('forgotId');
    if (input) { input.value = ''; input.style.borderColor = ''; }
    const hint = document.getElementById('hintForgotId');
    if (hint) { hint.textContent = ''; hint.className = 'field-hint'; }
    const btn = document.getElementById('forgotSubmitBtn');
    if (btn) btn.disabled = false;
  }
}

export function switchTab(id, el) {
  showScreen(id);
  el.closest('nav').querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  el.classList.add('active');
}

export function openModal(id) {
  document.getElementById(id).classList.add('active');
}

export function closeModal(id) {
  document.getElementById(id).classList.remove('active');
}

export function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3000);
}

// Close modals on backdrop click
export function initModalBackdrops() {
  document.querySelectorAll('.modal-screen').forEach(modal => {
    modal.addEventListener('click', function(e) {
      if (e.target === this) this.classList.remove('active');
    });
  });
}

// Make these available globally so inline onclick="" handlers still work
window.showScreen  = showScreen;
window.switchTab   = switchTab;
window.openModal   = openModal;
window.closeModal  = closeModal;
window.showToast   = showToast;

// ── Dark mode ─────────────────────────────────────────
export function toggleDarkMode() {
  const isDark = document.body.classList.toggle('dark');
  localStorage.setItem('velox-theme', isDark ? 'dark' : 'light');
  _applyDarkModeUI(isDark);
}

function _applyDarkModeUI(isDark) {
  const icon   = document.getElementById('darkModeIcon');
  const label  = document.getElementById('darkModeLabel');
  const slider = document.getElementById('darkModeSlider');
  const knob   = document.getElementById('darkModeKnob');
  if (icon)   icon.textContent        = isDark ? '☀️' : '🌙';
  if (label)  label.textContent       = isDark ? 'Switch to light theme' : 'Switch to dark theme';
  if (slider) slider.style.background = isDark ? 'var(--accent)' : 'var(--border)';
  if (knob)   knob.style.transform    = isDark ? 'translateX(20px)' : 'none';
}

// Apply saved theme on load
(function () {
  if (localStorage.getItem('velox-theme') === 'dark') {
    document.body.classList.add('dark');
  }
})();

window.toggleDarkMode = toggleDarkMode;
