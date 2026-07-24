// ══════════════════════════════════════
// AUDIT LOG — view, filter (read-only)
// ══════════════════════════════════════

import { state }      from './state.js';
import { showToast }  from './navigation.js';
import {
  collection, getDocs, orderBy, query
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

const PAGE_SIZE = 25;

export async function loadAuditLog() {
  const tbody = document.getElementById('auditTableBody');
  tbody.innerHTML = '<tr><td colspan="5" class="empty-state">Loading…</td></tr>';
  try {
    const q    = query(collection(window.db, 'admin_audit_logs'), orderBy('timestamp', 'desc'));
    const snap = await getDocs(q);
    state.auditLogs = [];
    snap.forEach(d => state.auditLogs.push({ _id: d.id, ...d.data() }));
    state.filteredAudit = null;
    state.auditPage = 1;
    renderAuditPage(1);
  } catch (err) {
    showToast('Failed to load audit log: ' + err.code, 'error');
  }
}

export function applyAuditFilters() {
  const adminUid = document.getElementById('auditAdminFilter').value.trim();
  const from     = document.getElementById('auditDateFrom').value;
  const to       = document.getElementById('auditDateTo').value;

  state.filteredAudit = state.auditLogs.filter(entry => {
    if (adminUid && !(entry.adminUid || '').includes(adminUid)) return false;
    if (from && entry.timestamp < from) return false;
    if (to   && entry.timestamp > to + 'T23:59:59') return false;
    return true;
  });
  state.auditPage = 1;
  renderAuditPage(1);
}

export function auditChangePage(dir) {
  const dataset = state.filteredAudit ?? state.auditLogs;
  const pages   = Math.ceil(dataset.length / PAGE_SIZE);
  state.auditPage = Math.max(1, Math.min(pages, state.auditPage + dir));
  renderAuditPage(state.auditPage);
}

function renderAuditPage(page) {
  const dataset = state.filteredAudit ?? state.auditLogs;
  const start   = (page - 1) * PAGE_SIZE;
  const rows    = dataset.slice(start, start + PAGE_SIZE);
  const tbody   = document.getElementById('auditTableBody');

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-state">No audit log entries found.</td></tr>';
    updatePagination('audit', 0, 0, 0);
    return;
  }

  tbody.innerHTML = rows.map(entry => {
    const ts = entry.timestamp ? new Date(entry.timestamp).toLocaleString('en-PK', { dateStyle: 'short', timeStyle: 'short' }) : '—';
    const uid = (entry.adminUid || '—').slice(0, 12) + '…';
    return `<tr>
      <td style="font-size:.78rem;white-space:nowrap;">${ts}</td>
      <td style="font-size:.75rem;font-family:monospace;">${uid}</td>
      <td><span class="badge badge-accent">${entry.action || '—'}</span></td>
      <td style="font-size:.78rem;">${entry.targetCollection || '—'}</td>
      <td style="font-size:.75rem;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${entry.targetDocId || '—'}</td>
    </tr>`;
  }).join('');

  updatePagination('audit', page, Math.ceil(dataset.length / PAGE_SIZE), dataset.length);
}

function updatePagination(prefix, page, pages, total) {
  const info = document.getElementById(prefix + 'PaginationInfo');
  const prev = document.getElementById(prefix + 'PrevBtn');
  const next = document.getElementById(prefix + 'NextBtn');
  if (info) info.textContent = total ? `Page ${page} of ${pages} (${total} entries)` : 'No entries';
  if (prev) prev.disabled = page <= 1;
  if (next) next.disabled = page >= pages;
}

window.loadAuditLog       = loadAuditLog;
window.applyAuditFilters  = applyAuditFilters;
window.auditChangePage    = auditChangePage;
