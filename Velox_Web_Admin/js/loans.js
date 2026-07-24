// ══════════════════════════════════════
// LOANS — list, filter, detail, status update
// ══════════════════════════════════════

import { state }                          from './state.js';
import { showToast, openModal }           from './navigation.js';
import { writeAuditLog }                  from './audit.js';
import {
  collectionGroup, getDocs, doc, updateDoc
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

const PAGE_SIZE = 20;

export async function loadLoans() {
  const tbody = document.getElementById('loansTableBody');
  tbody.innerHTML = '<tr><td colspan="8" class="empty-state">Loading…</td></tr>';
  try {
    const snap = await getDocs(collectionGroup(window.db, 'loans'));
    state.loans = [];
    snap.forEach(d => state.loans.push({ _path: d.ref.path, _uid: d.ref.parent.parent.id, ...d.data() }));
    state.filteredLoans = null;
    state.loansPage = 1;
    renderLoansPage(1);
  } catch (err) {
    showToast('Failed to load loans: ' + err.code, 'error');
  }
}

export function filterLoansByStatus(status) {
  state.filteredLoans = status ? state.loans.filter(l => l.status === status) : null;
  state.loansPage = 1;
  renderLoansPage(1);
}

export function loansChangePage(dir) {
  const dataset = state.filteredLoans ?? state.loans;
  const pages   = Math.ceil(dataset.length / PAGE_SIZE);
  state.loansPage = Math.max(1, Math.min(pages, state.loansPage + dir));
  renderLoansPage(state.loansPage);
}

function renderLoansPage(page) {
  const dataset = state.filteredLoans ?? state.loans;
  const start   = (page - 1) * PAGE_SIZE;
  const rows    = dataset.slice(start, start + PAGE_SIZE);
  const tbody   = document.getElementById('loansTableBody');

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty-state">No loans found.</td></tr>';
    updatePagination('loans', 0, 0, 0);
    return;
  }

  tbody.innerHTML = rows.map(l => {
    const user  = state.users.find(u => u.uid === l._uid);
    const uName = user ? ((user.firstName || '') + ' ' + (user.lastName || '')).trim() : l._uid?.slice(0, 8) + '…';
    const date  = l.disbursedAt ? new Date(l.disbursedAt).toLocaleDateString('en-PK') : '—';
    const badge = l.status === 'active' ? 'badge-success' : l.status === 'defaulted' ? 'badge-danger' : 'badge-muted';
    return `<tr onclick="openLoanDetail('${l._path}')">
      <td style="font-size:.78rem;">${l.ref || '—'}</td>
      <td>${uName}</td>
      <td>PKR ${(l.amount || 0).toLocaleString()}</td>
      <td>${l.tenure || '—'} mo</td>
      <td>PKR ${(l.emi || 0).toLocaleString()}</td>
      <td>PKR ${(l.totalPayable || 0).toLocaleString()}</td>
      <td><span class="badge ${badge}">${l.status || '—'}</span></td>
      <td>${date}</td>
    </tr>`;
  }).join('');

  updatePagination('loans', page, Math.ceil(dataset.length / PAGE_SIZE), dataset.length);
}

export function openLoanDetail(path) {
  state.activeLoanPath = path;
  const l    = state.loans.find(x => x._path === path);
  if (!l) return;
  const user = state.users.find(u => u.uid === l._uid);
  const uName = user ? ((user.firstName || '') + ' ' + (user.lastName || '')).trim() : l._uid;

  document.getElementById('loanDetailContent').innerHTML = `
    <div class="detail-row"><span class="detail-label">Reference</span><span class="detail-value">${l.ref || '—'}</span></div>
    <div class="detail-row"><span class="detail-label">User</span><span class="detail-value">${uName}</span></div>
    <div class="detail-row"><span class="detail-label">Amount</span><span class="detail-value">PKR ${(l.amount || 0).toLocaleString()}</span></div>
    <div class="detail-row"><span class="detail-label">Tenure</span><span class="detail-value">${l.tenure || '—'} months</span></div>
    <div class="detail-row"><span class="detail-label">Monthly EMI</span><span class="detail-value">PKR ${(l.emi || 0).toLocaleString()}</span></div>
    <div class="detail-row"><span class="detail-label">Total Payable</span><span class="detail-value">PKR ${(l.totalPayable || 0).toLocaleString()}</span></div>
    <div class="detail-row"><span class="detail-label">Purpose</span><span class="detail-value">${l.purpose || '—'}</span></div>
    <div class="detail-row"><span class="detail-label">Status</span><span class="detail-value">${l.status || '—'}</span></div>
    <div class="detail-row"><span class="detail-label">Disbursed</span><span class="detail-value">${l.disbursedAt ? new Date(l.disbursedAt).toLocaleString('en-PK') : '—'}</span></div>`;

  const sel = document.getElementById('loanStatusSelect');
  if (sel) sel.value = l.status || 'active';

  openModal('loanDetailOverlay');
}

export async function updateCurrentLoanStatus() {
  const path      = state.activeLoanPath;
  const l         = state.loans.find(x => x._path === path);
  const newStatus = document.getElementById('loanStatusSelect').value;
  if (!l || l.status === newStatus) return;

  const btn = document.getElementById('updateLoanStatusBtn');
  btn.disabled = true;
  try {
    await updateDoc(doc(window.db, path), { status: newStatus });
    await writeAuditLog({
      action:           'loan_status_updated',
      targetCollection: 'loans',
      targetDocId:      path,
      before:           { status: l.status },
      after:            { status: newStatus }
    });
    l.status = newStatus;
    showToast('✅ Loan status updated to ' + newStatus, 'success');
    openLoanDetail(path);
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

window.loadLoans               = loadLoans;
window.filterLoansByStatus     = filterLoansByStatus;
window.loansChangePage         = loansChangePage;
window.openLoanDetail          = openLoanDetail;
window.updateCurrentLoanStatus = updateCurrentLoanStatus;
