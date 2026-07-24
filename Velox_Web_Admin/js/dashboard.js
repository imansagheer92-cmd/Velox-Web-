// ══════════════════════════════════════
// DASHBOARD — KPIs, recent activity, chart
// ══════════════════════════════════════

import { showToast } from './navigation.js';
import {
  collection, collectionGroup, getDocs, orderBy, query, limit, where
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

export async function loadDashboard() {
  try {
    // Run independently so one failure doesn't block others
    await Promise.allSettled([fetchKPIs(), fetchRecentActivity(), fetchTypeBreakdown()]);
  } catch (err) {
    showToast('Dashboard load error: ' + err.code, 'error');
  }
}

async function fetchKPIs() {
  try {
    const usersSnap = await getDocs(collection(window.db, 'users'));
    let totalBalance = 0;
    usersSnap.forEach(d => { totalBalance += (d.data().balance || 0); });
    setText('kpiUsers',   usersSnap.size.toLocaleString());
    setText('kpiBalance', 'PKR ' + totalBalance.toLocaleString());
  } catch (err) { console.warn('KPI users failed:', err.code); }

  try {
    const txnSnap = await getDocs(collectionGroup(window.db, 'transactions'));
    let txnVolume = 0;
    txnSnap.forEach(d => { txnVolume += (d.data().amount || 0); });
    setText('kpiTxnCount',  txnSnap.size.toLocaleString());
    setText('kpiTxnVolume', 'PKR ' + txnVolume.toLocaleString());
  } catch (err) { console.warn('KPI transactions failed:', err.code); setText('kpiTxnCount', '—'); }

  try {
    const loansSnap = await getDocs(
      query(collectionGroup(window.db, 'loans'), where('status', '==', 'active'))
    );
    setText('kpiLoans', loansSnap.size.toLocaleString());
  } catch (err) {
    console.warn('KPI loans failed:', err.code);
    // Fallback: fetch all loans without filter
    try {
      const snap = await getDocs(collectionGroup(window.db, 'loans'));
      const count = snap.docs.filter(d => d.data().status === 'active').length;
      setText('kpiLoans', count.toLocaleString());
    } catch (e) { setText('kpiLoans', '—'); }
  }

  try {
    const insSnap = await getDocs(
      query(collectionGroup(window.db, 'insurance'), where('status', '==', 'active'))
    );
    setText('kpiInsurance', insSnap.size.toLocaleString());
  } catch (err) {
    console.warn('KPI insurance failed:', err.code);
    try {
      const snap = await getDocs(collectionGroup(window.db, 'insurance'));
      const count = snap.docs.filter(d => d.data().status === 'active').length;
      setText('kpiInsurance', count.toLocaleString());
    } catch (e) { setText('kpiInsurance', '—'); }
  }
}

async function fetchRecentActivity() {
  const q    = query(collectionGroup(window.db, 'transactions'), orderBy('createdAt', 'desc'), limit(20));
  const snap = await getDocs(q);
  const feed = document.getElementById('recentFeed');
  if (!feed) return;

  if (snap.empty) { feed.innerHTML = '<div class="empty-state"><div class="empty-icon">📭</div>No transactions yet.</div>'; return; }

  feed.innerHTML = '';
  snap.forEach(d => {
    const tx   = d.data();
    const date = tx.createdAt ? new Date(tx.createdAt).toLocaleString('en-PK', { dateStyle: 'short', timeStyle: 'short' }) : '—';
    const cls  = tx.isCredit ? 'credit' : 'debit';
    const sign = tx.isCredit ? '+' : '-';
    feed.insertAdjacentHTML('beforeend', `
      <div class="activity-item">
        <div class="activity-icon ${cls}">${tx.icon || '💳'}</div>
        <div class="activity-info">
          <div class="activity-label">${tx.label || 'Transaction'}</div>
          <div class="activity-meta">${date} · ${tx.ref || ''}</div>
        </div>
        <div class="activity-amount ${cls}">${sign} PKR ${(tx.amount || 0).toLocaleString()}</div>
      </div>`);
  });
}

async function fetchTypeBreakdown() {
  const snap   = await getDocs(collectionGroup(window.db, 'transactions'));
  const counts = { send: 0, topup: 0, bill: 0, add: 0, cashout: 0, donate: 0, loan: 0, invest: 0 };
  snap.forEach(d => {
    const t = d.data().type;
    if (t in counts) counts[t]++;
  });

  const total  = snap.size || 1;
  const chart  = document.getElementById('typeChart');
  if (!chart) return;

  const labels = { send: 'Send', topup: 'Top-up', bill: 'Bill', add: 'Add', cashout: 'Cash Out', donate: 'Donate', loan: 'Loan', invest: 'Invest' };
  chart.innerHTML = '';
  Object.entries(counts).forEach(([type, count]) => {
    const pct = Math.round((count / total) * 100);
    chart.insertAdjacentHTML('beforeend', `
      <div class="chart-row">
        <div class="chart-label">${labels[type]}</div>
        <div class="chart-bar-wrap"><div class="chart-bar" style="width:${pct}%"></div></div>
        <div class="chart-count">${count}</div>
      </div>`);
  });
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

window.loadDashboard = loadDashboard;
