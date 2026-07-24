// ══════════════════════════════════════
// INSURANCE — list, filter, detail, status update
// ══════════════════════════════════════

import { state }                          from './state.js';
import { showToast, openModal }           from './navigation.js';
import { writeAuditLog }                  from './audit.js';
import {
  collectionGroup, getDocs, doc, updateDoc
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

const PAGE_SIZE = 20;

export async function loadInsurance() {
  const tbody = document.getElementById('insTableBody');
  tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Loading…</td></tr>';
  try {
    const snap = await getDocs(collectionGroup(window.db, 'insurance'));
    state.insurance = [];
    snap.forEach(d => state.insurance.push({ _path: d.ref.path, _uid: d.ref.parent.parent.id, ...d.data() }));
    state.filteredIns = null;
    state.insPage = 1;
    renderInsPage(1);
  } catch (err) {
    showToast('Failed to load insurance: ' + err.code, 'error');
  }
}

export function filterInsuranceByStatus(status) {
  state.filteredIns = status ? state.insurance.filter(i => i.status === status) : null;
  state.insPage = 1;
  renderInsPage(1);
}

export function insChangePage(dir) {
  const dataset = state.filteredIns ?? state.insurance;
  const pages   = Math.ceil(dataset.length / PAGE_SIZE);
  state.insPage = Math.max(1, Math.min(pages, state.insPage + dir));
  renderInsPage(state.insPage);
}

function renderInsPage(page) {
  const dataset = state.filteredIns ?? state.insurance;
  const start   = (page - 1) * PAGE_SIZE;
  const rows    = dataset.slice(start, start + PAGE_SIZE);
  const tbody   = document.getElementById('insTableBody');

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No insurance records found.</td></tr>';
    updatePagination('ins', 0, 0, 0);
    return;
  }

  tbody.innerHTML = rows.map(i => {
    const user  = state.users.find(u => u.uid === i._uid);
    const uName = user ? ((user.firstName || '') + ' ' + (user.lastName || '')).trim() : i._uid?.slice(0, 8) + '…';
    const due   = i.nextDue ? new Date(i.nextDue).toLocaleDateString('en-PK') : '—';
    const badge = i.status === 'active' ? 'badge-success' : i.status === 'expired' ? 'badge-warning' : 'badge-danger';
    return `<tr onclick="openInsuranceDetail('${i._path}')">
      <td style="font-size:.78rem;">${i.ref || '—'}</td>
      <td>${uName}</td>
      <td>${i.name || i.plan || '—'}</td>
      <td>PKR ${(i.premium || 0).toLocaleString()}/mo</td>
      <td><span class="badge ${badge}">${i.status || '—'}</span></td>
      <td>${due}</td>
    </tr>`;
  }).join('');

  updatePagination('ins', page, Math.ceil(dataset.length / PAGE_SIZE), dataset.length);
}

export function openInsuranceDetail(path) {
  state.activeInsPath = path;
  const i    = state.insurance.find(x => x._path === path);
  if (!i) return;
  const user = state.users.find(u => u.uid === i._uid);
  const uName = user ? ((user.firstName || '') + ' ' + (user.lastName || '')).trim() : i._uid;

  document.getElementById('insDetailContent').innerHTML = `
    <div class="detail-row"><span class="detail-label">Reference</span><span class="detail-value">${i.ref || '—'}</span></div>
    <div class="detail-row"><span class="detail-label">User</span><span class="detail-value">${uName}</span></div>
    <div class="detail-row"><span class="detail-label">Plan</span><span class="detail-value">${i.name || i.plan || '—'}</span></div>
    <div class="detail-row"><span class="detail-label">Premium</span><span class="detail-value">PKR ${(i.premium || 0).toLocaleString()}/mo</span></div>
    <div class="detail-row"><span class="detail-label">Status</span><span class="detail-value">${i.status || '—'}</span></div>
    <div class="detail-row"><span class="detail-label">Next Due</span><span class="detail-value">${i.nextDue ? new Date(i.nextDue).toLocaleString('en-PK') : '—'}</span></div>`;

  const sel = document.getElementById('insStatusSelect');
  if (sel) sel.value = i.status || 'active';

  openModal('insDetailOverlay');
}

export async function updateCurrentInsuranceStatus() {
  const path      = state.activeInsPath;
  const i         = state.insurance.find(x => x._path === path);
  const newStatus = document.getElementById('insStatusSelect').value;
  if (!i || i.status === newStatus) return;

  const btn = document.getElementById('updateInsStatusBtn');
  btn.disabled = true;
  try {
    await updateDoc(doc(window.db, path), { status: newStatus });
    await writeAuditLog({
      action:           'insurance_status_updated',
      targetCollection: 'insurance',
      targetDocId:      path,
      before:           { status: i.status },
      after:            { status: newStatus }
    });
    i.status = newStatus;
    showToast('✅ Insurance status updated to ' + newStatus, 'success');
    openInsuranceDetail(path);
  } catch (err) {
    showToast('Failed to update: ' + err.code, 'error');
  } finally {
    btn.disabled = false;
  }
}

function updatePagination(prefix, page, pages, total) {
  const info = document.getElementById(prefix + 'PaginationInfo');
  const prev = document.getElementById(prefix + 'PrevBtn');
  const next = document.getElementById(prefix + 'NextBtn');
  if (info) info.textContent = total ? `Page ${page} of ${pages} (${total} records)` : 'No records';
  if (prev) prev.disabled = page <= 1;
  if (next) next.disabled = page >= pages;
}

window.loadInsurance                = loadInsurance;
window.filterInsuranceByStatus      = filterInsuranceByStatus;
window.insChangePage                = insChangePage;
window.openInsuranceDetail          = openInsuranceDetail;
window.updateCurrentInsuranceStatus = updateCurrentInsuranceStatus;
