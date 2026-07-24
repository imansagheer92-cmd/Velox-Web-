// ══════════════════════════════════════
// APP — initializer, runs on page load
// ══════════════════════════════════════

import { initModalBackdrops }   from './navigation.js';
import { updateDateTime }       from './dashboard.js';
import { updateSavingsDisplay, loadSavingsFromFirestore } from './services.js';
import { loadProfileFromFirestore } from './profile.js';
import { loadCardsFromFirestore }   from './dashboard.js';
import { state }                from './state.js';
import { updateDashboard }      from './dashboard.js';
import { checkStripeReturn }    from './stripe.js';
import { onAuthStateChanged }   from "https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js";
import { doc, getDoc }          from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";
import { loadTransactionsFromFirestore } from './transactions.js';

// DOMContentLoaded has already fired by the time bootstrap loads this
// module, so we run directly instead of waiting for the event.

document.getElementById('dashAccNum').textContent = Math.floor(10000 + Math.random() * 90000);

updateDateTime();
setInterval(updateDateTime, 30000);

updateSavingsDisplay();
initModalBackdrops();

// Sync dark mode toggle UI
if (localStorage.getItem('velox-theme') === 'dark') {
  const icon   = document.getElementById('darkModeIcon');
  const label  = document.getElementById('darkModeLabel');
  const slider = document.getElementById('darkModeSlider');
  const knob   = document.getElementById('darkModeKnob');
  if (icon)   icon.textContent        = '☀️';
  if (label)  label.textContent       = 'Switch to light theme';
  if (slider) slider.style.background = 'var(--accent)';
  if (knob)   knob.style.transform    = 'translateX(20px)';
}

document.getElementById('saveModal')?.addEventListener('click', function(e) {
  if (e.target === this) window.closeModal('saveModal');
});

onAuthStateChanged(window.auth, async (user) => {
  // Hide the loading overlay now that auth state is known
  const loader = document.getElementById('auth-loader');
  if (loader) loader.style.display = 'none';

  if (user && !window._isRegistering) {
    try {
      const snap = await getDoc(doc(window.db, 'users', user.uid));
      if (snap.exists()) {
        const data = snap.data();
        state.user.firstName = data.firstName;
        state.user.lastName  = data.lastName;
        state.user.phone     = data.phone;
        state.user.email     = data.email;
        state.user.pinHash   = data.pinHash ?? null;
        state.user.pinSalt   = data.pinSalt ?? null;
        state.user.pin       = null;
        state.balance        = data.balance ?? 0;
      }
      updateDashboard();
      window.showScreen('dashboard');
      loadTransactionsFromFirestore();
      loadSavingsFromFirestore();
      loadProfileFromFirestore();
      loadCardsFromFirestore();
      checkStripeReturn();
    } catch (err) {
      console.error('Session restore failed:', err);
      updateDashboard();
      window.showScreen('dashboard');
    }
  } else if (!user && !window._isRegistering) {
    window.showScreen('splash');
  }
});
