const { getApps, getApp, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

let rawFirebaseConfig = null;
try {
  rawFirebaseConfig = require('../firebase-applet-config.json');
} catch (err) {
  rawFirebaseConfig = null;
}

const firebaseWebConfig =
  rawFirebaseConfig &&
  rawFirebaseConfig.apiKey &&
  rawFirebaseConfig.authDomain &&
  rawFirebaseConfig.projectId &&
  rawFirebaseConfig.appId
    ? {
        apiKey: String(rawFirebaseConfig.apiKey),
        authDomain: String(rawFirebaseConfig.authDomain),
        projectId: String(rawFirebaseConfig.projectId),
        storageBucket: String(rawFirebaseConfig.storageBucket || ''),
        messagingSenderId: String(rawFirebaseConfig.messagingSenderId || ''),
        appId: String(rawFirebaseConfig.appId),
      }
    : null;

let adminApp = null;
let adminAuth = null;

if (firebaseWebConfig && firebaseWebConfig.projectId) {
  try {
    adminApp = getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseWebConfig.projectId });
    adminAuth = getAuth(adminApp);
  } catch (err) {
    console.warn('[Firebase] Failed to initialize Firebase Admin Auth:', err && err.message ? err.message : err);
    adminApp = null;
    adminAuth = null;
  }
}

const hasFirebaseAuth = Boolean(adminAuth && firebaseWebConfig);

module.exports = {
  adminApp,
  adminAuth,
  hasFirebaseAuth,
  firebaseWebConfig,
};
