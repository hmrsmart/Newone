const { getApps, getApp, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

let rawFirebaseConfig = null;
try {
  rawFirebaseConfig = require('../firebase-applet-config.json');
} catch {
  rawFirebaseConfig = null;
}

const resolveEnvOrConfig = (envKey, configKey) => {
  const envVal = typeof process.env[envKey] === 'string' ? process.env[envKey].trim() : '';
  if (envVal) return envVal;
  const cfgVal = rawFirebaseConfig && rawFirebaseConfig[configKey] ? String(rawFirebaseConfig[configKey]).trim() : '';
  return cfgVal;
};

const apiKey = resolveEnvOrConfig('FIREBASE_WEB_API_KEY', 'apiKey');
const authDomain = resolveEnvOrConfig('FIREBASE_WEB_AUTH_DOMAIN', 'authDomain');
const projectId = resolveEnvOrConfig('FIREBASE_WEB_PROJECT_ID', 'projectId');
const appId = resolveEnvOrConfig('FIREBASE_WEB_APP_ID', 'appId');
const storageBucket = resolveEnvOrConfig('FIREBASE_WEB_STORAGE_BUCKET', 'storageBucket');
const messagingSenderId = resolveEnvOrConfig('FIREBASE_WEB_MESSAGING_SENDER_ID', 'messagingSenderId');

const firebaseWebConfig =
  apiKey && authDomain && projectId && appId
    ? {
        apiKey,
        authDomain,
        projectId,
        storageBucket,
        messagingSenderId,
        appId,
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
