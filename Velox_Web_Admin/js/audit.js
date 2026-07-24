// ══════════════════════════════════════
// AUDIT — append-only audit log writer
// ══════════════════════════════════════

import {
  addDoc, collection
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

export async function writeAuditLog({ action, targetCollection, targetDocId, before, after }) {
  const user = window.auth?.currentUser;
  if (!user) return;
  await addDoc(collection(window.db, 'admin_audit_logs'), {
    adminUid:         user.uid,
    action,
    targetCollection,
    targetDocId:      targetDocId || '',
    before:           before || {},
    after:            after  || {},
    timestamp:        new Date().toISOString()
  });
}
