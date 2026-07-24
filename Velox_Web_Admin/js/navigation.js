// ══════════════════════════════════════
// NAVIGATION — sections, toast, theme, RBAC
// ══════════════════════════════════════

export function showSection(id) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(id);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-link').forEach(l => {
    l.classList.toggle('active', l.dataset.section === id);
  });

  // Lazy-load section data when navigating
  const loaders = {
    users:        () => window.loadUsers?.(),
    transactions: () => window.loadTransactions?.(),
    loans:        () => window.loadLoans?.(),
    insurance:    () => window.loadInsurance?.(),
    savings:      () => window.loadSavings?.(),
    auditlog:     () => window.loadAuditLog?.(),
    dashboard:    () => window.loadDashboard?.(),
  };
  loaders[id]?.();
}

let toastTimer;
export function showToast(msg, type = 'info') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.className = 'show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.className = ''; }, 3000);
}

export function toggleDarkMode() {
  const isDark = document.documentElement.classList.toggle('dark');
  document.body.classList.toggle('dark', isDark);
  localStorage.setItem('velox_admin_theme', isDark ? 'dark' : 'light');
  const icon  = document.getElementById('themeIcon');
  const label = document.getElementById('themeLabel');
  if (icon)  icon.textContent  = isDark ? '☀️' : '🌙';
  if (label) label.textContent = isDark ? 'Light Mode' : 'Dark Mode';
}

export function applyRoleToUI(role) {
  if (role === 'read-only') {
    document.body.classList.add('read-only');
  } else {
    document.body.classList.remove('read-only');
  }
  const badge = document.getElementById('sidebarRoleBadge');
  if (badge) {
    badge.textContent = role === 'super-admin' ? 'Super Admin' : 'Staff – Read Only';
    badge.className   = 'sidebar-role-badge ' + (role === 'super-admin' ? 'super-admin' : 'read-only');
  }
}

export function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}

export function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

export function showConfirm(title, msg, onConfirm) {
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMsg').textContent   = msg;
  const btn = document.getElementById('confirmOkBtn');
  btn.onclick = () => { closeConfirm(); onConfirm(); };
  document.getElementById('confirmOverlay').classList.add('open');
}

export function closeConfirm() {
  document.getElementById('confirmOverlay').classList.remove('open');
}

// Expose globally for inline HTML handlers
window.showSection   = showSection;
window.showToast     = showToast;
window.toggleDarkMode = toggleDarkMode;
window.openModal     = openModal;
window.closeModal    = closeModal;
window.showConfirm   = showConfirm;
window.closeConfirm  = closeConfirm;
