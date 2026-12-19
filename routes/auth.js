const express = require('express');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20');
const pool = require('../db');
const { adminAuth, hasFirebaseAuth, firebaseWebConfig } = require('../lib/firebaseAdmin');

const SESSION_COOKIE_NAME = 'smartcity.sid';

const hasGoogleOAuth = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);
const isGoogleAuthEnabled = hasGoogleOAuth || hasFirebaseAuth;

const allowedDomains = (process.env.GOOGLE_ALLOWED_DOMAIN || '')
  .split(',')
  .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
  .filter(Boolean);

const parseEmailSet = (envValue, defaults = []) => {
  const source = envValue && envValue.trim() ? envValue.split(',') : defaults;
  return new Set(
    source
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
  );
};

const SUPER_ADMIN_EMAILS = parseEmailSet(process.env.SUPER_ADMIN_EMAILS, ['hridha76@gmail.com']);
const HR_ADMIN_EMAILS = parseEmailSet(process.env.HR_ADMIN_EMAILS, ['hmr761@uoitc.edu.iq']);

const resolveUserRole = (user) => {
  if (!user) return 'employee';
  const email = String(user.email || user.username || '').trim().toLowerCase();
  if (user.role === 'admin' || SUPER_ADMIN_EMAILS.has(email)) return 'admin';
  if (user.role === 'hr' || HR_ADMIN_EMAILS.has(email)) return 'hr';
  return 'employee';
};

const isPrivilegedUser = (user) => {
  const role = resolveUserRole(user);
  return role === 'admin' || role === 'hr';
};

const sanitizePictureUrl = (url) => {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || (trimmed.startsWith('/') && !trimmed.startsWith('//'))) {
    return trimmed;
  }
  return '';
};

// Fallback in-memory account directory when PostgreSQL is not configured.
// Accounts are only created after Google verifies the user's identity via Firebase or OAuth 2.0.
const memoryUsersBySubject = new Map();
let nextMemoryUserId = 1;

const getSafeRedirect = (target) => {
  if (typeof target !== 'string') return '/';
  const trimmed = target.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return '/';
  }
  return trimmed;
};

const isAllowedEmailDomain = (email) => {
  if (allowedDomains.length === 0) return true;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const domain = parts[1].toLowerCase();
  return allowedDomains.includes(domain);
};

const toSessionUser = (user) => {
  const email = user.email || user.username;
  return {
    id: user.id,
    uid: user.uid || null,
    username: user.username || email,
    email,
    name: user.name || '',
    picture: sanitizePictureUrl(user.picture),
    position: user.position ?? '',
    department_id: user.department_id ?? null,
    permission: user.permission ?? 0,
    linked: user.linked ?? 1,
    role: resolveUserRole(user),
  };
};

const getSessionCookieOptions = (req) => ({
  path: '/',
  httpOnly: true,
  sameSite: req.secure ? 'none' : 'lax',
  secure: Boolean(req.secure),
});

const findExistingUser = async (normalizedUid, normalizedEmail) => {
  try {
    const res = await pool.query(
      'SELECT id, uid, name, email, username, picture, position, department_id, permission, linked FROM users WHERE ($1::text IS NOT NULL AND uid = $1) OR LOWER(email) = $2 OR LOWER(username) = $2 LIMIT 1',
      [normalizedUid, normalizedEmail]
    );
    return { row: res.rows && res.rows[0] ? res.rows[0] : null, hasUidColumn: true };
  } catch (err) {
    if (err && err.code === '42703') {
      const fallbackRes = await pool.query(
        'SELECT id, name, email, username, picture, position, department_id, permission, linked FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $1 LIMIT 1',
        [normalizedEmail]
      );
      return { row: fallbackRes.rows && fallbackRes.rows[0] ? fallbackRes.rows[0] : null, hasUidColumn: false };
    }
    throw err;
  }
};

