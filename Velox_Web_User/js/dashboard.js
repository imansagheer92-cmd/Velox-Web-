// ══════════════════════════════════════
// DASHBOARD — balance, greeting,
//   date/time, 3-card management
// ══════════════════════════════════════

import { state }                            from './state.js';
import { openModal, showToast }             from './navigation.js';
import {
  doc, getDoc, setDoc, updateDoc
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

function uid() { return window.auth?.currentUser?.uid; }

// ── Helpers ───────────────────────────────────────────
function rand4() { return Math.floor(1000 + Math.random() * 9000); }
function randCvv() { return Math.floor(100 + Math.random() * 900); }
function expiryDate(yearsFromNow) {
  const d = new Date();
  d.setFullYear(d.getFullYear() + yearsFromNow);
  return String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getFullYear()).slice(-2);
}

// ── Generate cards once per user ──────────────────────
function generateCards(firstName, lastName) {
  const name = (firstName + ' ' + lastName).toUpperCase();
  return {
    mastercard: {
      number: `5412  ${rand4()}  ${rand4()}  ${rand4()}`,
      cvv:    String(randCvv()),
      expiry: expiryDate(4),
      name,
      status: 'active'
    },
    paypak: {
      number: `9200  ${rand4()}  ${rand4()}  ${rand4()}`,
      cvv:    String(randCvv()),
      expiry: expiryDate(3),
      name,
      status: 'active'
    },
    virtual: {
      number: `4756  ${rand4()}  ${rand4()}  ${rand4()}`,
      cvv:    String(randCvv()),
      expiry: expiryDate(2),
      name,
      status: 'active'
    }
  };
}

// ── Load or create cards from Firestore ───────────────
export async function loadCardsFromFirestore() {
  if (!uid()) return;
  try {
    const ref  = doc(window.db, 'users', uid(), 'meta', 'cards');
    const snap = await getDoc(ref);

    let cards;
    if (snap.exists()) {
      cards = snap.data();
    } else {
      // First time — generate and save
      cards = generateCards(state.user.firstName, state.user.lastName);
      await setDoc(ref, cards);
    }

    state.cards = cards;
    populateCardUI(cards);
  } catch (err) { console.error('Failed to load cards:', err); }
}

function populateCardUI(cards) {
  const fn = state.user.firstName || '';
  const ln = state.user.lastName  || '';
  const name = (fn + ' ' + ln).toUpperCase();

  // Mastercard
  const mc = cards.mastercard;
  document.getElementById('mc-number').textContent = maskNumber(mc.number, mc.status, false);
  document.getElementById('mc-name').textContent   = name;
  document.getElementById('mc-expiry').textContent = mc.expiry;
  document.getElementById('mc-cvv-val')?.setAttribute('data-val', mc.cvv);
  setStatusLabel('mc-status-label', mc.status);

  // PayPak
  const pp = cards.paypak;
  document.getElementById('pp-number').textContent = maskNumber(pp.number, pp.status, false);
  document.getElementById('pp-name').textContent   = name;
  document.getElementById('pp-expiry').textContent = pp.expiry;
  document.getElementById('pp-cvv-val')?.setAttribute('data-val', pp.cvv);
  setStatusLabel('pp-status-label', pp.status);

  // Virtual
  const vc = cards.virtual;
  document.getElementById('vc-number').textContent = maskNumber(vc.number, vc.status, true);
  document.getElementById('vc-name').textContent   = name;
  document.getElementById('vc-expiry').textContent = vc.expiry;
  document.getElementById('vc-cvv-val')?.setAttribute('data-val', vc.cvv);
  setStatusLabel('vc-status-label', vc.status);
}

function maskNumber(number, status, isVirtual) {
  if (status === 'blocked') return number.replace(/\d{4}(?=\s)/g, '••••');
  if (isVirtual) return number; // Virtual card shows full number
  // Physical cards: show first 4 and last 4 only
  const parts = number.split('  ');
  return parts[0] + '  ••••  ••••  ' + parts[3];
}

function setStatusLabel(elId, status) {
  const el = document.getElementById(elId);
  if (!el) return;
  const map = {
    active:  { text: '● Active',  color: '#22a06b' },
    frozen:  { text: '❄️ Frozen',  color: '#5b9bd5' },
    blocked: { text: '🚫 Blocked', color: 'var(--danger)' }
  };
  const s = map[status] || map.active;
  el.textContent = s.text;
  el.style.color = s.color;
}

