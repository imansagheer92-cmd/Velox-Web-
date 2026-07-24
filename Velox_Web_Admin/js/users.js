// ══════════════════════════════════════
// USERS — table, search, detail, balance adj, status
// ══════════════════════════════════════

import { state }                          from './state.js';
import { showToast, openModal, closeModal, showConfirm } from './navigation.js';
import { writeAuditLog }                  from './audit.js';
import {
  collection, collectionGroup, getDocs, doc, updateDoc, orderBy, query
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

const PAGE_SIZE = 20;

export async function loadUsers() {
  const tbody = document.getElementById('usersTableBody');
  if (!tbody) { console.error('usersTableBody not found'); return; }
  tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Loading…</td></tr>';
  try {
    const snap = await getDocs(collection(window.db, 'users'));
    console.log('Users fetched:', snap.size);
    state.users = [];
    snap.forEach(d => state.users.push({ uid: d.id, ...d.data() }));
    state.filteredUsers = null;
    state.usersPage = 1;
    renderUsersPage(1);
  } catch (err) {
    console.error('loadUsers error:', err);
    showToast('Failed to load users: ' + err.code, 'error');
  }
}

export function searchUsers(query) {
  const q = query.toLowerCase();
  state.filteredUsers = q
    ? state.users.filter(u =>
        (u.firstName + ' ' + u.lastName).toLowerCase().includes(q) ||
        (u.email  || '').toLowerCase().includes(q) ||
        (u.phone  || '').toLowerCase().includes(q))
    : null;
  state.usersPage = 1;
  renderUsersPage(1);
}

export function usersChangePage(dir) {
  const dataset = state.filteredUsers ?? state.users;
  const pages   = Math.ceil(dataset.length / PAGE_SIZE);
  state.usersPage = Math.max(1, Math.min(pages, state.usersPage + dir));
  renderUsersPage(state.usersPage);
}

function renderUsersPage(page) {
  const dataset = state.filteredUsers ?? state.users;
  const start   = (page - 1) * PAGE_SIZE;
  const rows    = dataset.slice(start, start + PAGE_SIZE);
  const tbody   = document.getElementById('usersTableBody');

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No users found.</td></tr>';
    updatePagination('users', 0, 0, 0);
    return;
  }

  tbody.innerHTML = rows.map(u => {
    const name   = ((u.firstName || '') + ' ' + (u.lastName || '')).trim() || '—';
    const status = u.status || 'active';
    const badge  = status === 'suspended' ? 'badge-danger' : 'badge-success';
    const date   = u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-PK') : '—';
    return `<tr onclick="openUserDetail('${u.uid}')">
      <td><strong>${name}</strong></td>
      <td>${u.email || '—'}</td>
      <td>${u.phone || '—'}</td>
      <td>PKR ${(u.balance || 0).toLocaleString()}</td>
      <td>${date}</td>
      <td><span class="badge ${badge}">${status}</span></td>
    </tr>`;
  }).join('');

  updatePagination('users', page, Math.ceil(dataset.length / PAGE_SIZE), dataset.length);
}

export async function openUserDetail(uid) {
  state.activeUserId = uid;
  const user = state.users.find(u => u.uid === uid);
  if (!user) return;

  // Profile
  const name = ((user.firstName || '') + ' ' + (user.lastName || '')).trim() || '—';
  document.getElementById('userDetailProfile').innerHTML = `
    <div class="detail-row"><span class="detail-label">Name</span><span class="detail-value">${name}</span></div>
    <div class="detail-row"><span class="detail-label">Email</span><span class="detail-value">${user.email || '—'}</span></div>
    <div class="detail-row"><span class="detail-label">Phone</span><span class="detail-value">${user.phone || '—'}</span></div>
    <div class="detail-row"><span class="detail-label">Date of Birth</span><span class="detail-value">${user.dob || '—'}</span></div>
    <div class="detail-row"><span class="detail-label">Balance</span><span class="detail-value text-accent">PKR ${(user.balance || 0).toLocaleString()}</span></div>
    <div class="detail-row"><span class="detail-label">PIN</span><span class="detail-value">****</span></div>
    <div class="detail-row"><span class="detail-label">Status</span><span class="detail-value">${user.status || 'active'}</span></div>
    <div class="detail-row"><span class="detail-label">Created</span><span class="detail-value">${user.createdAt ? new Date(user.createdAt).toLocaleString('en-PK') : '—'}</span></div>
    <div class="detail-row"><span class="detail-label">UID</span><span class="detail-value text-muted" style="font-size:.75rem;">${uid}</span></div>`;

  // Reset balance form
  document.getElementById('balanceAdjAmt').value    = '';
  document.getElementById('balanceAdjReason').value = '';
  document.getElementById('balanceAdjAmtHint').textContent    = '';
  document.getElementById('balanceAdjReasonHint').textContent = '';

  // Load tabs
  loadUserTabs(uid);
  openModal('userDetailOverlay');
}

