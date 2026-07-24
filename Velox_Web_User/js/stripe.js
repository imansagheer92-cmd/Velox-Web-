// ══════════════════════════════════════
// STRIPE — top-up via Payment Link
//   No backend / Cloud Function needed.
//   Uses Stripe's hosted checkout page.
// ══════════════════════════════════════

import { state }                 from './state.js';
import { closeModal, showToast } from './navigation.js';
import { updateBalance }         from './dashboard.js';
import { addTxnToHistory }       from './transactions.js';
import { doc, updateDoc, addDoc, collection } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

// ── Stripe Payment Links ──────────────────────────────
const TOPUP_LINKS = {
  500:   'https://buy.stripe.com/test_7sY3cxaW04UEeJH5yh8so00',
  1000:  'https://buy.stripe.com/test_5kQ7sNaW05YIatr4ud8so01',
  2000:  'https://buy.stripe.com/test_28EcN77JOcn60SR7Gp8so02',
  5000:  'https://buy.stripe.com/test_cNi7sNc04bj29pn9Ox8so03',
  10000: 'https://buy.stripe.com/test_28E4gB6FKevegRPaSB8so04',
};

// ── Credit wallet after successful Stripe payment ─────
async function creditWallet(amount) {
  const user = window.auth?.currentUser;
  if (!user) return;

  state.balance += amount;
  const ref = 'VX-STR-' + Date.now().toString(36).toUpperCase();

  try {
    await Promise.all([
      updateDoc(doc(window.db, 'users', user.uid), { balance: state.balance }),
      addDoc(collection(window.db, 'users', user.uid, 'transactions'), {
        type: 'add', label: 'Wallet Top-up (Card)', icon: '💳',
        amount, isCredit: true, ref,
        createdAt: new Date().toISOString()
      })
    ]);
    updateBalance();
    addTxnToHistory('add', amount, ref);
    showToast('✅ PKR ' + amount.toLocaleString() + ' added to your Velox wallet!');
  } catch (err) {
    console.error('Failed to credit wallet:', err);
    showToast('⚠️ Payment received but wallet not updated. Contact support.');
  }
}

// ── Called from app.js inside onAuthStateChanged ──────
// Handles both: returning from Stripe redirect, and
// pending top-up that was stored before the redirect
export async function checkStripeReturn() {
  const params = new URLSearchParams(window.location.search);

  // Case 1: returning directly from Stripe with ?topup=success&amount=X
  if (params.get('topup') === 'success') {
    const amount = parseInt(params.get('amount') || 0);
    // Clean URL immediately so refresh doesn't re-credit
    window.history.replaceState({}, '', window.location.pathname);
    localStorage.removeItem('velox_pending_topup');
    if (amount) await creditWallet(amount);
    return;
  }

  // Case 2: user was logged out during redirect, logged back in —
  // pick up the pending amount from localStorage
  const pending = parseInt(localStorage.getItem('velox_pending_topup') || 0);
  if (pending) {
    localStorage.removeItem('velox_pending_topup');
    await creditWallet(pending);
  }
}

// ── Open Stripe Payment Link for selected amount ──────
export function openStripeTopup() {
  const selected = document.querySelector('.topup-amt-btn.selected');
  const custom   = parseInt(document.getElementById('stripeCustomAmt').value || 0);
  const amount   = selected ? parseInt(selected.dataset.amount) : custom;

  if (!amount || amount < 100)  { showToast('⚠️ Minimum top-up is PKR 100'); return; }
  if (amount > 50000)           { showToast('❌ Maximum top-up is PKR 50,000'); return; }

  const link = TOPUP_LINKS[amount];
  if (!link || link.includes('REPLACE')) {
    showToast('⚠️ Payment link not set up yet.');
    return;
  }

  // Store amount before leaving — survives redirect + re-login
  localStorage.setItem('velox_pending_topup', amount);

  const uid = window.auth?.currentUser?.uid || '';
  closeModal('stripeTopupModal');
  window.location.href = link + '?client_reference_id=' + uid;
}

// ── Preset amount button selection ───────────────────
export function selectTopupAmount(el) {
  document.querySelectorAll('.topup-amt-btn').forEach(b => {
    b.style.borderColor = 'var(--border)';
    b.style.background  = 'var(--surface)';
    b.style.color       = 'var(--text)';
  });
  el.style.borderColor = 'var(--accent)';
  el.style.background  = 'var(--accent-glow)';
  el.style.color       = 'var(--accent)';
  // Populate the amount input with the selected value
  const amount = el.dataset.amount;
  const input  = document.getElementById('stripeCustomAmt');
  if (amount && amount !== '0') {
    input.value       = amount;
    input.placeholder = 'PKR ' + parseInt(amount).toLocaleString();
  } else {
    input.value = '';
    input.focus();
  }
}

window.openStripeTopup   = openStripeTopup;
window.selectTopupAmount = selectTopupAmount;
window.checkStripeReturn = checkStripeReturn;
