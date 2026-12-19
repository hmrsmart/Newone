const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const FCM = require('fcm-node');
const { requireApiAuth, resolveUserRole, isPrivilegedUser } = require('./auth');
const pool = require('../db');

const router = express.Router();
const ensureLoggedIn = requireApiAuth;
const UPLOADS_ROOT = process.env.VERCEL
  ? path.resolve('/tmp', 'uploads')
  : path.resolve(__dirname, '..', 'public', 'uploads');

const MENU_BY_ROLE = new Map([
  ['admin', 'all_menu.ejs'],
  ['hr', 'hr_menu.ejs'],
  ['employee', 'emp_menu.ejs'],
]);

const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  '.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif',
  '.doc', '.docx', '.xls', '.xlsx', '.txt', '.csv',
]);

const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
]);

const ALLOWED_TABLES = new Set([
  'mailpdf',
  'salary_info',
  'emp_info',
  'leaves',
  'departments',
  'notifications',
]);

const ALLOWED_LEAVE_FIELDS = new Set([
  'leave-type',
  'leavetype',
  'reason',
  'days',
  'starting_at',
  'ending_on',
]);

const ALLOWED_EMP_FIELDS = new Set([
  'emp_name0', 'emp_name1', 'emp_name2', 'emp_name3', 'emp_name4',
  'emp_id', 'emp_dep', 'emp_type', 'emp_dat', 're_emp_dat', 'ret_dat',
  'job_indep', 'birth_dat', 'mar_status', 'religion', 'sex',
  'Email', 'mobile', 'address', 'hous_no', 'st_no', 'av_no',
  'salary', 'vac_credit', 'projects', 'rating',
]);

const serverKey = process.env.FCM_SERVER_KEY;
const fcm = serverKey ? new FCM(serverKey) : null;

// Track active SSE clients in a Map and clean up on close to avoid memory leaks
const sseClients = new Map();

const isScalar = (value) =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null;

const escapeLikePattern = (value) =>
  String(value || '').replace(/[\\%_]/g, '\\$&');

const sanitizeFcmTopic = (username) =>
  String(username || '').replace(/[^a-zA-Z0-9\-_.~%]/g, '_');

const getUserFolderName = (req) => {
  const raw = (req.user && req.user.username ? req.user.username : 'guest').split('@')[0];
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_') || 'guest';
};