async function loadUserTabs(uid) {
  // Transactions tab
  try {
    const txSnap = await getDocs(query(collection(window.db, 'users', uid, 'transactions'), orderBy('createdAt', 'desc')));
    const txTab  = document.getElementById('userTab-txns');
    if (txSnap.empty) { txTab.innerHTML = '<div class="empty-state">No transactions.</div>'; }
    else {
      txTab.innerHTML = txSnap.docs.map(d => {
        const tx = d.data();
        const cls = tx.isCredit ? 'credit' : 'debit';
        return `<div class="detail-row">
          <span class="detail-label">${tx.label || tx.type}</span>
          <span class="detail-value amount-${cls}">${tx.isCredit ? '+' : '-'} PKR ${(tx.amount||0).toLocaleString()}</span>
        </div>`;
      }).join('');
    }
  } catch { document.getElementById('userTab-txns').innerHTML = '<div class="empty-state">Could not load.</div>'; }

  // Savings tab
  try {
    const { getDoc } = await import("https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js");
    const savSnap = await getDoc(doc(window.db, 'users', uid, 'meta', 'savings'));
    const savTab  = document.getElementById('userTab-savings');
    if (savSnap.exists()) {
      const s = savSnap.data();
      savTab.innerHTML = `
        <div class="detail-row"><span class="detail-label">Balance</span><span class="detail-value">PKR ${(s.balance||0).toLocaleString()}</span></div>
        <div class="detail-row"><span class="detail-label">Profit</span><span class="detail-value">PKR ${(s.profit||0).toLocaleString()}</span></div>
        <div class="detail-row"><span class="detail-label">Auto-Save</span><span class="detail-value">${s.autoSave ? '✅ On' : '❌ Off'}</span></div>`;
    } else { savTab.innerHTML = '<div class="empty-state">No savings data.</div>'; }
  } catch { document.getElementById('userTab-savings').innerHTML = '<div class="empty-state">Could not load.</div>'; }

  // Loans tab
  try {
    const lSnap = await getDocs(collection(window.db, 'users', uid, 'loans'));
    const lTab  = document.getElementById('userTab-loans');
    lTab.innerHTML = lSnap.empty ? '<div class="empty-state">No loans.</div>'
      : lSnap.docs.map(d => { const l = d.data(); return `<div class="detail-row"><span class="detail-label">${l.ref}</span><span class="detail-value">PKR ${(l.amount||0).toLocaleString()} · <span class="badge badge-${l.status==='active'?'success':'muted'}">${l.status}</span></span></div>`; }).join('');
  } catch { document.getElementById('userTab-loans').innerHTML = '<div class="empty-state">Could not load.</div>'; }

  // Insurance tab
  try {
    const iSnap = await getDocs(collection(window.db, 'users', uid, 'insurance'));
    const iTab  = document.getElementById('userTab-insurance');
    iTab.innerHTML = iSnap.empty ? '<div class="empty-state">No insurance.</div>'
      : iSnap.docs.map(d => { const i = d.data(); return `<div class="detail-row"><span class="detail-label">${i.name}</span><span class="detail-value">PKR ${(i.premium||0).toLocaleString()}/mo · <span class="badge badge-${i.status==='active'?'success':'muted'}">${i.status}</span></span></div>`; }).join('');
  } catch { document.getElementById('userTab-insurance').innerHTML = '<div class="empty-state">Could not load.</div>'; }

  // Banks tab
  try {
    const bSnap = await getDocs(collection(window.db, 'users', uid, 'linked_banks'));
    const bTab  = document.getElementById('userTab-banks');
    bTab.innerHTML = bSnap.empty ? '<div class="empty-state">No linked banks.</div>'
      : bSnap.docs.map(d => { const b = d.data(); return `<div class="detail-row"><span class="detail-label">${b.bank||b.bankName||'Bank'}</span><span class="detail-value">${b.title||b.accountTitle||''} · ••••${(b.iban||'').slice(-4)}</span></div>`; }).join('');
  } catch { document.getElementById('userTab-banks').innerHTML = '<div class="empty-state">Could not load.</div>'; }

  // Shop tab
  try {
    const sSnap = await getDocs(collection(window.db, 'users', uid, 'shop_payments'));
    const sTab  = document.getElementById('userTab-shop');
    sTab.innerHTML = sSnap.empty ? '<div class="empty-state">No shop payments.</div>'
      : sSnap.docs.map(d => { const s = d.data(); return `<div class="detail-row"><span class="detail-label">${s.store||'Store'}</span><span class="detail-value">PKR ${(s.amount||0).toLocaleString()} · CB: PKR ${(s.cashback||0).toLocaleString()}</span></div>`; }).join('');
  } catch { document.getElementById('userTab-shop').innerHTML = '<div class="empty-state">Could not load.</div>'; }
}

