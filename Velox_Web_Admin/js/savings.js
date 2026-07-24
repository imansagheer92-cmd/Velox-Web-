// ══════════════════════════════════════
// SAVINGS — overview, aggregate KPIs, detail
// ══════════════════════════════════════

import { state }                from './state.js';
import { showToast, openModal } from './navigation.js';
import {
  collection, getDocs, doc, getDoc
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

const PAGE_SIZE = 20;

export async function loadSavings() {
  const tbody = document.getElementById('savingsTableBody');
  tbody.innerHTML = '<tr><td colspan="5" class="empty-state">Loading…</td></tr>';
  try {
    // Fetch savings for each user
    const usersSnap = await getDocs(collection(window.db, 'users'));
    state.savings = [];

    const promises = [];
    usersSnap.forEach(userDoc => {
      promises.push(
        getDoc(doc(window.db, 'users', userDoc.id, 'meta', 'savings'))
          .then(savSnap => {
            if (savSnap.exists()) {
              state.savings.push({ _uid: userDoc.id, ...savSnap.data() });
            }
          })
          .catch(() => {})
      );
    });
    await Promise.all(promises);

    // Aggregate KPIs
    const totalBal    = state.savings.reduce((s, r) => s + (r.balance || 0), 0);
    const totalProfit = state.savings.reduce((s, r) => s + (r.profit  || 0), 0);
    const balEl = document.getElementById('kpiSavingsTotal');
    const prfEl = document.getElementById('kpiSavingsProfit');
    if (balEl) balEl.textContent = 'PKR ' + totalBal.toLocaleString();
    if (prfEl) prfEl.textContent = 'PKR ' + totalProfit.toLocaleString();

    state.savingsPage = 1;
    renderSavingsPage(1);
  } catch (err) {
    showToast('Failed to load savings: ' + err.code, 'error');
  }
}

export function savingsChangePage(dir) {
  const pages = Math.ceil(state.savings.length / PAGE_SIZE);
  state.savingsPage = Math.max(1, Math.min(pages, state.savingsPage + dir));
  renderSavingsPage(state.savingsPage);
}

function renderSavingsPage(page) {
  const start = (page - 1) * PAGE_SIZE;
  const rows  = state.savings.slice(start, start + PAGE_SIZE);
  const tbody = document.getElementById('savingsTableBody');

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-state">No savings data found.</td></tr>';
    updatePagination('savings', 0, 0, 0);
    return;
  }

  tbody.innerHTML = rows.map(s => {
    const user  = state.users.find(u => u.uid === s._uid);
    const uName = user ? ((user.firstName || '') + ' ' + (user.lastName || '')).trim() : s._uid?.slice(0, 8) + '…';
    const upd   = s.updatedAt ? new Date(s.updatedAt).toLocaleDateString('en-PK') : '—';
    return `<tr onclick="openSavingsDetail('${s._uid}')">
      <td>${uName}</td>
      <td>PKR ${(s.balance || 0).toLocaleString()}</td>
      <td>PKR ${(s.profit  || 0).toLocaleString()}</td>
      <td>${s.autoSave ? '✅ On' : '❌ Off'}</td>
      <td>${upd}</td>
    </tr>`;
  }).join('');

  updatePagination('savings', page, Math.ceil(state.savings.length / PAGE_SIZE), state.savings.length);
}

export function openSavingsDetail(uid) {
  state.activeSavingsUid = uid;
  const s    = state.savings.find(x => x._uid === uid);
  if (!s) return;
  const user = state.users.find(u => u.uid === uid);
  const uName = user ? ((user.firstName || '') + ' ' + (user.lastName || '')).trim() : uid;

  document.getElementById('savingsDetailContent').innerHTML = `
    <div class="detail-row"><span class="detail-label">User</span><span class="detail-value">${uName}</span></div>
    <div class="detail-row"><span class="detail-label">Savings Balance</span><span class="detail-value text-accent">PKR ${(s.balance || 0).toLocaleString()}</span></div>
    <div class="detail-row"><span class="detail-label">Accrued Profit</span><span class="detail-value text-success">PKR ${(s.profit || 0).toLocaleString()}</span></div>
    <div class="detail-row"><span class="detail-label">Auto-Save</span><span class="detail-value">${s.autoSave ? '✅ Enabled' : '❌ Disabled'}</span></div>
    <div class="detail-row"><span class="detail-label">Last Updated</span><span class="detail-value">${s.updatedAt ? new Date(s.updatedAt).toLocaleString('en-PK') : '—'}</span></div>`;

  openModal('savingsDetailOverlay');
}

function updatePagination(prefix, page, pages, total) {
  const info = document.getElementById(prefix + 'PaginationInfo');
  const prev = document.getElementById(prefix + 'PrevBtn');
  const next = document.getElementById(prefix + 'NextBtn');
  if (info) info.textContent = total ? `Page ${page} of ${pages} (${total} records)` : 'No records';
  if (prev) prev.disabled = page <= 1;
  if (next) next.disabled = page >= pages;
}

window.loadSavings        = loadSavings;
window.savingsChangePage  = savingsChangePage;
window.openSavingsDetail  = openSavingsDetail;
