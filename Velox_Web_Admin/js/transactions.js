// ══════════════════════════════════════
// TRANSACTIONS — cross-user table, filters, flag
// ══════════════════════════════════════

import { state }                          from './state.js';
import { showToast, openModal, closeModal } from './navigation.js';
import { writeAuditLog }                  from './audit.js';
import {
  collectionGroup, getDocs, orderBy, query, doc, updateDoc
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

const PAGE_SIZE = 25;

export async function loadTransactions() {
  const tbody = document.getElementById('txnTableBody');
  if (!tbody) { console.error('txnTableBody not found'); return; }
  tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Loading…</td></tr>';
  try {
    const q    = query(collectionGroup(window.db, 'transactions'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    console.log('Transactions fetched:', snap.size);
    state.transactions = [];
    snap.forEach(d => state.transactions.push({ _path: d.ref.path, _uid: d.ref.parent.parent.id, ...d.data() }));
    state.filteredTransactions = null;
    state.txnPage = 1;
    renderTxnPage(1);
  } catch (err) {
    console.error('loadTransactions error:', err);
    showToast('Failed to load transactions: ' + err.code, 'error');
  }
}

export function applyTxnFilters() {
  const type  = document.getElementById('txnTypeFilter').value;
  const from  = document.getElementById('txnDateFrom').value;
  const to    = document.getElementById('txnDateTo').value;
  const ref   = document.getElementById('txnRefSearch').value.trim();

  state.filteredTransactions = state.transactions.filter(tx => {
    if (type && tx.type !== type) return false;
    if (from && tx.createdAt < from) return false;
    if (to   && tx.createdAt > to + 'T23:59:59') return false;
    if (ref  && !(tx.ref || '').toLowerCase().includes(ref.toLowerCase())) return false;
    return true;
  });
  state.txnPage = 1;
  renderTxnPage(1);
}

export function searchByRef(ref) {
  applyTxnFilters();
}

export function txnChangePage(dir) {
  const dataset = state.filteredTransactions ?? state.transactions;
  const pages   = Math.ceil(dataset.length / PAGE_SIZE);
  state.txnPage = Math.max(1, Math.min(pages, state.txnPage + dir));
  renderTxnPage(state.txnPage);
}

function renderTxnPage(page) {
  const dataset = state.filteredTransactions ?? state.transactions;
  const start   = (page - 1) * PAGE_SIZE;
  const rows    = dataset.slice(start, start + PAGE_SIZE);
  const tbody   = document.getElementById('txnTableBody');

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No transactions found.</td></tr>';
    updatePagination('txn', 0, 0, 0);
    return;
  }

  // We need user names — look up from state.users
  tbody.innerHTML = rows.map(tx => {
    const user  = state.users.find(u => u.uid === tx._uid);
    const uName = user ? ((user.firstName || '') + ' ' + (user.lastName || '')).trim() : tx._uid?.slice(0, 8) + '…';
    const date  = tx.createdAt ? new Date(tx.createdAt).toLocaleDateString('en-PK') : '—';
    const cls   = tx.isCredit ? 'amount-credit' : 'amount-debit';
    const sign  = tx.isCredit ? '+' : '-';
    const flag  = tx.flagged ? '🚩' : '';
    return `<tr onclick="openTxnDetail('${tx._path}')">
      <td style="font-size:.78rem;">${tx.ref || '—'}</td>
      <td>${uName}</td>
      <td><span class="badge badge-accent">${tx.type || '—'}</span></td>
      <td>${tx.label || '—'}</td>
      <td class="${cls}">${sign} PKR ${(tx.amount || 0).toLocaleString()}</td>
      <td>${date}</td>
      <td>${flag}</td>
    </tr>`;
  }).join('');

  updatePagination('txn', page, Math.ceil(dataset.length / PAGE_SIZE), dataset.length);
}

export function openTxnDetail(path) {
  state.activeTxnPath = path;
  const tx   = state.transactions.find(t => t._path === path);
  if (!tx) return;
  const user = state.users.find(u => u.uid === tx._uid);
  const uName = user ? ((user.firstName || '') + ' ' + (user.lastName || '')).trim() : tx._uid;
  const date  = tx.createdAt ? new Date(tx.createdAt).toLocaleString('en-PK') : '—';

  document.getElementById('txnDetailContent').innerHTML = `
    <div class="detail-row"><span class="detail-label">Reference</span><span class="detail-value">${tx.ref || '—'}</span></div>
    <div class="detail-row"><span class="detail-label">User</span><span class="detail-value">${uName}</span></div>
    <div class="detail-row"><span class="detail-label">Type</span><span class="detail-value"><span class="badge badge-accent">${tx.type}</span></span></div>
    <div class="detail-row"><span class="detail-label">Label</span><span class="detail-value">${tx.label || '—'}</span></div>
    <div class="detail-row"><span class="detail-label">Amount</span><span class="detail-value ${tx.isCredit ? 'text-success' : 'text-danger'}">${tx.isCredit ? '+' : '-'} PKR ${(tx.amount || 0).toLocaleString()}</span></div>
    <div class="detail-row"><span class="detail-label">Credit?</span><span class="detail-value">${tx.isCredit ? 'Yes' : 'No'}</span></div>
    <div class="detail-row"><span class="detail-label">Date</span><span class="detail-value">${date}</span></div>
    <div class="detail-row"><span class="detail-label">Flagged</span><span class="detail-value">${tx.flagged ? '🚩 Yes' : 'No'}</span></div>
    <div class="detail-row"><span class="detail-label">Details</span><span class="detail-value" style="font-size:.75rem;">${JSON.stringify(tx.details || {})}</span></div>`;

  const flagBtn = document.getElementById('flagTxnBtn');
  if (flagBtn) flagBtn.disabled = !!tx.flagged;

  openModal('txnDetailOverlay');
}

export async function flagCurrentTransaction() {
  const path = state.activeTxnPath;
  const tx   = state.transactions.find(t => t._path === path);
  if (!tx || tx.flagged) return;

  const btn = document.getElementById('flagTxnBtn');
  btn.disabled = true;
  try {
    const ref = doc(window.db, path);
    await updateDoc(ref, { flagged: true });
    await writeAuditLog({
      action:           'transaction_flagged',
      targetCollection: 'transactions',
      targetDocId:      path,
      before:           { flagged: false },
      after:            { flagged: true }
    });
    tx.flagged = true;
    showToast('🚩 Transaction flagged for review', 'success');
    openTxnDetail(path);
  } catch (err) {
    showToast('Failed to flag: ' + err.code, 'error');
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

window.loadTransactions       = loadTransactions;
window.applyTxnFilters        = applyTxnFilters;
window.searchByRef            = searchByRef;
window.txnChangePage          = txnChangePage;
window.openTxnDetail          = openTxnDetail;
window.flagCurrentTransaction = flagCurrentTransaction;
