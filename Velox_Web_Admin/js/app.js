// ══════════════════════════════════════
// APP — auth state listener, session restore
// ══════════════════════════════════════

import { state }                          from './state.js';
import { showSection, applyRoleToUI }     from './navigation.js';
import { checkAdminClaim, fetchAdminRole } from './auth.js';
import { onAuthStateChanged }             from "https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js";

// Import all feature modules so their window.* exports are registered
import './dashboard.js';
import './users.js';
import './transactions.js';
import './loans.js';
import './insurance.js';
import './savings.js';
import './auditlog.js';

onAuthStateChanged(window.auth, async (user) => {
  const loader = document.getElementById('auth-loader');

  if (user) {
    try {
      // Force token refresh so custom claims are always current
      await user.getIdToken(true);
      const isAdmin = await checkAdminClaim(user);
      if (!isAdmin) {
        await import("https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js")
          .then(({ signOut }) => signOut(window.auth));
        if (loader) loader.style.display = 'none';
        document.getElementById('login').style.display     = 'flex';
        document.getElementById('app-shell').style.display = 'none';
        document.getElementById('loginError').textContent  = 'Unauthorised access.';
        document.getElementById('loginError').classList.add('show');
        return;
      }

      const role = await fetchAdminRole(user.uid);
      state.adminUser.uid   = user.uid;
      state.adminUser.email = user.email;
      state.adminUser.role  = role;

      applyRoleToUI(role);

      const emailEl = document.getElementById('sidebarEmail');
      if (emailEl) emailEl.textContent = user.email;

      document.getElementById('app-shell').style.display = 'grid';
      document.getElementById('login').style.display     = 'none';

      showSection('dashboard');
      window.loadDashboard?.();

    } catch (err) {
      console.error('Session restore failed:', err);
      document.getElementById('login').style.display     = 'flex';
      document.getElementById('app-shell').style.display = 'none';
    }
  } else {
    document.getElementById('login').style.display     = 'flex';
    document.getElementById('app-shell').style.display = 'none';
  }

  if (loader) loader.style.display = 'none';
});