const resolveUserUploadDir = (req) => {
  const userDir = path.resolve(UPLOADS_ROOT, getUserFolderName(req));
  if (!userDir.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new Error('Invalid upload directory');
  }
  return userDir;
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      const destDir = resolveUserUploadDir(req);
      fs.mkdirSync(destDir, { recursive: true });
      cb(null, destDir);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const stem = path.basename(file.originalname || 'file', path.extname(file.originalname || ''))
      .replace(/[^a-zA-Z0-9._\u0600-\u06FF -]/g, '_')
      .slice(0, 80) || 'file';
    cb(null, `${Date.now()}_${stem}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext) || !ALLOWED_UPLOAD_MIME_TYPES.has(file.mimetype)) {
      const err = new Error('Unsupported file type');
      err.status = 400;
      return cb(err, false);
    }
    return cb(null, true);
  },
});

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const safeJsonParse = (value) => {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value !== 'string') return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const isDepartmentManagerOf = async (managerUsername, employeeUsername) => {
  if (!managerUsername || !employeeUsername) return false;
  const result = await pool.query(
    `SELECT 1
       FROM users u
       JOIN departments d ON d.department_id = u.department_id
      WHERE u.username = $1 AND d.manager = $2
      LIMIT 1`,
    [employeeUsername, managerUsername]
  );
  return result.rowCount > 0;
};

const sendEvent = async (payload, destination) => {
  const clientRes = sseClients.get(destination);
  if (!clientRes || !destination) return false;

  const serialized = JSON.stringify(payload);
  try {
    const notes = await pool.query(
      'INSERT INTO notifications (destination, data) VALUES ($1, $2) RETURNING id',
      [destination, serialized]
    );
    const id = (notes.rows && notes.rows[0] && notes.rows[0].id) || Date.now();
    clientRes.write(`data: ${JSON.stringify({ ...payload, id })}\n\n`);
    return true;
  } catch (err) {
    console.error('[SSE] Failed to dispatch notification:', err.message);
    return false;
  }
};

router.get('/firebase-messaging-sw.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const apiKey = process.env.FCM_WEB_API_KEY || '';
  const projectId = process.env.FCM_WEB_PROJECT_ID || '';
  const messagingSenderId = process.env.FCM_WEB_MESSAGING_SENDER_ID || '';
  const appId = process.env.FCM_WEB_APP_ID || '';

  if (!apiKey || !projectId || !messagingSenderId || !appId) {
    return res.send('// Firebase Cloud Messaging web config not configured in server environment.\n');
  }

  const firebaseConfig = {
    apiKey,
    authDomain: process.env.FCM_WEB_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
    databaseURL: process.env.FCM_WEB_DATABASE_URL || undefined,
    projectId,
    storageBucket: process.env.FCM_WEB_STORAGE_BUCKET || `${projectId}.appspot.com`,
    messagingSenderId,
    appId,
    measurementId: process.env.FCM_WEB_MEASUREMENT_ID || undefined,
  };

  return res.send(
    `importScripts('https://www.gstatic.com/firebasejs/8.10.0/firebase-app.js');\n` +
    `importScripts('https://www.gstatic.com/firebasejs/8.10.0/firebase-messaging.js');\n` +
    `firebase.initializeApp(${JSON.stringify(firebaseConfig)});\n` +
    `const messaging = firebase.messaging();\n` +
    `messaging.onBackgroundMessage(function(payload) {\n` +
    `  const notificationTitle = (payload && payload.notification && payload.notification.title) || 'SmartUOITC';\n` +
    `  const notificationOptions = {\n` +
    `    body: (payload && payload.notification && payload.notification.body) || '',\n` +
    `    icon: '/assets/smartuoitcicon.png'\n` +
    `  };\n` +
    `  self.registration.showNotification(notificationTitle, notificationOptions);\n` +
    `});\n`
  );
});

router.get('/menu', (req, res) => {
  if (!req.user) {
    return res.status(401).send('Unauthorized');
  }
  const role = resolveUserRole(req.user);
  const page = (MENU_BY_ROLE.get(role) || 'emp_menu.ejs').replace(/\.ejs$/, '');
  return res.render(page);
});

router.get('/api/health', (req, res) => {
  return res.status(200).json({
    ok: true,
    serverless: Boolean(process.env.VERCEL),
    hasPostgresConfig: Boolean(pool.hasPostgresConfig),
    schemaReady: typeof pool.isSchemaReady === 'function' ? pool.isSchemaReady() : false,
    configWarning: pool.configWarning || null,
  });
});

router.get('/api/push', ensureLoggedIn, (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Connection': process.env.VERCEL ? 'close' : 'keep-alive',
    'Cache-Control': 'no-cache',
  });

  // In serverless functions, persistent open sockets burn the invocation budget until 500/504 timeout.
  if (process.env.VERCEL) {
    res.write('retry: 20000\n\n');
    return res.end();
  }

  const clientId = req.user.username;
  sseClients.set(clientId, res);

  req.on('close', () => {
    if (sseClients.get(clientId) === res) {
      sseClients.delete(clientId);
    }
  });
});

router.post('/api/test-push', ensureLoggedIn, asyncHandler(async (req, res) => {
  const targetId = typeof req.body.id === 'string' ? req.body.id.trim() : '';
  if (!targetId) {
    return res.status(400).json({ error: 'Missing recipient id' });
  }
  if (!isPrivilegedUser(req.user) && targetId !== req.user.username) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const payload = {
    url: '1',
    icon: req.user.picture,
    name: req.user.name,
    title: 'عنوان الرسالة',
    body: 'مضمون الرسالة',
    time: new Date().toISOString(),
  };
  const sent = await sendEvent(payload, targetId);
  return res.status(200).json({ sent });
}));

router.post('/api/notifications', ensureLoggedIn, asyncHandler(async (req, res) => {
  const results = await pool.query(
    'SELECT * FROM notifications WHERE destination = $1 AND read = $2',
    [req.user.username, 0]
  );
  return res.status(200).json(results.rows);
}));

router.post('/api/postdata', ensureLoggedIn, asyncHandler(async (req, res) => {
  const table = req.body.tbname;
  if (!ALLOWED_TABLES.has(table)) {
    return res.status(400).json({ error: 'Invalid table name' });
  }

  const privileged = isPrivilegedUser(req.user);
  let queryText;
  let params = [];

  if (table === 'mailpdf') {
    queryText = 'SELECT * FROM mailpdf WHERE to_id = $1';
    params = [req.user.username];
  } else if (table === 'notifications') {
    queryText = 'SELECT * FROM notifications WHERE destination = $1';
    params = [req.user.username];
  } else if (table === 'leaves' && !privileged) {
    queryText = 'SELECT * FROM leaves WHERE employee = $1';
    params = [req.user.username];
  } else if (table === 'salary_info' && !privileged) {
    queryText = 'SELECT * FROM salary_info WHERE username = $1';
    params = [req.user.username];
  } else if (table === 'emp_info' && !privileged) {
    queryText = 'SELECT * FROM emp_info WHERE username = $1';
    params = [req.user.username];
  } else {
    if (!privileged && table !== 'departments') {
      return res.status(403).json({ error: 'HR or Admin access required' });
    }
    queryText = `SELECT * FROM ${table}`;
  }

  const results = await pool.query(queryText, params);
  return res.status(200).json(results.rows);
}));

router.post('/api/fcm', ensureLoggedIn, asyncHandler(async (req, res) => {
  const username = req.user.username;
  const topicName = sanitizeFcmTopic(username);
  const rawToken = typeof req.body.token === 'string' ? req.body.token.trim() : '';
  if (rawToken && (rawToken.length > 512 || /\s/.test(rawToken))) {
    return res.status(400).json({ error: 'Invalid FCM device token' });
  }

  const rows = await pool.query('SELECT 1 FROM fcm_topics WHERE topic = $1', [topicName]);
  if (rows.rowCount === 0) {
    await pool.query('INSERT INTO fcm_topics (topic) VALUES ($1)', [topicName]);
  }

  if (fcm) {
    if (rawToken) {
      fcm.subscribeToTopic([rawToken], topicName, () => {});
    }
    fcm.send({
      to: `/topics/${topicName}`,
      notification: {
        title: `Message to ${username}`,
        body: `اهلا وسهلا ${req.user.name}`,
      },
      apns: {
        headers: { 'apns-priority': '5' },
        payload: { aps: { category: 'NEW_MESSAGE_CATEGORY' } },
      },
      data: {
        my_key: 'my value',
        my_another_key: 'my another value',
      },
    }, () => {});
  }

  return res.sendStatus(200);
}));

router.post('/api/get-data', ensureLoggedIn, asyncHandler(async (req, res) => {
  const { tbl, id } = req.body;
  const username = req.user.username;
  const privileged = isPrivilegedUser(req.user);

  let queryText;
  let params = [];

  switch (String(tbl)) {
    case '0':
      queryText = 'SELECT * FROM mailpdf WHERE to_id = $1';
      params = [username];
      break;
    case '1':
      if (!privileged) {
        return res.status(403).json({ error: 'HR or Admin access required' });
      }
      queryText = 'SELECT * FROM salary_info';
      break;
    case '2':
      if (!id) return res.status(400).json({ error: 'Missing employee id' });
      if (privileged) {
        queryText = 'SELECT * FROM salary_info WHERE emp_no = $1';
        params = [id];
      } else {
        queryText = 'SELECT * FROM salary_info WHERE emp_no = $1 AND username = $2';
        params = [id, username];
      }
      break;
    case '3':
      if (!privileged) {
        return res.status(403).json({ error: 'HR or Admin access required' });
      }
      queryText = 'SELECT * FROM emp_info';
      break;
    case '4':
      if (!id) return res.status(400).json({ error: 'Missing employee id' });
      if (privileged) {
        queryText = 'SELECT * FROM emp_info WHERE emp_no = $1';
        params = [id];
      } else {
        queryText = 'SELECT * FROM emp_info WHERE emp_no = $1 AND username = $2';
        params = [id, username];
      }
      break;
    case '5':
      if (!id) return res.status(400).json({ error: 'Missing document id' });
      queryText = 'SELECT * FROM mailpdf WHERE id = $1 AND to_id = $2';
      params = [id, username];
      break;
    case '6':
      queryText = 'SELECT * FROM leaves WHERE employee = $1';
      params = [username];
      break;
    case '7': {
      if (!id) return res.status(400).json({ error: 'Missing leave id' });
      const leaveRes = await pool.query('SELECT * FROM leaves WHERE id = $1', [id]);
      const leaveRow = leaveRes.rows && leaveRes.rows[0];
      if (!leaveRow) return res.status(200).json([]);
      if (
        !privileged &&
        leaveRow.employee !== username &&
        !(await isDepartmentManagerOf(username, leaveRow.employee))
      ) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      return res.status(200).json([leaveRow]);
    }
    case '8':
      if (!id) return res.status(400).json({ error: 'Missing notification id' });
      queryText = 'SELECT * FROM notifications WHERE id = $1 AND destination = $2';
      params = [id, username];
      break;
    case '9':
      queryText = 'SELECT * FROM salary_info WHERE username = $1';
      params = [username];
      break;
    case '10':
      queryText = 'SELECT * FROM departments';
      break;
    case '999':
      if (!privileged) {
        return res.status(403).json({ error: 'HR or Admin access required' });
      }
      queryText = 'SELECT * FROM leaves';
      break;
    default:
      return res.status(400).json({ error: 'Invalid query type' });
  }

  const results = await pool.query(queryText, params);
  return res.status(200).json(results.rows);
}));

router.post('/api/in-data', ensureLoggedIn, asyncHandler(async (req, res) => {
  if (String(req.body.tbl) !== '14') {
    return res.status(400).json({ error: 'Invalid insert type' });
  }

  const data = safeJsonParse(req.body.dat);
  if (!data) {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }

  const entries = Object.entries(data).filter(
    ([key, val]) => ALLOWED_LEAVE_FIELDS.has(key) && isScalar(val)
  );
  if (entries.length === 0) {
    return res.status(200).send('لا يوجد تحديث');
  }

  const daysEntry = entries.find(([key]) => key === 'days');
  if (daysEntry) {
    const numDays = Number(daysEntry[1]);
    if (!Number.isFinite(numDays) || numDays <= 0 || numDays > 366) {
      return res.status(400).json({ error: 'Invalid leave days' });
    }
    daysEntry[1] = numDays;
  }

  const columns = ['"employee"', ...entries.map(([key]) => `"${key}"`)];
  const values = [req.user.username, ...entries.map(([, val]) => val)];
  const placeholders = values.map((_, idx) => `$${idx + 1}`);

  const leaves = await pool.query(
    `INSERT INTO leaves (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING id, time_added, days, starting_at, reason`,
    values
  );

  const leaveRow = leaves.rows && leaves.rows[0];
  if (leaveRow && req.user.department_id != null) {
    const dept = await pool.query(
      'SELECT manager FROM departments WHERE department_id = $1',
      [req.user.department_id]
    );
    const manager = dept.rows && dept.rows[0] && dept.rows[0].manager;
    if (manager) {
      await sendEvent({
        url: leaveRow.id,
        icon: req.user.picture,
        name: req.user.name,
        title: 'طلب اجازة',
        body: '',
        time: leaveRow.time_added,
        days: leaveRow.days,
        startingat: leaveRow.starting_at,
        reason: leaveRow.reason,
      }, manager);
    }
  }

  return res.status(200).send('تم تحديث البيانات');
}));

router.post('/api/up-data', ensureLoggedIn, asyncHandler(async (req, res) => {
  const { tbl, id, myid, dis } = req.body;
  const privileged = isPrivilegedUser(req.user);

  switch (String(tbl)) {
    case '1': {
      if (!privileged) {
        return res.status(403).json({ error: 'HR or Admin access required' });
      }
      const results = await pool.query('SELECT * FROM salary_info');
      return res.status(200).json(results.rows);
    }
    case '2': {
      if (!privileged) {
        return res.status(403).json({ error: 'HR or Admin access required' });
      }
      if (!id) {
        return res.status(400).json({ error: 'Missing employee id' });
      }
      const data = safeJsonParse(req.body.dat);
      if (!data) return res.status(400).json({ error: 'Invalid JSON payload' });
      const entries = Object.entries(data).filter(
        ([key, val]) => ALLOWED_EMP_FIELDS.has(key) && isScalar(val)
      );
      if (entries.length === 0) {
        return res.status(200).send('لا يوجد تحديث');
      }
      const sets = entries.map(([key], idx) => `"${key}" = $${idx + 1}`);
      const values = [...entries.map(([, val]) => val), id];
      await pool.query(
        `UPDATE emp_info SET ${sets.join(', ')} WHERE emp_no = $${values.length}`,
        values
      );
      return res.status(200).send('تم تحديث البيانات');
    }
    case '3': {
      if (!privileged) {
        return res.status(403).json({ error: 'HR or Admin access required' });
      }
      const results = await pool.query('SELECT * FROM emp_info');
      return res.status(200).json(results.rows);
    }
    case '4': {
      if (!id) return res.status(400).json({ error: 'Missing employee id' });
      const results = privileged
        ? await pool.query('SELECT * FROM emp_info WHERE emp_no = $1', [id])
        : await pool.query('SELECT * FROM emp_info WHERE emp_no = $1 AND username = $2', [id, req.user.username]);
      return res.status(200).json(results.rows);
    }
    case '5': {
      if (!id) return res.status(400).json({ error: 'Missing leave id' });
      const decision = Number(dis);
      if (decision !== 1 && decision !== 2) {
        return res.status(400).json({ error: 'Invalid leave decision' });
      }

      const leaves = await pool.query('SELECT * FROM leaves WHERE id = $1', [id]);
      const leaveRow = leaves.rows && leaves.rows[0];
      if (!leaveRow) {
        return res.status(404).json({ error: 'Leave request not found' });
      }

      const isManager = await isDepartmentManagerOf(req.user.username, leaveRow.employee);
      if (!privileged && !isManager) {
        return res.status(403).json({ error: 'Only a manager or HR/Admin can process leave requests' });
      }

      // Always derive day count from the stored database record instead of client input
      const dayCount = Number(leaveRow.days || 0);
      const element = { id: req.user.username, action: decision, time: new Date().toISOString() };

      if (decision === 1 && !privileged && dayCount > Number(req.user.permission || 0)) {
        await pool.query(
          'UPDATE leaves SET actions = array_append(actions, $1) WHERE id = $2',
          [element, id]
        );
        if (req.user.department_id != null) {
          const dept = await pool.query(
            'SELECT manager FROM departments WHERE department_id = $1',
            [req.user.department_id]
          );
          const manager = dept.rows && dept.rows[0] && dept.rows[0].manager;
          if (manager) {
            await sendEvent({
              url: id,
              icon: req.user.picture,
              name: req.user.name,
              title: `طلب اجازة  ${leaveRow.employee}`,
              time: leaveRow.time_added,
              days: leaveRow.days,
              startingat: leaveRow.starting_at,
              body: leaveRow.reason,
            }, manager);
          }
        }
      } else {
        await pool.query(
          'UPDATE leaves SET action = $1, actions = array_append(actions, $2) WHERE id = $3',
          [decision, element, id]
        );
      }
      return res.status(200).send('تم تحديث البيانات');
    }
    case '6': {
      if (!id) return res.status(400).json({ error: 'Missing notification id' });
      await pool.query(
        'UPDATE notifications SET read = $1 WHERE id = $2 AND destination = $3',
        [1, id, req.user.username]
      );
      return res.status(200).send('تم تحديث البيانات');
    }
    case '7': {
      if (!myid) return res.status(400).json({ error: 'Missing employee record id' });
      if (Number(req.user.linked) === 1 && !privileged) {
        return res.status(409).json({ error: 'Account is already linked to an employee record' });
      }
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const linkRes = await client.query(
          "UPDATE emp_info SET username = $1 WHERE id = $2 AND (username IS NULL OR username = '') RETURNING id",
          [req.user.username, myid]
        );
        if (linkRes.rowCount === 0) {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'Employee record not found or already linked' });
        }
        await client.query('UPDATE users SET linked = $1 WHERE username = $2', [1, req.user.username]);
        await client.query('COMMIT');
        req.user.linked = 1;
        return res.status(200).send('تم تحديث البيانات');
      } catch (txErr) {
        await client.query('ROLLBACK').catch(() => {});
        throw txErr;
      } finally {
        client.release();
      }
    }
    default:
      return res.status(400).json({ error: 'Invalid update type' });
  }
}));

router.post('/api/upload', ensureLoggedIn, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  return res.status(200).send(req.file.filename);
});

router.post('/api/dupload', ensureLoggedIn, (req, res) => {
  const rawName = req.body.name;
  if (typeof rawName !== 'string' || !rawName) {
    return res.status(400).json({ error: 'Missing file name' });
  }
  const userDir = resolveUserUploadDir(req);
  const filePath = path.resolve(userDir, path.basename(rawName));
  if (!filePath.startsWith(userDir + path.sep)) {
    return res.status(400).json({ error: 'Invalid file path' });
  }
  fs.unlink(filePath, (err) => {
    if (err) {
      if (err.code === 'ENOENT') {
        return res.status(404).json({ error: 'File not found' });
      }
      return res.status(500).json({ error: 'Failed to delete file' });
    }
    return res.status(200).send('file deleted successfully');
  });
});

router.post('/api/search', ensureLoggedIn, asyncHandler(async (req, res) => {
  const raw = typeof req.body.search === 'string' ? req.body.search.trim().slice(0, 100) : '';
  const search = `${escapeLikePattern(raw)}%`;
  const results = await pool.query(
    "SELECT emp_nam AS label, emp_no AS value FROM emp_info WHERE emp_nam LIKE $1 ESCAPE '\\' LIMIT 25",
    [search]
  );
  return res.status(200).json(results.rows);
}));

router.post('/api/sendbook', ensureLoggedIn, asyncHandler(async (req, res) => {
  const toId = typeof req.body.to_id === 'string' ? req.body.to_id.trim().slice(0, 160) : '';
  const subject = typeof req.body.subject === 'string' ? req.body.subject.trim().slice(0, 300) : '';
  let attachs = '';
  if (typeof req.body.attachs === 'string' && req.body.attachs.trim()) {
    if (req.body.attachs.length > 10000) {
      return res.status(400).json({ error: 'Attachments payload too large' });
    }
    try {
      const parsed = JSON.parse(req.body.attachs);
      if (!Array.isArray(parsed)) {
        return res.status(400).json({ error: 'Invalid attachments format' });
      }
      attachs = JSON.stringify(parsed.filter((item) => typeof item === 'string').slice(0, 50));
    } catch {
      return res.status(400).json({ error: 'Invalid attachments JSON' });
    }
  }

  if (!toId || !subject) {
    return res.status(400).json({ error: 'Recipient and subject are required' });
  }

  await pool.query(
    'INSERT INTO mailpdf (to_id, subject, attachments, from_name, from_id) VALUES ($1, $2, $3, $4, $5)',
    [toId, subject, attachs, req.user.name, req.user.username]
  );
  return res.status(200).send('تم ارسال الكتاب');
}));

router.get('/api/links', ensureLoggedIn, asyncHandler(async (req, res) => {
  const raw = typeof req.query.term === 'string' ? req.query.term.trim().slice(0, 100) : '';
  const term = `${escapeLikePattern(raw)}%`;
  const results = await pool.query(
    "SELECT emp_nam AS label, id AS value FROM emp_info WHERE emp_nam LIKE $1 ESCAPE '\\' AND (username IS NULL OR username = '') LIMIT 25",
    [term]
  );
  return res.json(results.rows);
}));

router.get('/', (req, res) => {
  if (!req.user) {
    return res.render('home');
  }
  const role = resolveUserRole(req.user);
  const menuPartial = (MENU_BY_ROLE.get(role) || 'emp_menu.ejs').replace(/\.ejs$/, '');
  res.locals.filter = null;
  const safeUser = {
    name: '',
    email: '',
    picture: '',
    position: '',
    linked: 0,
    ...req.user,
  };
  return res.render('index', { user: safeUser, menuPartial });
});

module.exports = router;