const upsertVerifiedGoogleUser = async ({ uid, email, displayName, picture }) => {
  const normalizedUid = uid ? String(uid).trim() : null;
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const safeName = (displayName || normalizedEmail.split('@')[0] || 'User').trim();
  const safePicture = sanitizePictureUrl(picture);

  if (!pool.hasPostgresConfig) {
    const subjectKey = normalizedUid || normalizedEmail;
    let user = memoryUsersBySubject.get(subjectKey);
    if (!user) {
      user = Array.from(memoryUsersBySubject.values()).find(
        (u) => String(u.email || '').toLowerCase() === normalizedEmail
      );
    }
    if (!user) {
      user = {
        id: nextMemoryUserId++,
        uid: normalizedUid,
        name: safeName,
        email: normalizedEmail,
        username: normalizedEmail,
        picture: safePicture,
        position: '',
        department_id: null,
        permission: 0,
        linked: 1,
      };
    } else {
      user.uid = normalizedUid || user.uid;
      user.name = safeName || user.name;
      user.email = normalizedEmail;
      user.username = normalizedEmail;
      user.picture = safePicture || user.picture;
    }
    memoryUsersBySubject.set(subjectKey, user);
    return user;
  }

  const { row: existingRow, hasUidColumn } = await findExistingUser(normalizedUid, normalizedEmail);

  if (existingRow) {
    if (hasUidColumn) {
      await pool.query(
        "UPDATE users SET uid = COALESCE(NULLIF($1, ''), uid), name = COALESCE(NULLIF($2, ''), name), picture = COALESCE(NULLIF($3, ''), picture) WHERE id = $4",
        [normalizedUid || '', safeName, safePicture, existingRow.id]
      );
    } else {
      await pool.query(
        "UPDATE users SET name = COALESCE(NULLIF($1, ''), name), picture = COALESCE(NULLIF($2, ''), picture) WHERE id = $3",
        [safeName, safePicture, existingRow.id]
      );
    }
    return {
      ...existingRow,
      uid: normalizedUid || existingRow.uid || null,
      name: safeName || existingRow.name,
      picture: safePicture || existingRow.picture,
    };
  }

  try {
    const inserted = hasUidColumn
      ? await pool.query(
          `INSERT INTO users (uid, name, email, picture, username)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, uid, name, email, username, picture, position, department_id, permission, linked`,
          [normalizedUid, safeName, normalizedEmail, safePicture, normalizedEmail]
        )
      : await pool.query(
          `INSERT INTO users (name, email, picture, username)
           VALUES ($1, $2, $3, $4)
           RETURNING id, name, email, username, picture, position, department_id, permission, linked`,
          [safeName, normalizedEmail, safePicture, normalizedEmail]
        );

    if (inserted.rowCount > 0 && inserted.rows[0]) {
      return inserted.rows[0];
    }
  } catch (insertErr) {
    if (insertErr && insertErr.code === '23505') {
      const retry = await findExistingUser(normalizedUid, normalizedEmail);
      if (retry.row) {
        return {
          ...retry.row,
          uid: normalizedUid || retry.row.uid || null,
          name: safeName || retry.row.name,
          picture: safePicture || retry.row.picture,
        };
      }
    }
    throw insertErr;
  }

  return null;
};

if (hasGoogleOAuth) {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL || '/oauth2/redirect/google',
    proxy: true,
    scope: ['openid', 'profile', 'email'],
    state: true,
  }, async (accessToken, refreshToken, profile, cb) => {
    try {
      const rawEmail = profile.emails && profile.emails[0] ? profile.emails[0].value : '';
      const email = rawEmail.trim().toLowerCase();
      if (!email) {
        return cb(null, false, { message: 'لم يتم العثور على بريد إلكتروني في حساب Google.' });
      }

      const emailVerified = Boolean(
        profile._json &&
        (profile._json.email_verified === true || profile._json.email_verified === 'true')
      );
      if (!emailVerified) {
        return cb(null, false, { message: 'يرجى تأكيد بريدك الإلكتروني في Google قبل تسجيل الدخول.' });
      }

      if (!isAllowedEmailDomain(email)) {
        return cb(null, false, {
          message: `يُسمح بتسجيل الدخول فقط عبر النطاق الرسمي (${allowedDomains.join(', ')}).`,
        });
      }

      const displayName = (profile.displayName || email.split('@')[0]).trim();
      const picture = profile.photos && profile.photos[0] ? profile.photos[0].value : '';
      const user = await upsertVerifiedGoogleUser({
        uid: null,
        email,
        displayName,
        picture,
      });

      if (!user) {
        return cb(null, false, { message: 'تعذر إنشاء حساب المستخدم.' });
      }
      return cb(null, user);
    } catch (err) {
      return cb(err);
    }
  }));
} else if (!hasFirebaseAuth) {
  console.warn('[AI Studio] Neither Firebase Auth nor Google OAuth configured — Google Sign-In disabled');
}

