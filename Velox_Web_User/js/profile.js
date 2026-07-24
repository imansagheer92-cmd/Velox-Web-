// ══════════════════════════════════════
// PROFILE — personal info, change PIN,
//   linked banks, biometric, 2FA,
//   profile stats
// ══════════════════════════════════════

import { state }                            from './state.js';
import { openModal, closeModal, showToast } from './navigation.js';
import {
  doc, updateDoc, addDoc, deleteDoc,
  collection, getDocs, getDoc, setDoc
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

function uid() { return window.auth?.currentUser?.uid; }

// ── Load all profile data on login ────────────────────
export async function loadProfileFromFirestore() {
  if (!uid()) return;
  try {
    await Promise.all([
      loadLinkedBanks(),
      loadProfileSettings(),
      loadProfileStats()
    ]);
  } catch (err) { console.error('Failed to load profile:', err); }
}

// ── Profile stats (txn count, reward points) ──────────
export async function loadProfileStats() {
  try {
    const txnSnap = await getDocs(collection(window.db, 'users', uid(), 'transactions'));
    const count   = txnSnap.size;
    const points  = count * 18; // 18 pts per transaction

    const countEl  = document.querySelector('[data-stat="txn-count"]');
    const pointsEl = document.querySelector('[data-stat="reward-points"]');
    if (countEl)  countEl.textContent  = count;
    if (pointsEl) pointsEl.textContent = points.toLocaleString();
  } catch (err) { console.error('Failed to load stats:', err); }
}

// ── Personal info ─────────────────────────────────────
export function openPersonalInfo() {
  document.getElementById('piFirst').value = state.user.firstName || '';
  document.getElementById('piLast').value  = state.user.lastName  || '';
  document.getElementById('piEmail').value = state.user.email     || '';
  document.getElementById('piPhone').value = state.user.phone     || '';
  openModal('personalInfoModal');
}

export async function savePersonalInfo() {
  const f = document.getElementById('piFirst').value.trim();
  const l = document.getElementById('piLast').value.trim();
  if (!f || !l) { showToast('⚠️ Name fields cannot be empty'); return; }

  const btn = document.querySelector('#personalInfoModal .btn-primary');
  btn.textContent = 'Saving...'; btn.disabled = true;

  try {
    await updateDoc(doc(window.db, 'users', uid()), { firstName: f, lastName: l });
    state.user.firstName = f;
    state.user.lastName  = l;
    document.getElementById('profileName').textContent   = f + ' ' + l;
    document.getElementById('profileAvatar').textContent = (f[0] + l[0]).toUpperCase();
    closeModal('personalInfoModal');
    showToast('✅ Profile updated!');
  } catch (err) {
    showToast('❌ Failed to save: ' + err.code);
  } finally {
    btn.textContent = 'Save Changes ✓'; btn.disabled = false;
  }
}

// ── Change PIN ────────────────────────────────────────
export async function saveNewPin() {
  const cur = ['cpCur1','cpCur2','cpCur3','cpCur4'].map(id => document.getElementById(id).value).join('');
  const np  = ['cpNew1','cpNew2','cpNew3','cpNew4'].map(id => document.getElementById(id).value).join('');
  const cnf = ['cpCnf1','cpCnf2','cpCnf3','cpCnf4'].map(id => document.getElementById(id).value).join('');
  if (cur.length < 4) { showToast('⚠️ Enter current PIN'); return; }
  if (np.length < 4)  { showToast('⚠️ Enter new PIN'); return; }
  if (np !== cnf)     { showToast('❌ New PINs do not match'); return; }
  if (np === cur)     { showToast('⚠️ New PIN must differ from current'); return; }

  if (!state.user.pinHash) { showToast('⚠️ PIN not loaded yet. Please re-login.'); return; }

  // Verify current PIN against stored hash
  const encoder = new TextEncoder();
  const curData = encoder.encode(cur + (state.user.pinSalt || ''));
  const curBuf  = await crypto.subtle.digest('SHA-256', curData);
  const curHash = Array.from(new Uint8Array(curBuf))
    .map(b => b.toString(16).padStart(2, '0')).join('');

  if (curHash !== state.user.pinHash) {
    showToast('❌ Current PIN is incorrect');
    ['cpCur1','cpCur2','cpCur3','cpCur4'].forEach(id => { document.getElementById(id).value = ''; });
    document.getElementById('cpCur1').focus();
    return;
  }

  const btn = document.querySelector('#changePinModal .btn-primary');
  btn.textContent = 'Updating...'; btn.disabled = true;

  try {
    // Hash the new PIN with a fresh salt
    const newSalt = Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map(b => b.toString(16).padStart(2, '0')).join('');
    const newData = encoder.encode(np + newSalt);
    const newBuf  = await crypto.subtle.digest('SHA-256', newData);
    const newHash = Array.from(new Uint8Array(newBuf))
      .map(b => b.toString(16).padStart(2, '0')).join('');

    await updateDoc(doc(window.db, 'users', uid()), { pinHash: newHash, pinSalt: newSalt });
    state.user.pinHash = newHash;
    state.user.pinSalt = newSalt;
    state.user.pin     = null;

    ['cpCur1','cpCur2','cpCur3','cpCur4','cpNew1','cpNew2','cpNew3','cpNew4','cpCnf1','cpCnf2','cpCnf3','cpCnf4']
      .forEach(id => document.getElementById(id).value = '');
    closeModal('changePinModal');
    showToast('✅ Transaction PIN changed successfully!');
  } catch (err) {
    showToast('❌ Failed to update PIN: ' + err.code);
  } finally {
    btn.textContent = 'Update PIN →'; btn.disabled = false;
  }
}

// ── Linked banks ──────────────────────────────────────
async function loadLinkedBanks() {
  const list = document.getElementById('linkedBankList');
  if (!list) return;

  // Clear everything — no hardcoded entries
  list.innerHTML = '<p id="noBanksMsg" style="color:var(--text-muted);font-size:.85rem;padding:.5rem 0;">No linked banks yet.</p>';

  try {
    const snap = await getDocs(collection(window.db, 'users', uid(), 'linked_banks'));
    if (!snap.empty) {
      list.innerHTML = ''; // remove the placeholder
      snap.forEach(docSnap => {
        const d = docSnap.data();
        list.insertAdjacentHTML('beforeend', buildBankHTML(docSnap.id, d.bank, d.title, d.iban));
      });
    }
  } catch (err) { console.error('Failed to load banks:', err); }
}

function buildBankHTML(id, bank, title, iban) {
  return `<div data-bank-id="${id}" style="background:var(--surface);border:1.5px solid var(--border);border-radius:14px;padding:1rem;display:flex;align-items:center;gap:1rem;margin-bottom:.6rem;">
    <div style="background:var(--surface2);border-radius:10px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;font-weight:800;color:var(--accent);font-size:.72rem;">${bank.split(' ')[0].slice(0,5)}</div>
    <div style="flex:1;"><div style="font-weight:600;font-size:.9rem;">${bank}</div><div style="font-size:.78rem;color:var(--text-muted);">${title} · ••••${iban.slice(-4)}</div></div>
    <span onclick="removeLinkedBank('${id}',this)" style="color:var(--danger);font-size:.75rem;font-weight:600;cursor:pointer;">Remove</span>
  </div>`;
}

export async function addLinkedBank() {
  const bank  = document.getElementById('newBankName').value;
  const iban  = document.getElementById('newBankIban').value.trim();
  const title = document.getElementById('newBankTitle').value.trim();
  if (!bank)  { showToast('⚠️ Select a bank'); return; }
  if (!iban)  { showToast('⚠️ Enter IBAN / account number'); return; }
  if (!title) { showToast('⚠️ Enter account title'); return; }

  const btn = document.querySelector('#linkedBanksModal .btn-primary');
  btn.textContent = 'Linking...'; btn.disabled = true;

  try {
    const docRef = await addDoc(collection(window.db, 'users', uid(), 'linked_banks'), {
      bank, iban, title, linkedAt: new Date().toISOString()
    });
    const placeholder = document.getElementById('noBanksMsg');
    if (placeholder) placeholder.remove();
    document.getElementById('linkedBankList')
      .insertAdjacentHTML('beforeend', buildBankHTML(docRef.id, bank, title, iban));
    document.getElementById('newBankName').value  = '';
    document.getElementById('newBankIban').value  = '';
    document.getElementById('newBankTitle').value = '';
    showToast('🏦 ' + bank + ' linked successfully!');
  } catch (err) {
    showToast('❌ Failed to link bank: ' + err.code);
  } finally {
    btn.textContent = 'Link Bank Account →'; btn.disabled = false;
  }
}

export async function removeLinkedBank(id, el) {
  if (!confirm('Remove this bank account?')) return;
  try {
    await deleteDoc(doc(window.db, 'users', uid(), 'linked_banks', id));
    el.closest('[data-bank-id]').remove();
    showToast('Bank account removed.');
  } catch (err) {
    showToast('❌ Failed to remove: ' + err.code);
  }
}

// ── Profile settings (biometric, 2FA) ─────────────────
async function loadProfileSettings() {
  try {
    const snap = await getDoc(doc(window.db, 'users', uid(), 'meta', 'settings'));
    if (!snap.exists()) return;
    const d = snap.data();

    // Restore biometric toggles
    if (d.fingerprint !== undefined) {
      const cb = document.getElementById('fingerprintToggle');
      if (cb) {
        cb.checked = d.fingerprint;
        applyToggleStyle('fpSlider', 'fpKnob', d.fingerprint);
      }
    }
    if (d.faceId !== undefined) {
      const cb = document.getElementById('faceIdToggle');
      if (cb) {
        cb.checked = d.faceId;
        applyToggleStyle('fiSlider', 'fiKnob', d.faceId);
      }
    }

    // Restore 2FA state
    if (d.twoFA) {
      twoFAEnabled = true;
      selected2FA  = d.twoFAMethod || null;
      const btn = document.getElementById('twoFAEnableBtn');
      if (btn) {
        const methodLabel = selected2FA === 'sms' ? 'SMS OTP' : selected2FA === 'email' ? 'Email OTP' : 'Authenticator App';
        document.getElementById('twoFAIcon').textContent         = '🔐';
        document.getElementById('twoFAStatusTitle').textContent  = '2FA is Enabled';
        document.getElementById('twoFAStatusDesc').textContent   = 'Protected with ' + methodLabel;
        document.getElementById('twoFAStatus').style.borderColor = 'var(--accent)';
        if (selected2FA) {
          document.getElementById('twoFA_' + selected2FA).style.borderColor = 'var(--accent)';
          document.getElementById('check_' + selected2FA).style.display     = 'inline';
        }
        btn.textContent = 'Disable 2FA'; btn.className = 'btn-outline';
        btn.style.borderColor = 'var(--danger)'; btn.style.color = 'var(--danger)';
      }
    }
  } catch (err) { console.error('Failed to load settings:', err); }
}

async function saveProfileSettings(patch) {
  if (!uid()) return;
  await setDoc(doc(window.db, 'users', uid(), 'meta', 'settings'), patch, { merge: true });
}

function applyToggleStyle(sliderId, knobId, on) {
  const slider = document.getElementById(sliderId);
  const knob   = document.getElementById(knobId);
  if (slider) slider.style.background = on ? 'var(--accent)' : 'var(--border)';
  if (knob)   knob.style.transform    = on ? 'translateX(20px)' : 'none';
}

// ── Biometric ─────────────────────────────────────────
export function saveBiometricPref(type, cb) {
  applyToggleStyle(
    type === 'fingerprint' ? 'fpSlider' : 'fiSlider',
    type === 'fingerprint' ? 'fpKnob'   : 'fiKnob',
    cb.checked
  );
  const patch = type === 'fingerprint' ? { fingerprint: cb.checked } : { faceId: cb.checked };
  saveProfileSettings(patch).catch(err => showToast('❌ Failed to save: ' + err.code));
  const label = type === 'fingerprint' ? 'Fingerprint' : 'Face ID';
  showToast(cb.checked ? `✅ ${label} enabled` : `${label} disabled`);
}

// ── Two-factor auth ───────────────────────────────────
let twoFAEnabled = false, selected2FA = null;

export function select2FAMethod(method) {
  ['sms','email','app'].forEach(m => {
    document.getElementById('twoFA_' + m).style.borderColor = 'var(--border)';
    document.getElementById('check_' + m).style.display     = 'none';
  });
  document.getElementById('twoFA_' + method).style.borderColor = 'var(--accent)';
  document.getElementById('check_' + method).style.display     = 'inline';
  selected2FA = method;
}

export async function toggle2FA() {
  const btn = document.getElementById('twoFAEnableBtn');
  if (!twoFAEnabled) {
    if (!selected2FA) { showToast('⚠️ Select a 2FA method first'); return; }
    twoFAEnabled = true;
    const methodLabel = selected2FA === 'sms' ? 'SMS OTP' : selected2FA === 'email' ? 'Email OTP' : 'Authenticator App';
    document.getElementById('twoFAIcon').textContent         = '🔐';
    document.getElementById('twoFAStatusTitle').textContent  = '2FA is Enabled';
    document.getElementById('twoFAStatusDesc').textContent   = 'Your account is protected with ' + methodLabel;
    document.getElementById('twoFAStatus').style.borderColor = 'var(--accent)';
    btn.textContent = 'Disable 2FA'; btn.className = 'btn-outline';
    btn.style.borderColor = 'var(--danger)'; btn.style.color = 'var(--danger)';
    await saveProfileSettings({ twoFA: true, twoFAMethod: selected2FA })
      .catch(err => showToast('❌ ' + err.code));
    showToast('🛡️ Two-factor authentication enabled!');
  } else {
    twoFAEnabled = false; selected2FA = null;
    ['sms','email','app'].forEach(m => {
      document.getElementById('twoFA_' + m).style.borderColor = 'var(--border)';
      document.getElementById('check_' + m).style.display     = 'none';
    });
    document.getElementById('twoFAIcon').textContent         = '🔓';
    document.getElementById('twoFAStatusTitle').textContent  = '2FA is Disabled';
    document.getElementById('twoFAStatusDesc').textContent   = 'Your account has basic protection only';
    document.getElementById('twoFAStatus').style.borderColor = 'var(--border)';
    btn.textContent = 'Enable 2FA →'; btn.className = 'btn-primary'; btn.removeAttribute('style');
    await saveProfileSettings({ twoFA: false, twoFAMethod: null })
      .catch(err => showToast('❌ ' + err.code));
    showToast('2FA has been disabled');
  }
}

// Expose globally
window.openPersonalInfo   = openPersonalInfo;
window.savePersonalInfo   = savePersonalInfo;
window.saveNewPin         = saveNewPin;
window.addLinkedBank      = addLinkedBank;
window.removeLinkedBank   = removeLinkedBank;
window.saveBiometricPref  = saveBiometricPref;
window.select2FAMethod    = select2FAMethod;
window.toggle2FA          = toggle2FA;
window.loadProfileFromFirestore = loadProfileFromFirestore;
window.loadProfileStats   = loadProfileStats;
