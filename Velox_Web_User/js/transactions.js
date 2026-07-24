// ══════════════════════════════════════
// TRANSACTIONS — send, top-up, bills,
//   add money, cash out, PIN confirm,
//   history filter, keypad helpers
// ══════════════════════════════════════

import { state }                               from './state.js';
import { openModal, closeModal, showToast }    from './navigation.js';
import { updateBalance }                       from './dashboard.js';
import { loadProfileStats }                    from './profile.js';
import {
  doc, updateDoc, addDoc, collection, getDocs, orderBy, query
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

// ── Sync balance to Firestore ─────────────────────────
async function syncBalanceToFirestore() {
  const user = window.auth.currentUser;
  if (!user) return;
  try {
    await updateDoc(doc(window.db, 'users', user.uid), {
      balance: state.balance
    });
  } catch (err) {
    console.error('Failed to sync balance:', err);
  }
}

// ── Save transaction to Firestore ─────────────────────
async function saveTransactionToFirestore(action, amt, ref) {
  const user = window.auth.currentUser;
  if (!user) return;

  const icons  = { send: '💸', topup: '📱', bill: '🧾', add: '🏦', cashout: '💸', donate: '🤲', loan: '🏷️' };
  const labels = { send: 'Money Sent', topup: 'Mobile Top-up', bill: 'Bill Payment', add: 'Wallet Top-up', cashout: 'Cash Withdrawal', donate: 'Donation', loan: 'Loan Disbursed' };
  const isCredit = (action === 'add' || action === 'loan');

  try {
    await addDoc(collection(window.db, 'users', user.uid, 'transactions'), {
      type:      action,
      label:     labels[action] || 'Transaction',
      icon:      icons[action]  || '💳',
      amount:    amt,
      isCredit,
      ref,
      details:   state.pendingDetails || {},
      createdAt: new Date().toISOString()
    });
  } catch (err) {
    console.error('Failed to save transaction:', err);
    showToast('⚠️ Transaction saved locally but not synced: ' + err.code);
  }
}

// ── Load transactions from Firestore ─────────────────
export async function loadTransactionsFromFirestore() {
  const user = window.auth.currentUser;
  if (!user) return;

  try {
    const q = query(
      collection(window.db, 'users', user.uid, 'transactions'),
      orderBy('createdAt', 'desc')
    );
    const snapshot = await getDocs(q);

    const txnList     = document.getElementById('txnList');
    const historyList = document.getElementById('historyList');

    // Clear existing placeholder transactions
    txnList.innerHTML     = '';
    historyList.innerHTML = '';

    if (snapshot.empty) {
      txnList.innerHTML     = '<p style="color:var(--text-muted);font-size:.85rem;padding:.5rem 0;">No transactions yet.</p>';
      historyList.innerHTML = '<p style="color:var(--text-muted);font-size:.85rem;padding:.5rem 0;">No transactions yet.</p>';
      return;
    }

    snapshot.forEach(docSnap => {
      const tx = docSnap.data();
      const html = buildTxnHTML(tx.type, tx.amount, tx.ref, tx.label, tx.icon, tx.isCredit, tx.createdAt);
      txnList.insertAdjacentHTML('beforeend', html);
      historyList.insertAdjacentHTML('beforeend', html);
    });

  } catch (err) {
    console.error('Failed to load transactions:', err);
  }
}

// ── Build transaction HTML ────────────────────────────
function buildTxnHTML(type, amt, ref, label, icon, isCredit, createdAt) {
  const date = createdAt
    ? new Date(createdAt).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Just now';

  return `<div class="txn-item" data-type="${type}">
    <div class="txn-avatar ${isCredit ? 'green' : 'red'}">${icon || '💳'}</div>
    <div class="txn-info">
      <div class="txn-name">${label || 'Transaction'}</div>
      <div class="txn-date">${date} · ${ref}</div>
    </div>
    <div class="txn-amount ${isCredit ? 'credit' : 'debit'}">${isCredit ? '+ ' : '- '}PKR ${amt.toLocaleString()}</div>
  </div>`;
}

// ── Keypad ────────────────────────────────────────────
export function appendKey(id, val) {
  const el = document.getElementById(id);
  if (el.value === '0' && val !== '.') el.value = val;
  else el.value = (el.value || '') + val;
}

export function deleteKey(id) {
  const el = document.getElementById(id);
  el.value = el.value.slice(0, -1);
}

// ── Contact / bank / bill selection ──────────────────
export function selectContact(el, name, num) {
  el.closest('.contact-list').querySelectorAll('.contact-item').forEach(i => i.classList.remove('selected'));
  el.classList.add('selected');
  showToast('Selected: ' + name);
}

export function selectBank(el) {
  el.closest('.bank-list').querySelectorAll('.bank-item').forEach(b => b.classList.remove('selected'));
  el.classList.add('selected');
}

export function selectBill(el, type) {
  el.closest('.bill-cats').querySelectorAll('.bill-cat').forEach(b => b.classList.remove('selected'));
  el.classList.add('selected');
}

export function selectTopup(el, amt) {
  el.closest('.bill-cats, .form-group > div').querySelectorAll('div').forEach(b => b.classList.remove('selected'));
  el.classList.add('selected');
  if (amt !== 'custom') document.getElementById('topupAmt').value = amt;
}

// ── Velox Transfer ────────────────────────────────────
export function validateVeloxAmount() {
  const amt = parseInt(document.getElementById('veloxAmount').value || 0);
  const hint = document.getElementById('veloxAmountHint');
  if (amt > state.balance) hint.textContent = '❌ Insufficient balance';
  else if (amt > 50000)    hint.textContent = '❌ Daily limit is PKR 50,000';
  else                     hint.textContent = '';
}

export function validateVeloxRecipient() {
  const val  = document.getElementById('veloxRecipient').value.trim();
  const hint = document.getElementById('veloxRecipientHint');
  if (!val) { hint.textContent = ''; hint.className = 'field-hint'; return false; }
  const isPhone    = /^03\d{9}$/.test(val);
  const isVeloxId  = /^VX-\d{5}$/.test(val.toUpperCase());
  if (isPhone || isVeloxId) {
    hint.textContent = '✓ Valid recipient';
    hint.className   = 'field-hint ok';
    return true;
  }
  if (/^\d/.test(val)) {
    hint.textContent = val.length < 11 ? `Phone must be 11 digits starting with 03 (${val.length}/11)` : 'Phone must start with 03';
  } else {
    hint.textContent = 'Enter a phone (03XXXXXXXXX) or Velox ID (VX-XXXXX)';
  }
  hint.className = 'field-hint error';
  return false;
}

export function executeVeloxTransfer() {
  const recipient = document.getElementById('veloxRecipient').value.trim();
  const amt       = parseInt(document.getElementById('veloxAmount').value || 0);
  const remarks   = document.getElementById('veloxRemarks').value.trim();
  if (!validateVeloxRecipient())   { showToast('⚠️ Enter a valid phone or Velox ID'); return; }
  if (!amt || amt <= 0)            { showToast('⚠️ Enter a valid amount'); return; }
  if (amt > 50000)                 { showToast('❌ Daily limit is PKR 50,000'); return; }
  if (amt > state.balance)         { showToast('❌ Insufficient balance'); return; }
  state.pendingAction  = 'send';
  state.pendingAmount  = amt;
  state.pendingMsg     = `PKR ${amt.toLocaleString()} sent to ${recipient} via Velox`;
  state.pendingDetails = { to: recipient, remarks, channel: 'Velox Transfer' };
  closeModal('veloxTransferModal');
  openModal('pinConfirmModal');
}

// ── Bank Transfer (IBFT) ──────────────────────────────
export function validateIBFTAmount() {
  const amt = parseInt(document.getElementById('ibftAmount').value || 0);
  const hint = document.getElementById('ibftAmountHint');
  if (amt > state.balance) hint.textContent = '❌ Insufficient balance';
  else                     hint.textContent = '';
}

export function executeIBFT() {
  const bank    = document.getElementById('ibftBank').value;
  const iban    = document.getElementById('ibftIban').value.trim();
  const title   = document.getElementById('ibftTitle').value.trim();
  const amt     = parseInt(document.getElementById('ibftAmount').value || 0);
  const purpose = document.getElementById('ibftPurpose').value;
  if (!bank)               { showToast('⚠️ Select recipient bank'); return; }
  if (!iban)               { showToast('⚠️ Enter account number / IBAN'); return; }
  if (!title)              { showToast('⚠️ Enter account title'); return; }
  if (!amt || amt <= 0)    { showToast('⚠️ Enter a valid amount'); return; }
  if (amt > state.balance) { showToast('❌ Insufficient balance'); return; }
  if (!purpose)            { showToast('⚠️ Select payment purpose'); return; }
  state.pendingAction  = 'send';
  state.pendingAmount  = amt;
  state.pendingMsg     = `PKR ${amt.toLocaleString()} sent to ${title} (${bank}) via IBFT`;
  state.pendingDetails = { to: title, bank, iban, purpose, channel: 'Bank Transfer (IBFT)' };
  closeModal('bankTransferModal');
  openModal('pinConfirmModal');
}

// ── Wallet Transfer ───────────────────────────────────
export function selectWalletProvider(el, name) {
  document.querySelectorAll('.wallet-opt').forEach(b => b.classList.remove('selected'));
  el.classList.add('selected');
  document.getElementById('walletProvider').value = name;
}

export function validateWalletAmount() {
  const amt = parseInt(document.getElementById('walletAmount').value || 0);
  const hint = document.getElementById('walletAmountHint');
  if (amt > state.balance - 25) hint.textContent = '❌ Insufficient balance (includes PKR 25 fee)';
  else                          hint.textContent = '';
}

export function executeWalletTransfer() {
  const provider = document.getElementById('walletProvider').value;
  const phone    = document.getElementById('walletPhone').value.trim();
  const amt      = parseInt(document.getElementById('walletAmount').value || 0);
  if (!provider)               { showToast('⚠️ Select a wallet provider'); return; }
  if (!phone || phone.length < 11) { showToast('⚠️ Enter valid mobile number'); return; }
  if (!amt || amt <= 0)        { showToast('⚠️ Enter a valid amount'); return; }
  if (amt + 25 > state.balance){ showToast('❌ Insufficient balance (includes PKR 25 fee)'); return; }
  state.pendingAction  = 'send';
  state.pendingAmount  = amt + 25; // include fee
  state.pendingMsg     = `PKR ${amt.toLocaleString()} sent to ${phone} via ${provider} (PKR 25 fee applied)`;
  state.pendingDetails = { to: phone, channel: provider };
  closeModal('walletTransferModal');
  openModal('pinConfirmModal');
}

// ── Mobile top-up ─────────────────────────────────────
export function executeTopup() {
  const amt = parseInt(document.getElementById('topupAmt').value || 0);
  const net = document.getElementById('topupNet').value;
  const num = document.getElementById('topupNum').value.trim();
  if (!num) { showToast('⚠️ Enter mobile number'); return; }
  if (!net) { showToast('⚠️ Select network'); return; }
  if (!amt) { showToast('⚠️ Select or enter amount'); return; }
  state.pendingAction = 'topup';
  state.pendingAmount = amt;
  state.pendingMsg    = `Top-up of PKR ${amt} sent to ${num}!`;
  closeModal('topupModal');
  openModal('pinConfirmModal');
}

// ── Bills ─────────────────────────────────────────────
export function fetchBill() {
  const ref  = document.getElementById('billRef').value.trim();
  const prov = document.getElementById('billProvider').value;
  if (!ref || !prov) { showToast('⚠️ Enter provider & reference'); return; }
  const amount = Math.floor(1000 + Math.random() * 9000);
  document.getElementById('billName').textContent = state.user.firstName + ' ' + state.user.lastName;
  document.getElementById('billAmt').textContent  = 'PKR ' + amount.toLocaleString();
  document.getElementById('billDue').textContent  = 'March 15, 2026';
  document.getElementById('billDetails').style.display = 'block';
  document.getElementById('payBillBtn').style.display  = 'block';
  state.pendingAmount = amount;
  showToast('✅ Bill fetched!');
}

export function executeBill() {
  state.pendingAction = 'bill';
  state.pendingMsg    = 'Bill paid successfully!';
  document.getElementById('billDetails').style.display = 'none';
  document.getElementById('payBillBtn').style.display  = 'none';
  closeModal('billModal');
  openModal('pinConfirmModal');
}

// ── PIN confirmation & transaction completion ─────────
export async function completeTxn() {
  const pin = ['txpin1','txpin2','txpin3','txpin4'].map(id => document.getElementById(id).value).join('');
  if (pin.length < 4) { showToast('⚠️ Enter 4-digit PIN'); return; }

  // Verify PIN against stored hash
  if (!state.user.pinHash) { showToast('⚠️ PIN not loaded. Please re-login.'); return; }

  const encoder = new TextEncoder();
  const data    = encoder.encode(pin + (state.user.pinSalt || ''));
  const buffer  = await crypto.subtle.digest('SHA-256', data);
  const attempt = Array.from(new Uint8Array(buffer))
    .map(b => b.toString(16).padStart(2, '0')).join('');

  if (attempt !== state.user.pinHash) {
    showToast('❌ Incorrect PIN. Please try again.');
    ['txpin1','txpin2','txpin3','txpin4'].forEach(id => { document.getElementById(id).value = ''; });
    document.getElementById('txpin1').focus();
    return;
  }

  closeModal('pinConfirmModal');
  ['txpin1','txpin2','txpin3','txpin4'].forEach(id => document.getElementById(id).value = '');

  const a   = state.pendingAction;
  const amt = state.pendingAmount;

  // 1. Update balance in local state
  if (['send', 'bill', 'topup', 'cashout', 'donate'].includes(a)) state.balance -= amt;
  if (a === 'add') state.balance += amt;

  // 2. Generate reference number
  const ref = 'VX-TXN-' + Math.floor(10000 + Math.random() * 90000);

  // 3. Update the success modal UI
  document.getElementById('txnSuccessMsg').textContent = state.pendingMsg;
  document.getElementById('txnSuccessAmt').textContent = 'PKR ' + amt.toLocaleString();
  document.getElementById('txnRef').textContent        = ref;

  // 4. Refresh balance display immediately
  updateBalance();

  // 5. Add to on-screen history instantly (so user sees it right away)
  addTxnToHistory(a, amt, ref);

  // 6. Save to Firestore in the background (balance + transaction record)
  await Promise.all([
    syncBalanceToFirestore(),
    saveTransactionToFirestore(a, amt, ref)
  ]);

  // 7. Refresh profile stats (txn count + reward points)
  loadProfileStats();

  // 8. Clear pending state
  state.pendingDetails = null;

  openModal('txnSuccessModal');
}

// ── Add transaction to on-screen lists ───────────────
export function addTxnToHistory(action, amt, ref) {
  const icons  = { send: '💸', topup: '📱', bill: '🧾', add: '🏦', cashout: '💸', donate: '🤲', loan: '🏷️' };
  const labels = { send: 'Money Sent', topup: 'Mobile Top-up', bill: 'Bill Payment', add: 'Wallet Top-up', cashout: 'Cash Withdrawal', donate: 'Donation', loan: 'Loan Disbursed' };
  const isCredit = action === 'add';
  const html = buildTxnHTML(action, amt, ref, labels[action], icons[action], isCredit, new Date().toISOString());
  const txnList = document.getElementById('txnList');
  const histList = document.getElementById('historyList');
  // Remove "no transactions" placeholder if present
  ['txnList','historyList'].forEach(id => {
    const el = document.getElementById(id);
    const placeholder = el.querySelector('p');
    if (placeholder) placeholder.remove();
  });
  txnList.insertAdjacentHTML('afterbegin', html);
  histList.insertAdjacentHTML('afterbegin', html);

  // Push a notification
  addNotification(labels[action], `PKR ${amt.toLocaleString()} · Ref: ${ref}`);
}

// ── Notifications ─────────────────────────────────────
export function addNotification(title, body) {
  const list = document.getElementById('notifList');
  if (!list) return;
  const placeholder = list.querySelector('p');
  if (placeholder) placeholder.remove();
  const time = new Date().toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' });
  list.insertAdjacentHTML('afterbegin', `
    <div class="notif-item">
      <div class="notif-dot"></div>
      <div class="notif-text">
        <p><strong>${title}</strong> ${body}</p>
        <span>Just now · ${time}</span>
      </div>
    </div>`);
  // Show badge on bell
  const badge = document.querySelector('.notif-badge');
  if (badge) badge.style.display = 'block';
}

// ── Download receipt as PDF ───────────────────────────
export function downloadReceipt() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a5' });

  const amt  = document.getElementById('txnSuccessAmt').textContent;
  const ref  = document.getElementById('txnRef').textContent;
  const msg  = document.getElementById('txnSuccessMsg').textContent;
  const date = new Date().toLocaleString('en-PK', { dateStyle: 'long', timeStyle: 'short' });
  const name = (state.user.firstName + ' ' + state.user.lastName).trim() || 'Velox User';

  const W = doc.internal.pageSize.getWidth();

  // Header bar
  doc.setFillColor(99, 60, 180);
  doc.rect(0, 0, W, 80, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('Velox', W / 2, 35, { align: 'center' });
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text("Pakistan's Smartest Wallet", W / 2, 52, { align: 'center' });
  doc.text('Transaction Receipt', W / 2, 68, { align: 'center' });

  // Success icon area
  doc.setTextColor(34, 160, 107);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('Transaction Successful', W / 2, 110, { align: 'center' });

  // Amount
  doc.setFontSize(28);
  doc.setTextColor(99, 60, 180);
  doc.text(amt, W / 2, 148, { align: 'center' });

  // Divider
  doc.setDrawColor(220, 220, 220);
  doc.line(40, 162, W - 40, 162);

  // Details table
  const rows = [
    ['Account Name', name],
    ['Description', msg],
    ['Reference No.', ref],
    ['Date & Time', date],
    ['Status', 'Completed'],
  ];

  doc.setFontSize(10);
  let y = 185;
  rows.forEach(([label, value]) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(130, 130, 130);
    doc.text(label, 50, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 30, 30);
    doc.text(String(value), W - 50, y, { align: 'right', maxWidth: 200 });
    y += 28;
  });

  // Divider
  doc.setDrawColor(220, 220, 220);
  doc.line(40, y + 5, W - 40, y + 5);

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(160, 160, 160);
  doc.text('This is a system-generated receipt and does not require a signature.', W / 2, y + 25, { align: 'center' });
  doc.text('For support: support@velox.pk  |  0800-00835', W / 2, y + 40, { align: 'center' });

  doc.save('Velox-Receipt-' + ref + '.pdf');
  showToast('📄 Receipt downloaded!');
}


