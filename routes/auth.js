const express = require('express');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20');
const pool = require('../db');

const SESSION_COOKIE_NAME = 'smartcity.sid';

const hasGoogleOAuth = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);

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
// Accounts are only created after Google verifies the user's identity via OAuth 2.0.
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
    username: user.username || email,
    email,
    name: user.name || '',
    picture: sanitizePictureUrl(user.picture),
    position: user.position || '',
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
      const picture = sanitizePictureUrl(profile.photos && profile.photos[0] ? profile.photos[0].value : '');

      // When PostgreSQL is unavailable, store verified Google accounts in memory for this runtime.
      if (!pool.hasPostgresConfig) {
        let user = memoryUsersBySubject.get(profile.id);
        if (!user) {
          user = {
            id: nextMemoryUserId++,
            name: displayName,
            email,
            username: email,
            picture,
            position: '',
            department_id: null,
            permission: 0,
            linked: 1,
          };
          memoryUsersBySubject.set(profile.id, user);
        } else {
          user.name = displayName;
          user.email = email;
          user.username = email;
          user.picture = picture;
        }
        return cb(null, user);
      }

      const existingUser = await pool.query(
        'SELECT id, name, email, username, picture, department_id, permission, linked FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $1 LIMIT 1',
        [email]
      );

      if (existingUser.rowCount > 0) {
        const row = existingUser.rows[0];
        await pool.query(
          'UPDATE users SET name = COALESCE(NULLIF($1, \'\'), name), picture = COALESCE(NULLIF($2, \'\'), picture) WHERE id = $3',
          [displayName, picture, row.id]
        );
        return cb(null, {
          ...row,
          name: displayName || row.name,
          picture: picture || row.picture,
        });
      }

      const inserted = await pool.query(
        'INSERT INTO users (name, email, picture, username) VALUES ($1, $2, $3, $4) RETURNING id, name, email, username, picture, department_id, permission, linked',
        [displayName, email, picture, email]
      );
      if (inserted.rowCount === 0 || !inserted.rows[0]) {
        return cb(null, false, { message: 'تعذر إنشاء حساب المستخدم.' });
      }
      return cb(null, inserted.rows[0]);
    } catch (err) {
      return cb(err);
    }
  }));
} else {
  console.warn('[AI Studio] GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET not set — Google OAuth disabled');
}

passport.serializeUser((user, cb) => {
  process.nextTick(() => cb(null, toSessionUser(user)));
});

passport.deserializeUser((user, cb) => {
  process.nextTick(() => cb(null, user));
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
      googleAuthEnabled: hasGoogleOAuth,
      user: null,
    });
  }
  return res.status(200).json({
    authenticated: true,
    googleAuthEnabled: hasGoogleOAuth,
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email || req.user.username,
      username: req.user.username,
      picture: req.user.picture,
    },
  });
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
        return res.redirect(returnTo);
      });
    };

    if (req.session && typeof req.session.regenerate === 'function') {
      return req.session.regenerate((regenErr) => {
        if (regenErr) {
          return next(regenErr);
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
router.isGoogleAuthEnabled = hasGoogleOAuth;
router.allowedDomains = allowedDomains;
router.requireApiAuth = requireApiAuth;
router.requirePageAuth = requirePageAuth;
router.getSessionCookieOptions = getSessionCookieOptions;
router.resolveUserRole = resolveUserRole;
router.isPrivilegedUser = isPrivilegedUser;

module.exports = router;
