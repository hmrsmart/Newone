const crypto = require('crypto');

const FALLBACK_SESSION_COOKIE = 'smartcity.sess';
const DEFAULT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

let fallbackOnHeaders = null;
try {
  fallbackOnHeaders = require('on-headers');
} catch {
  fallbackOnHeaders = null;
}

const deriveEncryptionKey = (secret) =>
  crypto.createHash('sha256').update(String(secret || 'smartuoitc-fallback')).digest();

const sealPayload = (payload, key) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
};

const unsealPayload = (token, key) => {
  if (typeof token !== 'string' || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const data = Buffer.from(parts[2], 'base64url');
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted);
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.exp && Date.now() > Number(parsed.exp)) return null;
    return parsed;
  } catch {
    return null;
  }
};

const createCookieConfig = (req, maxAgeMs) => ({
  path: '/',
  httpOnly: true,
  sameSite: req.secure ? 'none' : 'lax',
  secure: Boolean(req.secure),
  maxAge: maxAgeMs,
  originalMaxAge: maxAgeMs,
});

function buildSessionObject(req, res, key, cookieName, maxAgeMs, initialData = {}) {
  const sessionId = initialData.id || crypto.randomBytes(16).toString('hex');
  const sess = {
    cookie: createCookieConfig(req, maxAgeMs),
  };

  for (const [k, v] of Object.entries(initialData)) {
    if (k !== 'cookie' && k !== 'id' && k !== 'exp') {
      sess[k] = v;
    }
  }

  Object.defineProperty(sess, 'id', {
    value: sessionId,
    enumerable: false,
    configurable: true,
  });

  const snapshot = () => {
    const data = { id: sess.id, exp: Date.now() + (sess.cookie.maxAge || maxAgeMs) };
    for (const [k, v] of Object.entries(sess)) {
      if (k !== 'cookie' && v !== undefined) {
        data[k] = v;
      }
    }
    return data;
  };

  let lastSerialized = JSON.stringify(snapshot());
  let destroyed = false;

  const commitCookie = () => {
    if (res.headersSent) return;
    if (destroyed) {
      res.clearCookie(cookieName, {
        path: '/',
        httpOnly: true,
        sameSite: req.secure ? 'none' : 'lax',
        secure: Boolean(req.secure),
      });
      return;
    }
    const currentSnapshot = snapshot();
    const hasMeaningfulKeys = Object.keys(currentSnapshot).some((k) => k !== 'id' && k !== 'exp');
    if (!hasMeaningfulKeys) return;

    const currentSerialized = JSON.stringify(currentSnapshot);
    if (currentSerialized === lastSerialized && req.cookies && req.cookies[cookieName]) {
      return;
    }
    lastSerialized = currentSerialized;
    const sealed = sealPayload(currentSnapshot, key);
    res.cookie(cookieName, sealed, {
      path: '/',
      httpOnly: true,
      sameSite: req.secure ? 'none' : 'lax',
      secure: Boolean(req.secure),
      maxAge: sess.cookie.maxAge || maxAgeMs,
    });
  };

  Object.defineProperty(sess, 'save', {
    enumerable: false,
    configurable: true,
    value: (cb) => {
      try {
        commitCookie();
        if (typeof cb === 'function') cb(null);
      } catch (err) {
        if (typeof cb === 'function') cb(err);
      }
      return sess;
    },
  });

  Object.defineProperty(sess, 'regenerate', {
    enumerable: false,
    configurable: true,
    value: (cb) => {
      const next = buildSessionObject(req, res, key, cookieName, maxAgeMs, {});
      req.session = next;
      req.sessionID = next.id;
      if (typeof cb === 'function') cb(null);
      return next;
    },
  });

  Object.defineProperty(sess, 'destroy', {
    enumerable: false,
    configurable: true,
    value: (cb) => {
      destroyed = true;
      commitCookie();
      delete req.session;
      if (typeof cb === 'function') cb(null);
    },
  });

  Object.defineProperty(sess, 'reload', {
    enumerable: false,
    configurable: true,
    value: (cb) => {
      if (typeof cb === 'function') cb(null);
      return sess;
    },
  });

  Object.defineProperty(sess, 'touch', {
    enumerable: false,
    configurable: true,
    value: () => {
      sess.cookie.maxAge = sess.cookie.originalMaxAge || maxAgeMs;
      return sess;
    },
  });

  Object.defineProperty(sess, 'resetMaxAge', {
    enumerable: false,
    configurable: true,
    value: () => {
      sess.cookie.maxAge = sess.cookie.originalMaxAge || maxAgeMs;
      return sess;
    },
  });

  sess._commitCookie = commitCookie;
  return sess;
}

function createStatelessSessionMiddleware({
  secret,
  cookieName = FALLBACK_SESSION_COOKIE,
  maxAgeMs = DEFAULT_MAX_AGE_MS,
} = {}) {
  const key = deriveEncryptionKey(secret);

  return (req, res, next) => {
    const rawCookie = req.cookies ? req.cookies[cookieName] : undefined;
    const restored = rawCookie ? unsealPayload(rawCookie, key) : null;
    const sess = buildSessionObject(req, res, key, cookieName, maxAgeMs, restored || {});
    req.session = sess;
    req.sessionID = sess.id;

    const flush = () => {
      if (req.session && typeof req.session._commitCookie === 'function') {
        req.session._commitCookie();
      }
    };

    if (fallbackOnHeaders) {
      fallbackOnHeaders(res, flush);
    } else {
      const origEnd = res.end;
      res.end = function wrappedEnd(...args) {
        flush();
        return origEnd.apply(this, args);
      };
    }

    next();
  };
}

module.exports = {
  createStatelessSessionMiddleware,
  FALLBACK_SESSION_COOKIE,
};