export async function adjustBalance(direction) {
  const uid    = state.activeUserId;
  const amt    = parseInt(document.getElementById('balanceAdjAmt').value || 0);
  const reason = document.getElementById('balanceAdjReason').value.trim();
  let valid    = true;

  if (!amt || amt <= 0 || !Number.isInteger(amt)) {
    document.getElementById('balanceAdjAmtHint').textContent = '❌ Enter a valid positive integer amount';
    valid = false;
  } else { document.getElementById('balanceAdjAmtHint').textContent = ''; }

  if (!reason) {
    document.getElementById('balanceAdjReasonHint').textContent = '❌ Reason is required';
    valid = false;
  } else { document.getElementById('balanceAdjReasonHint').textContent = ''; }

  if (!valid) return;

  const user    = state.users.find(u => u.uid === uid);
  const oldBal  = user.balance || 0;
  const newBal  = direction === 'add' ? oldBal + amt : oldBal - amt;
  const btnId   = direction === 'add' ? 'balanceAddBtn' : 'balanceDeductBtn';
  const btn     = document.getElementById(btnId);

  btn.disabled = true;
  try {
    await updateDoc(doc(window.db, 'users', uid), { balance: newBal });
    await writeAuditLog({
      action:           'balance_adjustment',
      targetCollection: 'users',
      targetDocId:      uid,
      before:           { balance: oldBal },
      after:            { balance: newBal, reason, direction }
    });
    user.balance = newBal;
    showToast(`✅ Balance ${direction === 'add' ? 'credited' : 'debited'} PKR ${amt.toLocaleString()}`, 'success');
    openUserDetail(uid);
  } catch (err) {
    showToast('Failed to adjust balance: ' + err.code, 'error');
  } finally {
    btn.disabled = false;
  }
}

export async function setUserStatus(status) {
  const uid  = state.activeUserId;
  const user = state.users.find(u => u.uid === uid);
  const old  = user.status || 'active';

  showConfirm(
    status === 'suspended' ? 'Suspend User?' : 'Reinstate User?',
    `This will set the account status to "${status}".`,
    async () => {
      try {
        await updateDoc(doc(window.db, 'users', uid), { status });
        await writeAuditLog({
          action:           status === 'suspended' ? 'user_suspended' : 'user_reinstated',
          targetCollection: 'users',
          targetDocId:      uid,
          before:           { status: old },
          after:            { status }
        });
        user.status = status;
        showToast(`✅ User ${status}`, 'success');
        openUserDetail(uid);
      } catch (err) {
        showToast('Failed to update status: ' + err.code, 'error');
      }
    }
  );
}

export function switchUserTab(tab, btn) {
  document.querySelectorAll('#userDetailOverlay .tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('#userDetailOverlay .tab-panel').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('userTab-' + tab)?.classList.add('active');
}

function updatePagination(prefix, page, pages, total) {
  const info = document.getElementById(prefix + 'PaginationInfo');
  const prev = document.getElementById(prefix + 'PrevBtn');
  const next = document.getElementById(prefix + 'NextBtn');
  if (info) info.textContent = total ? `Page ${page} of ${pages} (${total} records)` : 'No records';
  if (prev) prev.disabled = page <= 1;
  if (next) next.disabled = page >= pages;
}

window.loadUsers       = loadUsers;
window.searchUsers     = searchUsers;
window.usersChangePage = usersChangePage;
window.openUserDetail  = openUserDetail;
window.adjustBalance   = adjustBalance;
window.setUserStatus   = setUserStatus;
window.switchUserTab   = switchUserTab;
