require('dotenv').config();

const crypto = require('crypto');
const fs = require('fs');
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const csrf = require('csurf');
const passport = require('passport');
const logger = require('morgan');
const pluralize = require('pluralize');

const pool = require('./db');
const indexRouter = require('./routes/index');
const authRouter = require('./routes/auth');
const aiRouter = require('./routes/ai');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const UPLOADS_ROOT = process.env.VERCEL
  ? path.resolve('/tmp', 'uploads')
  : path.resolve(__dirname, 'public', 'uploads');

// Baseline HTTP security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

if (!process.env.VERCEL) {
  process.on('unhandledRejection', (reason) => {
    console.error('[Server] Unhandled Rejection:', reason);
  });

  process.on('uncaughtException', (error) => {
    console.error('[Server] Uncaught Exception:', error);
  });
}

// Session store: reuse shared PostgreSQL pool with resilient fallback on transient DB errors
const createResilientSessionStore = () => {
  const memoryFallback = new session.MemoryStore();
  if (!pool.hasPostgresConfig) {
    return undefined;
  }
  try {
    const pgSession = require('connect-pg-simple')(session);
    const pgStore = new pgSession({
      pool,
      createTableIfMissing: false,
      pruneSessionInterval: process.env.VERCEL ? false : 900,
      errorLog: (err) => {
        console.error('[Session] PostgreSQL store error:', err && err.message ? err.message : err);
      },
    });

    const wrapMethod = (methodName) => {
      if (typeof pgStore[methodName] !== 'function') return;
      const orig = pgStore[methodName].bind(pgStore);
      pgStore[methodName] = (...args) => {
        const lastIdx = args.length - 1;
        const cb = typeof args[lastIdx] === 'function' ? args[lastIdx] : null;
        if (!cb) {
          return orig(...args);
        }
        const forwardArgs = args.slice(0, lastIdx);
        try {
          return orig(...forwardArgs, (err, ...results) => {
            if (err) {
              console.warn(`[Session] PGStore.${methodName} failed (${err.code || err.message}) — falling back to memory store`);
              try {
                return memoryFallback[methodName](...args);
              } catch (memErr) {
                return cb(memErr);
              }
            }
            return cb(null, ...results);
          });
        } catch (syncErr) {
          console.warn(`[Session] PGStore.${methodName} threw (${syncErr.message}) — falling back to memory store`);
          return memoryFallback[methodName](...args);
        }
      };
    };

    wrapMethod('get');
    wrapMethod('set');
    wrapMethod('destroy');
    wrapMethod('touch');
    return pgStore;
  } catch (err) {
    console.warn('[AI Studio] PostgreSQL session store unavailable — using in-memory store:', err.message);
    return undefined;
  }
};

const store = createResilientSessionStore();

const viewsDir = fs.existsSync(path.join(__dirname, 'views'))
  ? path.join(__dirname, 'views')
  : path.join(process.cwd(), 'views');
const publicDir = fs.existsSync(path.join(__dirname, 'public'))
  ? path.join(__dirname, 'public')
  : path.join(process.cwd(), 'public');

// View engine setup
app.set('views', viewsDir);
app.set('view engine', 'ejs');
app.locals.pluralize = pluralize;

