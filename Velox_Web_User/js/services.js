// ══════════════════════════════════════
// SERVICES — loans, savings vault,
//   insurance, DTH, donations, SwiftShop
// ══════════════════════════════════════

import { state, savingsState }              from './state.js';
import { openModal, closeModal, showToast } from './navigation.js';
import { updateBalance }                    from './dashboard.js';
import { addTxnToHistory }                  from './transactions.js';
import {
  doc, updateDoc, addDoc, getDoc, setDoc, collection
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

// ── Firestore helpers ─────────────────────────────────
function uid() { return window.auth?.currentUser?.uid; }

async function syncBalance() {
  if (!uid()) return;
  await updateDoc(doc(window.db, 'users', uid()), { balance: state.balance });
}

async function saveServiceRecord(subcollection, data) {
  if (!uid()) return;
  await addDoc(collection(window.db, 'users', uid(), subcollection), {
    ...data,
    createdAt: new Date().toISOString()
  });
}

// ── Load savings from Firestore on login ──────────────
export async function loadSavingsFromFirestore() {
  if (!uid()) return;
  try {
    const snap = await getDoc(doc(window.db, 'users', uid(), 'meta', 'savings'));
    if (snap.exists()) {
      const d = snap.data();
      savingsState.balance  = d.balance  || 0;
      savingsState.profit   = d.profit   || 0;
      savingsState.autoSave = d.autoSave || false;
    }
    updateSavingsDisplay();
  } catch (err) { console.error('Failed to load savings:', err); }
}

async function syncSavings() {
  if (!uid()) return;
  await setDoc(doc(window.db, 'users', uid(), 'meta', 'savings'), {
    balance:  savingsState.balance,
    profit:   savingsState.profit,
    autoSave: savingsState.autoSave,
    updatedAt: new Date().toISOString()
  });
}

// ── Nano loans ────────────────────────────────────────
export function calcLoanEMI() {
  const amt    = parseInt(document.getElementById('loanAmt').value || 0);
  const months = parseInt(document.getElementById('loanTenure').value || 3);
  const rate   = 0.025;
  if (!amt || amt < 1000) { document.getElementById('loanEMIBox').style.display = 'none'; return; }
  const emi   = Math.round((amt * rate * Math.pow(1 + rate, months)) / (Math.pow(1 + rate, months) - 1));
  const total = emi * months;
  document.getElementById('loanEMI').textContent   = 'PKR ' + emi.toLocaleString();
  document.getElementById('loanTotal').textContent = 'PKR ' + total.toLocaleString();
  document.getElementById('loanEMIBox').style.display = 'block';
}

export async function applyLoan() {
  const amt     = parseInt(document.getElementById('loanAmt').value || 0);
  const tenure  = parseInt(document.getElementById('loanTenure').value || 3);
  const purpose = document.getElementById('loanPurpose').value;
  if (!amt || amt < 1000) { showToast('⚠️ Enter amount (min PKR 1,000)'); return; }
  if (amt > 50000)        { showToast('⚠️ Max loan amount is PKR 50,000'); return; }
  if (!purpose)           { showToast('⚠️ Select loan purpose'); return; }

  const btn = document.querySelector('#loanModal .btn-primary');
  btn.textContent = 'Processing...'; btn.disabled = true;

  try {
    const ref = 'VX-LOAN-' + Math.floor(10000 + Math.random() * 90000);
    const rate = 0.025;
    const emi  = Math.round((amt * rate * Math.pow(1 + rate, tenure)) / (Math.pow(1 + rate, tenure) - 1));

    state.balance += amt;

    await Promise.all([
      syncBalance(),
      saveServiceRecord('loans', {
        ref, amount: amt, tenure, purpose,
        emi, totalPayable: emi * tenure,
        status: 'active', disbursedAt: new Date().toISOString()
      }),
      addDoc(collection(window.db, 'users', uid(), 'transactions'), {
        type: 'loan', label: 'Nano Loan Disbursed', icon: '🏷️',
        amount: amt, isCredit: true, ref,
        createdAt: new Date().toISOString()
      })
    ]);

    updateBalance();
    addTxnToHistory('add', amt, ref);
    closeModal('loanModal');
    showToast('✅ Loan of PKR ' + amt.toLocaleString() + ' approved & credited!');
  } catch (err) {
    showToast('❌ Failed to process loan: ' + err.code);
  } finally {
    btn.textContent = 'Apply for Loan →'; btn.disabled = false;
  }
}

// ── Savings vault ─────────────────────────────────────
export function updateSavingsDisplay() {
  const balEl = document.getElementById('savingsBalance');
  const prfEl = document.getElementById('savingsProfit');
  if (balEl) balEl.textContent = 'PKR ' + savingsState.balance.toLocaleString();
  if (prfEl) prfEl.textContent = 'PKR ' + savingsState.profit.toLocaleString();
}

export function toggleAutoSave(cb) {
  savingsState.autoSave = cb.checked;
  document.getElementById('autoSaveSlider').style.background = cb.checked ? 'var(--accent)' : 'var(--border)';
  document.getElementById('autoSaveKnob').style.transform    = cb.checked ? 'translateX(20px)' : 'none';
  syncSavings().catch(console.error);
  showToast(cb.checked ? '✅ Auto-save enabled (5% of credits)' : 'Auto-save disabled');
}

export async function executeSaveDeposit() {
  const amt = parseInt(document.getElementById('saveDepositAmt').value || 0);
  if (!amt || amt < 100)   { showToast('⚠️ Minimum deposit is PKR 100'); return; }
  if (amt > state.balance) { showToast('❌ Insufficient wallet balance'); return; }

  state.balance        -= amt;
  savingsState.balance += amt;
  savingsState.profit   = Math.round(savingsState.balance * 0.08 / 12);

  try {
    await Promise.all([syncBalance(), syncSavings()]);
    updateBalance(); updateSavingsDisplay();
    document.getElementById('saveDepositAmt').value = '';
    showToast('💰 PKR ' + amt.toLocaleString() + ' moved to Savings Vault!');
  } catch (err) {
    // Rollback
    state.balance        += amt;
    savingsState.balance -= amt;
    showToast('❌ Failed to save: ' + err.code);
  }
}

export async function executeSaveWithdraw() {
  if (!savingsState.balance) { showToast('⚠️ No savings to withdraw'); return; }
  const amt    = savingsState.balance;
  const profit = savingsState.profit;

  state.balance        += amt + profit;
  savingsState.balance  = 0;
  savingsState.profit   = 0;

  try {
    await Promise.all([syncBalance(), syncSavings()]);
    updateBalance(); updateSavingsDisplay();
    showToast('✅ PKR ' + (amt + profit).toLocaleString() + ' withdrawn to wallet!');
  } catch (err) {
    state.balance        -= amt + profit;
    savingsState.balance  = amt;
    savingsState.profit   = profit;
    showToast('❌ Failed to withdraw: ' + err.code);
  }
}

// ── Insurance ─────────────────────────────────────────
let selectedInsurance = null;

export function selectInsurancePlan(el) {
  document.querySelectorAll('.ins-plan').forEach(p => p.style.borderColor = 'var(--border)');
  el.style.borderColor = 'var(--accent)';
  selectedInsurance = {
    plan:    el.dataset.plan,
    premium: parseInt(el.dataset.premium),
    name:    el.querySelector('[style*="font-weight:700"]').textContent.trim()
  };
  document.getElementById('insSelectedName').textContent    = selectedInsurance.name;
  document.getElementById('insSelectedPremium').textContent = 'PKR ' + selectedInsurance.premium + '/mo';
  document.getElementById('insSelectedBox').style.display   = 'block';
}

export async function executeInsurance() {
  if (!selectedInsurance)                        { showToast('⚠️ Select a plan first'); return; }
  if (selectedInsurance.premium > state.balance) { showToast('❌ Insufficient balance'); return; }

  const btn = document.querySelector('#insuranceModal .btn-primary');
  btn.textContent = 'Activating...'; btn.disabled = true;

  try {
    state.balance -= selectedInsurance.premium;
    const ref = 'VX-INS-' + Math.floor(10000 + Math.random() * 90000);

    await Promise.all([
      syncBalance(),
      saveServiceRecord('insurance', {
        ref,
        plan:    selectedInsurance.plan,
        name:    selectedInsurance.name,
        premium: selectedInsurance.premium,
        status:  'active',
        nextDue: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      }),
      addDoc(collection(window.db, 'users', uid(), 'transactions'), {
        type: 'bill', label: selectedInsurance.name + ' Premium', icon: '🛡️',
        amount: selectedInsurance.premium, isCredit: false, ref,
        createdAt: new Date().toISOString()
      })
    ]);

    updateBalance();
    addTxnToHistory('bill', selectedInsurance.premium, ref);
    closeModal('insuranceModal');
    showToast('🛡️ ' + selectedInsurance.name + ' activated! PKR ' + selectedInsurance.premium + '/mo');
  } catch (err) {
    state.balance += selectedInsurance.premium;
    showToast('❌ Failed to activate insurance: ' + err.code);
  } finally {
    btn.textContent = 'Subscribe Now →'; btn.disabled = false;
  }
}

// ── DTH / Cable ───────────────────────────────────────
export function executeDTH() {
  const provider = document.getElementById('dthProvider').value;
  const subId    = document.getElementById('dthSubId').value.trim();
  const pkg      = document.getElementById('dthPackage').value;
  if (!provider) { showToast('⚠️ Select a provider'); return; }
  if (!subId)    { showToast('⚠️ Enter Subscriber ID'); return; }
  if (!pkg)      { showToast('⚠️ Select a package'); return; }
  const prices = { basic: 500, standard: 900, premium: 1500, ultra: 2200 };
  const amt    = prices[pkg] || 500;
  if (amt > state.balance) { showToast('❌ Insufficient balance'); return; }

  // Store extra details for completeTxn to save
  state.pendingAction  = 'bill';
  state.pendingAmount  = amt;
  state.pendingMsg     = provider + ' subscription renewed!';
  state.pendingDetails = { provider, subId, pkg, channel: 'DTH/Cable' };
  closeModal('dthModal');
  openModal('pinConfirmModal');
}

// ── Donations ─────────────────────────────────────────
export function executeDonate() {
  const org   = document.getElementById('donateOrg').value;
  const amt   = parseInt(document.getElementById('donateAmt').value || 0);
  const cause = document.getElementById('donateCause').value;
  if (!org)             { showToast('⚠️ Select an organization'); return; }
  if (!amt || amt < 10) { showToast('⚠️ Enter a valid donation amount'); return; }
  if (!cause)           { showToast('⚠️ Select a cause'); return; }
  if (amt > state.balance) { showToast('❌ Insufficient balance'); return; }

  state.pendingAction  = 'donate';
  state.pendingAmount  = amt;
  state.pendingMsg     = 'Donation to ' + org + ' sent. JazakAllah Khair! 🤲';
  state.pendingDetails = { org, cause, channel: 'Donation' };
  closeModal('donationModal');
  openModal('pinConfirmModal');
}

// ── SwiftShop ─────────────────────────────────────────
let shopStore = null;

export function selectShopStore(el, name, cbPct) {
  document.querySelectorAll('.shop-store').forEach(s => s.style.borderColor = 'var(--border)');
  el.style.borderColor = 'var(--accent)';
  shopStore = { name, cbPct: parseInt(cbPct) };
  document.getElementById('shopStoreName').textContent    = '💳 Pay at ' + name;
  document.getElementById('shopStoreBox').style.display   = 'block';
  document.getElementById('shopPayBtn').style.display     = 'block';
  document.getElementById('shopAmt').value                = '';
  document.getElementById('shopEarnCashback').textContent = 'PKR 0';
}

export function calcShopCashback() {
  const amt = parseInt(document.getElementById('shopAmt').value || 0);
  if (!shopStore || !amt) return;
  document.getElementById('shopEarnCashback').textContent =
    'PKR ' + Math.round(amt * shopStore.cbPct / 100).toLocaleString();
}

export async function executeShopPay() {
  const amt = parseInt(document.getElementById('shopAmt').value || 0);
  if (!amt || amt < 1)     { showToast('⚠️ Enter payment amount'); return; }
  if (amt > state.balance) { showToast('❌ Insufficient balance'); return; }

  const cb  = Math.round(amt * shopStore.cbPct / 100);
  const ref = 'VX-SHOP-' + Math.floor(10000 + Math.random() * 90000);

  state.balance = state.balance - amt + cb;

  try {
    await Promise.all([
      syncBalance(),
      saveServiceRecord('shop_payments', {
        ref, store: shopStore.name, amount: amt,
        cashback: cb, cashbackPct: shopStore.cbPct
      }),
      addDoc(collection(window.db, 'users', uid(), 'transactions'), {
        type: 'bill', label: 'SwiftShop · ' + shopStore.name, icon: '🛍️',
        amount: amt, isCredit: false, ref,
        createdAt: new Date().toISOString()
      })
    ]);

    const prev = parseInt(document.getElementById('shopCashback').textContent.replace(/\D/g, '')) || 0;
    document.getElementById('shopCashback').textContent = 'PKR ' + (prev + cb).toLocaleString();
    updateBalance();
    addTxnToHistory('bill', amt, ref);
    closeModal('shopModal');
    showToast('✅ Paid PKR ' + amt.toLocaleString() + ' at ' + shopStore.name + ' · PKR ' + cb + ' cashback!');
  } catch (err) {
    state.balance = state.balance + amt - cb;
    showToast('❌ Payment failed: ' + err.code);
  }
}

// Expose globally
window.calcLoanEMI         = calcLoanEMI;
window.applyLoan           = applyLoan;
window.updateSavingsDisplay= updateSavingsDisplay;
window.toggleAutoSave      = toggleAutoSave;
window.executeSaveDeposit  = executeSaveDeposit;
window.executeSaveWithdraw = executeSaveWithdraw;
window.selectInsurancePlan = selectInsurancePlan;
window.executeInsurance    = executeInsurance;
window.executeDTH          = executeDTH;
window.executeDonate       = executeDonate;
window.selectShopStore     = selectShopStore;
window.calcShopCashback    = calcShopCashback;
window.executeShopPay      = executeShopPay;
window.loadSavingsFromFirestore = loadSavingsFromFirestore;
