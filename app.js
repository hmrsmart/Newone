require('dotenv').config();

const crypto = require('crypto');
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

const UPLOADS_ROOT = path.resolve(__dirname, 'public', 'uploads');

// Baseline HTTP security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled Rejection:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[Server] Uncaught Exception:', error);
});

// Session store: reuse shared PostgreSQL config when available
let store;
if (pool.hasPostgresConfig) {
  try {
    const pgSession = require('connect-pg-simple')(session);
    store = pool.pgConfig.connectionString
      ? new pgSession({ conString: pool.pgConfig.connectionString })
      : new pgSession({ conObject: pool.pgConfig });
  } catch (err) {
    console.warn('[AI Studio] PostgreSQL session store unavailable — using in-memory store:', err.message);
  }
}

// View engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');
app.locals.pluralize = pluralize;

app.use(logger(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(cookieParser());

const staticMiddleware = express.static(path.join(__dirname, 'public'), { etag: true, dotfiles: 'ignore' });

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

const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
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
  const msgs = req.session.messages || [];
  res.locals.messages = msgs;
  res.locals.hasMessages = msgs.length > 0;
  res.locals.csrfToken = req.csrfToken();
  res.locals.googleAuthEnabled = authRouter.isGoogleAuthEnabled;
  res.locals.allowedDomains = authRouter.allowedDomains;
  res.locals.syncfusionLicenseKey = process.env.SYNCFUSION_LICENSE_KEY || '';
  req.session.messages = [];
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

// Optional PostGraphile endpoint — mounted AFTER session, CSRF, and auth guard
if (process.env.DATABASE_URL) {
  try {
    const { postgraphile } = require('postgraphile');
    app.use('/api/graphql', authRouter.requireApiAuth, (req, res, next) => {
      if (!authRouter.isPrivilegedUser(req.user)) {
        return res.status(403).json({ error: 'HR or Admin access required' });
      }
      return next();
    });
    app.use('/api', authRouter.requireApiAuth, postgraphile(process.env.DATABASE_URL, 'public', {
      watchPg: false,
      graphiql: false,
      enhanceGraphiql: false,
      simpleCollections: 'both',
      appendPlugins: [require('@graphile-contrib/pg-simplify-inflector')],
    }));
  } catch (err) {
    console.warn('[AI Studio] PostGraphile disabled:', err.message);
  }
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
  return res.render('index', { user: req.user });
});

// 404 handler for unmatched non-GET routes
app.use((req, res) => {
  res.status(404).send('هذه الصفحة غير موجودة');
});

// Error handler (including CSRF errors)
app.use((err, req, res, next) => {
  if (err.code === 'EBADCSRFTOKEN') {
    return res.status(403).json({ error: 'Invalid or missing CSRF token' });
  }
  const status = err.status || 500;
  if (req.path.startsWith('/api/') || req.xhr) {
    return res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
  }
  res.locals.message = status >= 500 ? 'حدث خطأ في الخادم' : err.message;
  res.locals.error = {};
  return res.status(status).render('error');
});

module.exports = app;