passport.serializeUser((user, cb) => {
  process.nextTick(() => {
    try {
      if (!user) return cb(new Error('Missing user for serialization'));
      return cb(null, toSessionUser(user));
    } catch (err) {
      return cb(err);
    }
  });
});

passport.deserializeUser((user, cb) => {
  process.nextTick(() => {
    try {
      return cb(null, user || null);
    } catch (err) {
      return cb(err);
    }
  });
});

const requireApiAuth = (req, res, next) => {
  if (req.isAuthenticated && req.isAuthenticated() && req.user) {
    return next();
  }
  return res.status(401).json({ error: 'Authentication required' });
};

const requirePageAuth = (req, res, next) => {
  if (req.isAuthenticated && req.isAuthenticated() && req.user) {
    return next();
  }
  if (req.session) {
    req.session.returnTo = getSafeRedirect(req.originalUrl);
  }
  return res.redirect('/login');
};

const router = express.Router();

router.get('/login', (req, res) => {
  if (req.user) {
    return res.redirect('/');
  }
  return res.render('login');
});

router.get('/auth/me', (req, res) => {
  if (!req.user) {
    return res.status(200).json({
      authenticated: false,
      googleAuthEnabled: isGoogleAuthEnabled,
      user: null,
    });
  }
  return res.status(200).json({
    authenticated: true,
    googleAuthEnabled: isGoogleAuthEnabled,
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email || req.user.username,
      username: req.user.username,
      picture: req.user.picture,
    },
  });
});

router.post('/auth/firebase', async (req, res, next) => {
  if (!hasFirebaseAuth || !adminAuth) {
    return res.status(503).json({
      error: 'تسجيل الدخول عبر Firebase غير متاح حالياً.',
    });
  }

  try {
    const authHeader = req.get('authorization') || '';
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const idToken =
      (req.body && typeof req.body.idToken === 'string' ? req.body.idToken.trim() : '') ||
      bearerToken;

    if (!idToken) {
      return res.status(400).json({ error: 'رمز التحقق مفقود.' });
    }

    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(idToken);
    } catch (verifyErr) {
      console.warn('[Auth] Firebase token verification failed:', verifyErr && verifyErr.message ? verifyErr.message : verifyErr);
      return res.status(401).json({
        error: 'تعذر التحقق من جلسة Google. يرجى المحاولة مرة أخرى.',
      });
    }

    const email = String(decoded.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({
        error: 'لم يتم العثور على بريد إلكتروني في حساب Google.',
      });
    }

    if (decoded.email_verified !== true) {
      return res.status(403).json({
        error: 'يرجى تأكيد بريدك الإلكتروني في Google قبل تسجيل الدخول.',
      });
    }

    if (!isAllowedEmailDomain(email)) {
      return res.status(403).json({
        error: `يُسمح بتسجيل الدخول فقط عبر النطاق الرسمي (${allowedDomains.join(', ')}).`,
      });
    }

    const displayName = String(decoded.name || email.split('@')[0]).trim();
    const picture = String(decoded.picture || '').trim();

    const user = await upsertVerifiedGoogleUser({
      uid: decoded.uid,
      email,
      displayName,
      picture,
    });

    if (!user) {
      return res.status(500).json({ error: 'تعذر إنشاء أو تحديث حساب المستخدم.' });
    }

    const returnTo = getSafeRedirect(
      (req.body && req.body.next) || (req.session && req.session.returnTo)
    );

    const finalizeLogin = () => {
      req.logIn(user, (loginErr) => {
        if (loginErr) {
          console.error('[Auth] Firebase session login error:', loginErr.message);
          return res.status(500).json({
            error: 'تعذر حفظ جلسة تسجيل الدخول. يرجى المحاولة مرة أخرى.',
          });
        }
        if (req.session && typeof req.session.save === 'function') {
          return req.session.save((saveErr) => {
            if (saveErr) {
              console.warn('[Auth] Session save warning:', saveErr.message);
            }
            return res.status(200).json({ ok: true, redirect: returnTo });
          });
        }
        return res.status(200).json({ ok: true, redirect: returnTo });
      });
    };

    if (req.session && typeof req.session.regenerate === 'function') {
      return req.session.regenerate((regenErr) => {
        if (regenErr) {
          console.warn('[Auth] Session regenerate warning:', regenErr.message);
        }
        return finalizeLogin();
      });
    }

    return finalizeLogin();
  } catch (err) {
    console.error('[Auth] Unexpected Firebase login error:', err && err.message ? err.message : err);
    return res.status(500).json({
      error: 'حدث خطأ أثناء إتمام تسجيل الدخول. يرجى المحاولة مرة أخرى.',
    });
  }
});