export function filterTxn(type, el) {
  el.closest('.history-filter').querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  document.querySelectorAll('#historyList .txn-item').forEach(item => {
    item.style.display = (type === 'all' || item.dataset.type === type) ? 'flex' : 'none';
  });
}

// Expose globally
window.appendKey                     = appendKey;
window.deleteKey                     = deleteKey;
window.selectContact                 = selectContact;
window.selectBank                    = selectBank;
window.selectBill                    = selectBill;
window.selectTopup                   = selectTopup;
window.validateVeloxAmount           = validateVeloxAmount;
window.validateVeloxRecipient        = validateVeloxRecipient;
window.executeVeloxTransfer          = executeVeloxTransfer;
window.validateIBFTAmount            = validateIBFTAmount;
window.executeIBFT                   = executeIBFT;
window.selectWalletProvider          = selectWalletProvider;
window.validateWalletAmount          = validateWalletAmount;
window.executeWalletTransfer         = executeWalletTransfer;
window.executeTopup                  = executeTopup;
window.fetchBill                     = fetchBill;
window.executeBill                   = executeBill;
window.completeTxn                   = completeTxn;
window.filterTxn                     = filterTxn;
window.addNotification               = addNotification;
window.downloadReceipt               = downloadReceipt;
window.loadTransactionsFromFirestore = loadTransactionsFromFirestore;