app.use(logger(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(cookieParser());

const staticMiddleware = express.static(publicDir, { etag: true, dotfiles: 'ignore' });

// Block unauthenticated static access to uploaded user files, config files, and legacy copies
app.use((req, res, next) => {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(req.path).replace(/\/{2,}/g, '/').toLowerCase();
  } catch (err) {
    return res.status(400).json({ error: 'Invalid path' });
  }
  if (
    decodedPath.startsWith('/oldfiles/') ||
    decodedPath.startsWith('/allpages/') ||
    decodedPath.startsWith('/urldownloadbot/') ||
    decodedPath.startsWith('/keystone/') ||
    decodedPath.endsWith('/docker-compose.yml') ||
    decodedPath.endsWith('/package.json') ||
    decodedPath.endsWith('/package-lock.json') ||
    decodedPath.endsWith('/bun.lock') ||
    /\.(db|sqlite3?|sql|env|log|bak|ts|prisma|graphql)$/i.test(decodedPath)
  ) {
    return res.status(404).json({ error: 'Not found' });
  }
  if (decodedPath.startsWith('/uploads/') || decodedPath === '/uploads') {
    return next();
  }
  return staticMiddleware(req, res, next);
});

// Ensure PostgreSQL tables exist before session, CSRF, or route handlers run
app.use(async (req, res, next) => {
  try {
    if (pool.hasPostgresConfig && typeof pool.ensureSchema === 'function') {
      await pool.ensureSchema();
    }
  } catch (err) {
    console.error('[App] Ensure schema middleware error:', err && err.message ? err.message : err);
  }
  return next();
});

const deriveSessionFallbackSecret = () => {
  const runtimeMaterial = process.env.DATABASE_URL || process.env.SQL_PASSWORD || '';
  if (runtimeMaterial) {
    return crypto.createHmac('sha256', runtimeMaterial).update('smartuoitc-session-key').digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
};

const sessionSecret = process.env.SESSION_SECRET || deriveSessionFallbackSecret();
app.use(session({
  name: authRouter.SESSION_COOKIE_NAME,
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  rolling: false,
  cookie: {
    httpOnly: true,
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
    sameSite: 'lax',
    secure: 'auto',
  },
  ...(store ? { store } : {}),
}));

app.use((req, res, next) => {
  if (req.session && req.session.cookie) {
    req.session.cookie.sameSite = req.secure ? 'none' : 'lax';
    req.session.cookie.secure = Boolean(req.secure);
  }
  next();
});

app.use(csrf());
app.use(passport.authenticate('session'));

app.use((req, res, next) => {
  const msgs = (req.session && req.session.messages) || [];
  res.locals.messages = msgs;
  res.locals.hasMessages = msgs.length > 0;
  res.locals.csrfToken = typeof req.csrfToken === 'function' ? req.csrfToken() : '';
  res.locals.googleAuthEnabled = authRouter.isGoogleAuthEnabled;
  res.locals.hasFirebaseAuth = authRouter.hasFirebaseAuth;
  res.locals.hasGoogleOAuth = authRouter.hasGoogleOAuth;
  res.locals.firebaseWebConfig = authRouter.firebaseWebConfig;
  res.locals.allowedDomains = authRouter.allowedDomains;
  res.locals.syncfusionLicenseKey = process.env.SYNCFUSION_LICENSE_KEY || '';
  const role = req.user ? authRouter.resolveUserRole(req.user) : 'employee';
  res.locals.menuPartial = role === 'admin' ? 'all_menu' : role === 'hr' ? 'hr_menu' : 'emp_menu';
  if (req.session) {
    req.session.messages = [];
  }
  next();
});

// Authenticated file serving for user uploads with strict path confinement
app.get('/uploads/:folder/:filename', authRouter.requireApiAuth, (req, res) => {
  const folder = path.basename(String(req.params.folder || ''));
  const filename = path.basename(String(req.params.filename || ''));
  const userFolder = String(req.user.username || '').split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '_');

  if (!authRouter.isPrivilegedUser(req.user) && folder !== userFolder) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const resolvedPath = path.resolve(UPLOADS_ROOT, folder, filename);
  if (!resolvedPath.startsWith(UPLOADS_ROOT + path.sep)) {
    return res.status(400).json({ error: 'Invalid file path' });
  }

  const ext = path.extname(filename).toLowerCase();
  const inlineSafeExtensions = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif']);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  if (!inlineSafeExtensions.has(ext)) {
    res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/["\\\r\n]/g, '_')}"`);
  }
  return res.sendFile(resolvedPath, (err) => {
    if (err && !res.headersSent) {
      res.status(err.statusCode === 404 || err.code === 'ENOENT' ? 404 : 500).json({ error: 'File not found' });
    }
  });
});

// Optional PostGraphile endpoint — initialized lazily AFTER schema bootstrap and auth/role guard
if (pool.hasPostgresConfig) {
  let postgraphileHandler = null;
  let postgraphileInitPromise = null;

  const getPostgraphileHandler = async () => {
    if (postgraphileHandler) {
      return postgraphileHandler;
    }
    if (!postgraphileInitPromise) {
      postgraphileInitPromise = (async () => {
        const schemaStatus = await pool.ensureSchema();
        if (!schemaStatus || !schemaStatus.ok) {
          throw (schemaStatus && schemaStatus.error) || new Error('Database schema not ready');
        }
        const { postgraphile } = require('postgraphile');
        postgraphileHandler = postgraphile(pool, 'public', {
          watchPg: false,
          graphiql: false,
          enhanceGraphiql: false,
          simpleCollections: 'both',
          retryOnInitFail: async (err, attempts) => {
            console.warn(`[PostGraphile] Schema build attempt ${attempts} failed:`, err && err.message ? err.message : err);
            if (attempts >= 2) {
              return false;
            }
            await new Promise((resolve) => setTimeout(resolve, 300));
            return true;
          },
          appendPlugins: [require('@graphile-contrib/pg-simplify-inflector')],
        });
        return postgraphileHandler;
      })().catch((err) => {
        console.warn('[AI Studio] PostGraphile disabled:', err && err.message ? err.message : err);
        postgraphileInitPromise = null;
        return null;
      });
    }
    return postgraphileInitPromise;
  };

  app.use('/api/graphql', authRouter.requireApiAuth, (req, res, next) => {
    if (!authRouter.isPrivilegedUser(req.user)) {
      return res.status(403).json({ error: 'HR or Admin access required' });
    }
    return next();
  });

  app.use('/api', (req, res, next) => {
    if (req.path !== '/graphql' && !req.path.startsWith('/graphql/')) {
      return next();
    }
    return authRouter.requireApiAuth(req, res, async () => {
      const handler = await getPostgraphileHandler();
      if (!handler) {
        return res.status(503).json({ error: 'GraphQL service temporarily unavailable' });
      }
      return handler(req, res, next);
    });
  });
}

app.use('/api/ai', aiRouter);
app.use('/', indexRouter);
app.use('/', authRouter);

// Return JSON 404 for unmatched API or asset/sensitive paths
app.use((req, res, next) => {
  const reqPath = req.path.toLowerCase();
  if (
    reqPath.startsWith('/api/') ||
    reqPath.startsWith('/uploads/') ||
    reqPath === '/uploads' ||
    reqPath.startsWith('/oldfiles/') ||
    reqPath.startsWith('/allpages/') ||
    reqPath.startsWith('/urldownloadbot/') ||
    reqPath.startsWith('/keystone/') ||
    reqPath.endsWith('/docker-compose.yml') ||
    reqPath.endsWith('/package.json') ||
    reqPath.endsWith('/package-lock.json') ||
    /\.(db|sqlite3?|sql|env|log|bak|ts|prisma|graphql)$/i.test(reqPath)
  ) {
    return res.status(404).json({ error: 'Not found' });
  }
  return next();
});

// SPA fallback for GET requests
app.get('*', (req, res) => {
  if (/\.(js|css|png|jpg|jpeg|svg|ico|woff2?|ttf|pdf|json|map)$/i.test(req.path)) {
    return res.status(404).send('Not found');
  }
  if (!req.user) {
    return res.render('login');
  }
  res.locals.filter = null;
  return res.render('index', { user: req.user, menuPartial: res.locals.menuPartial });
});

// 404 handler for unmatched non-GET routes
app.use((req, res) => {
  res.status(404).send('هذه الصفحة غير موجودة');
});

// Error handler (including CSRF errors)
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }
  if (err.code === 'EBADCSRFTOKEN') {
    return res.status(403).json({ error: 'Invalid or missing CSRF token' });
  }
  const status = err.status || 500;
  if (status >= 500) {
    console.error('[Server Error]', err && err.stack ? err.stack : err);
  }
  if (req.path.startsWith('/api/') || req.xhr) {
    return res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
  }
  res.locals.message = status >= 500 ? 'حدث خطأ في الخادم' : err.message;
  res.locals.error = {};
  return res.status(status).render('error', (renderErr, html) => {
    if (renderErr) {
      console.error('[Error View Render Failed]', renderErr && renderErr.message ? renderErr.message : renderErr);
      return res.status(status).send(res.locals.message);
    }
    return res.status(status).send(html);
  });
});

module.exports = app;