const startGoogleAuth = (req, res, next) => {
  if (!hasGoogleOAuth) {
    if (req.session) {
      req.session.messages = [
        'لم يتم إعداد تسجيل الدخول عبر Google بعد. يرجى ضبط متغيري GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET.',
      ];
    }
    return res.redirect('/login');
  }
  if (req.session && req.query.next) {
    req.session.returnTo = getSafeRedirect(req.query.next);
  }
  return passport.authenticate('google', { prompt: 'select_account' })(req, res, next);
};

const handleGoogleCallback = (req, res, next) => {
  if (!hasGoogleOAuth) {
    return res.redirect('/login');
  }

  passport.authenticate('google', (err, user, info) => {
    if (err) {
      console.error('[Auth] Google OAuth error:', err.message);
      if (req.session) {
        req.session.messages = ['حدث خطأ أثناء تسجيل الدخول عبر Google. يرجى المحاولة مرة أخرى.'];
      }
      return res.redirect('/login');
    }

    if (!user) {
      const msg = (info && info.message) || 'تم إلغاء تسجيل الدخول أو تعذر التحقق من حساب Google.';
      if (req.session) {
        req.session.messages = [msg];
      }
      return res.redirect('/login');
    }

    const returnTo = getSafeRedirect(req.session && req.session.returnTo);

    // Regenerate session ID after successful authentication to prevent session fixation.
    const finalizeLogin = () => {
      req.logIn(user, (loginErr) => {
        if (loginErr) {
          console.error('[Auth] Session login error:', loginErr.message);
          return next(loginErr);
        }
        if (req.session && typeof req.session.save === 'function') {
          return req.session.save((saveErr) => {
            if (saveErr) {
              console.warn('[Auth] Session save warning:', saveErr.message);
            }
            return res.redirect(returnTo);
          });
        }
        return res.redirect(returnTo);
      });
    };

    if (req.session && typeof req.session.regenerate === 'function') {
      return req.session.regenerate((regenErr) => {
        if (regenErr) {
          console.warn('[Auth] Session regenerate warning:', regenErr.message);
        }
        return finalizeLogin();
      });
    }
    return finalizeLogin();
  })(req, res, next);
};

router.get(['/auth/google', '/login/federated/google'], startGoogleAuth);
router.get(['/auth/google/callback', '/oauth2/redirect/google'], handleGoogleCallback);

router.post('/logout', (req, res) => {
  const clearAndRedirect = () => {
    res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
    return res.redirect('/login');
  };

  const finishLogout = () => {
    if (req.session && typeof req.session.destroy === 'function') {
      return req.session.destroy(clearAndRedirect);
    }
    return clearAndRedirect();
  };

  if (typeof req.logout === 'function') {
    if (req.logout.length > 0) {
      return req.logout(finishLogout);
    }
    req.logout();
  }
  return finishLogout();
});

router.SESSION_COOKIE_NAME = SESSION_COOKIE_NAME;
router.isGoogleAuthEnabled = isGoogleAuthEnabled;
router.hasFirebaseAuth = hasFirebaseAuth;
router.hasGoogleOAuth = hasGoogleOAuth;
router.firebaseWebConfig = firebaseWebConfig;
router.allowedDomains = allowedDomains;
router.requireApiAuth = requireApiAuth;
router.requirePageAuth = requirePageAuth;
router.getSessionCookieOptions = getSessionCookieOptions;
router.resolveUserRole = resolveUserRole;
router.isPrivilegedUser = isPrivilegedUser;

module.exports = router;