// ── Card tab switching ────────────────────────────────
export function switchCard(type, btn) {
  ['mastercard','paypak','virtual'].forEach(t => {
    document.getElementById('card-' + t).style.display = t === type ? 'block' : 'none';
  });
  document.querySelectorAll('.card-tab').forEach(b => {
    b.style.borderColor = 'var(--border)';
    b.style.background  = 'var(--surface)';
    b.style.color       = 'var(--text-muted)';
  });
  btn.style.borderColor = 'var(--accent)';
  btn.style.background  = 'var(--accent-glow)';
  btn.style.color       = 'var(--accent)';
}

// ── CVV reveal ────────────────────────────────────────
export function toggleCvv(elId, dataId) {
  const el  = document.getElementById(elId);
  const key = elId.replace('-cvv', '');
  const cards = state.cards;
  if (!cards) return;
  const cardKey = key === 'mc' ? 'mastercard' : key === 'pp' ? 'paypak' : 'virtual';
  el.textContent = el.textContent === '•••' ? cards[cardKey].cvv : '•••';
}

// ── Freeze / unfreeze card ────────────────────────────
export async function toggleFreezeCard(cardKey) {
  if (!state.cards) return;
  const card    = state.cards[cardKey];
  if (card.status === 'blocked') { showToast('❌ Blocked cards cannot be frozen'); return; }
  const newStatus = card.status === 'frozen' ? 'active' : 'frozen';
  const prefix    = { mastercard: 'mc', paypak: 'pp', virtual: 'vc' }[cardKey];

  try {
    await updateDoc(doc(window.db, 'users', uid(), 'meta', 'cards'), {
      [cardKey + '.status']: newStatus
    });
    state.cards[cardKey].status = newStatus;
    setStatusLabel(prefix + '-status-label', newStatus);
    showToast(newStatus === 'frozen' ? '❄️ Card frozen successfully' : '✅ Card unfrozen');
  } catch (err) { showToast('❌ Failed: ' + err.code); }
}

// ── Block card ────────────────────────────────────────
export async function blockCard(cardKey) {
  if (!state.cards) return;
  if (state.cards[cardKey].status === 'blocked') { showToast('Card is already blocked'); return; }
  if (!confirm('Block this card permanently? You will need to contact support to unblock.')) return;
  const prefix = { mastercard: 'mc', paypak: 'pp', virtual: 'vc' }[cardKey];

  try {
    await updateDoc(doc(window.db, 'users', uid(), 'meta', 'cards'), {
      [cardKey + '.status']: 'blocked'
    });
    state.cards[cardKey].status = 'blocked';
    setStatusLabel(prefix + '-status-label', 'blocked');
    showToast('🚫 Card blocked. Contact support to unblock.');
  } catch (err) { showToast('❌ Failed: ' + err.code); }
}

// ── Open cards modal ──────────────────────────────────
export function openVirtualCard() {
  if (state.cards) populateCardUI(state.cards);
  openModal('virtualCardModal');
}

// ── Dashboard UI ──────────────────────────────────────
export function updateDashboard() {
  const fn = state.user.firstName || '';
  const ln = state.user.lastName  || '';
  document.getElementById('dashName').textContent        = fn;
  document.getElementById('profileName').textContent     = fn + ' ' + ln;
  document.getElementById('profileAvatar').textContent   = fn[0]?.toUpperCase() + ln[0]?.toUpperCase() || 'VX';
  if (state.user.phone) document.getElementById('profilePhone').textContent = state.user.phone;
  updateBalance();
}

export function updateBalance() {
  const formatted = 'PKR ' + state.balance.toLocaleString('en-PK', { minimumFractionDigits: 2 });
  document.getElementById('balanceDisplay').textContent = formatted;
}

export function updateDateTime() {
  const now    = new Date();
  const days   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const h      = now.getHours();
  const m      = String(now.getMinutes()).padStart(2, '0');
  const ampm   = h >= 12 ? 'PM' : 'AM';
  const h12    = h % 12 || 12;
  const greeting = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const el = document.getElementById('dashDateTime');
  const gr = document.getElementById('dashGreeting');
  const nm = document.getElementById('dashName');
  if (el) el.textContent = `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()} · ${h12}:${m} ${ampm}`;
  if (gr && nm) gr.innerHTML = `${greeting}, <span id="dashName">${nm.textContent}</span> 👋`;
}

export function goToDashboard() {
  updateDashboard();
  window.showScreen('dashboard');
}

// Expose globally
window.updateDashboard   = updateDashboard;
window.openVirtualCard   = openVirtualCard;
window.goToDashboard     = goToDashboard;
window.switchCard        = switchCard;
window.toggleCvv         = toggleCvv;
window.toggleFreezeCard  = toggleFreezeCard;
window.blockCard         = blockCard;
