const { Pool } = require('pg');
const { parse: parsePgConnectionString } = require('pg-connection-string');

let configWarning = null;

const tryExtractDirectPostgresUrlFromPrisma = (rawUrl) => {
  try {
    const parsed = new URL(rawUrl);
    const apiKey = parsed.searchParams.get('api_key');
    if (!apiKey) return null;

    const candidates = [apiKey];
    if (apiKey.split('.').length === 3) {
      candidates.push(apiKey.split('.')[1]);
    }

    for (const token of candidates) {
      try {
        const normalized = token.replace(/-/g, '+').replace(/_/g, '/');
        const decoded = Buffer.from(normalized, 'base64').toString('utf8');
        const json = JSON.parse(decoded);
        const direct = json && (json.databaseUrl || json.directUrl || json.url);
        if (typeof direct === 'string' && /^postgres(?:ql)?:\/\//i.test(direct.trim())) {
          return direct.trim();
        }
      } catch {
        // Ignore non-JSON tokens
      }
    }
  } catch {
    // Ignore malformed URLs
  }
  return null;
};

const isLocalPgHost = (host) => {
  const normalized = String(host || '').trim().toLowerCase();
  return (
    !normalized ||
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized.startsWith('/')
  );
};

const buildSslOption = (host, sslmode, existingSsl) => {
  const mode = String(sslmode || '').trim().toLowerCase();
  if (mode === 'disable' || existingSsl === false) {
    return false;
  }
  if (isLocalPgHost(host) && !mode && !existingSsl) {
    return false;
  }
  const baseSsl = existingSsl && typeof existingSsl === 'object' ? { ...existingSsl } : {};
  const strict = mode === 'verify-full' || process.env.PG_SSL_REJECT_UNAUTHORIZED === 'true';
  return {
    ...baseSsl,
    rejectUnauthorized: strict,
  };
};

const getCloudSqlConfig = () => {
  const host = typeof process.env.SQL_HOST === 'string' ? process.env.SQL_HOST.trim() : '';
  const database = typeof process.env.SQL_DB_NAME === 'string' ? process.env.SQL_DB_NAME.trim() : '';
  const user = typeof process.env.SQL_USER === 'string' ? process.env.SQL_USER.trim() : '';
  const password = typeof process.env.SQL_PASSWORD === 'string' ? process.env.SQL_PASSWORD : '';

  if (!host || !database || !user || !password) {
    return null;
  }

  return {
    host,
    database,
    user,
    password,
    ssl: false,
  };
};

const getPgConfig = () => {
  const cloudSqlConfig = getCloudSqlConfig();
  if (cloudSqlConfig) {
    return cloudSqlConfig;
  }

  const rawDatabaseUrl = typeof process.env.DATABASE_URL === 'string' ? process.env.DATABASE_URL.trim() : '';

  if (rawDatabaseUrl) {
    let connectionString = rawDatabaseUrl;

    if (/^prisma(?:\+postgres)?:\/\//i.test(connectionString)) {
      const extracted = tryExtractDirectPostgresUrlFromPrisma(connectionString);
      if (extracted) {
        connectionString = extracted;
      } else {
        configWarning =
          'DATABASE_URL uses a Prisma Accelerate URL (prisma+postgres://), which is incompatible with PostgreSQL TCP drivers. Set DATABASE_URL to the Direct TCP connection string (postgres://...) from prisma.io.';
        console.error(`[DB] ${configWarning}`);
        return null;
      }
    }

    if (!/^postgres(?:ql)?:\/\//i.test(connectionString)) {
      configWarning = 'DATABASE_URL must start with postgres:// or postgresql://.';
      console.error(`[DB] ${configWarning}`);
      return null;
    }

    try {
      let normalizedUrl = connectionString;
      try {
        const parsedUrl = new URL(connectionString);
        const mode = (parsedUrl.searchParams.get('sslmode') || '').toLowerCase();
        if ((mode === 'require' || mode === 'prefer') && !parsedUrl.searchParams.has('uselibpqcompat')) {
          parsedUrl.searchParams.set('uselibpqcompat', 'true');
          normalizedUrl = parsedUrl.toString();
        }
      } catch {
        // Fall back to raw connectionString if URL constructor cannot parse special socket syntax
      }

      const parsed = parsePgConnectionString(normalizedUrl);
      const portNum = parsed.port ? Number(parsed.port) : 5432;
      const ssl = buildSslOption(parsed.host, parsed.sslmode, parsed.ssl);

      return {
        user: parsed.user || undefined,
        password: parsed.password || undefined,
        host: parsed.host || 'localhost',
        port: Number.isFinite(portNum) && portNum > 0 ? portNum : 5432,
        database: parsed.database || 'postgres',
        ssl,
      };
    } catch (err) {
      configWarning = `Invalid DATABASE_URL format: ${err.message}`;
      console.error(`[DB] ${configWarning}`);
      return null;
    }
  }

  const database = process.env.POSTGRESQL_DATABASE || process.env.POSRGRESQL_DATABASE;
  if (!database) {
    return null;
  }

  const host = process.env.POSTGRESQL_HOST || 'localhost';
  const port = Number(process.env.POSTGRESQL_PORT || process.env.POSRGRESQL_PORT || 5432);
  return {
    user: process.env.POSTGRESQL_USER || process.env.POSRGRESQL_USER,
    host,
    database,
    password: process.env.POSTGRESQL_PASSWORD || process.env.POSRGRESQL_PASSWORD,
    port: Number.isFinite(port) && port > 0 ? port : 5432,
    ssl: buildSslOption(host, process.env.PGSSLMODE, undefined),
  };
};

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "session" (
    "sid" VARCHAR NOT NULL COLLATE "default",
    "sess" JSON NOT NULL,
    "expire" TIMESTAMP(6) NOT NULL,
    CONSTRAINT "session_pkey" PRIMARY KEY ("sid")
  );`,
  `CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");`,
  `CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    uid TEXT,
    name TEXT,
    email TEXT,
    username TEXT UNIQUE,
    picture TEXT,
    position TEXT DEFAULT '',
    department_id INTEGER,
    permission INTEGER DEFAULT 0,
    linked INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS uid TEXT;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_uid ON users (uid) WHERE uid IS NOT NULL;`,
  `CREATE TABLE IF NOT EXISTS departments (
    id SERIAL PRIMARY KEY,
    department_id INTEGER UNIQUE,
    department TEXT,
    manager TEXT,
    comanager TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS emp_info (
    id SERIAL PRIMARY KEY,
    emp_no INTEGER,
    emp_nam TEXT,
    emp_name0 TEXT,
    emp_name1 TEXT,
    emp_name2 TEXT,
    emp_name3 TEXT,
    emp_name4 TEXT,
    emp_id TEXT,
    emp_dep TEXT,
    emp_type TEXT,
    emp_dat TEXT,
    re_emp_dat TEXT,
    ret_dat TEXT,
    job_indep TEXT,
    birth_dat TEXT,
    mar_status TEXT,
    religion TEXT,
    sex INTEGER,
    email TEXT,
    "Email" TEXT,
    mobile TEXT,
    address TEXT,
    hous_no TEXT,
    st_no TEXT,
    av_no TEXT,
    salary TEXT,
    vac_credit TEXT,
    projects TEXT,
    rating INTEGER,
    degree TEXT,
    photo TEXT,
    username TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS salary_info (
    id SERIAL PRIMARY KEY,
    emp_no INTEGER,
    username TEXT,
    fname TEXT,
    mname TEXT,
    tname TEXT,
    designation TEXT,
    bsalary NUMERIC DEFAULT 0,
    "IBAN" TEXT,
    marital_allow NUMERIC DEFAULT 0,
    child_allow NUMERIC DEFAULT 0,
    degree_allow NUMERIC DEFAULT 0,
    position_allow NUMERIC DEFAULT 0,
    risk_allow NUMERIC DEFAULT 0,
    extra_allow NUMERIC DEFAULT 0,
    monitor_allow NUMERIC DEFAULT 0,
    university_allow NUMERIC DEFAULT 0,
    fixed_allow NUMERIC DEFAULT 0,
    geopos_allow NUMERIC DEFAULT 0,
    printing_allow NUMERIC DEFAULT 0,
    skill_allow NUMERIC DEFAULT 0,
    technical_allow NUMERIC DEFAULT 0,
    presidental_allow NUMERIC DEFAULT 0,
    engineering_allow NUMERIC DEFAULT 0,
    external_allow NUMERIC DEFAULT 0,
    other_allow NUMERIC DEFAULT 0,
    tax NUMERIC DEFAULT 0,
    total_allow NUMERIC DEFAULT 0,
    deduction NUMERIC DEFAULT 0,
    net_salary NUMERIC DEFAULT 0
  );`,
  `CREATE TABLE IF NOT EXISTS mailpdf (
    id SERIAL PRIMARY KEY,
    to_id TEXT,
    from_id TEXT,
    from_name TEXT,
    subject TEXT,
    date TIMESTAMPTZ DEFAULT NOW(),
    docnom TEXT,
    docdate TEXT,
    file_name TEXT,
    attachments TEXT,
    photo TEXT,
    star INTEGER DEFAULT 0
  );`,
  `CREATE TABLE IF NOT EXISTS leaves (
    id SERIAL PRIMARY KEY,
    employee TEXT,
    "leave-type" TEXT,
    leavetype TEXT,
    reason TEXT,
    days INTEGER,
    starting_at TEXT,
    ending_on TEXT,
    time_added TIMESTAMPTZ DEFAULT NOW(),
    action INTEGER DEFAULT 0,
    actions JSONB[] DEFAULT '{}'::JSONB[]
  );`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    destination TEXT,
    data TEXT,
    read INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );`,
  `CREATE TABLE IF NOT EXISTS fcm_topics (
    id SERIAL PRIMARY KEY,
    topic TEXT UNIQUE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );`,
];

const isCloudSql = Boolean(getCloudSqlConfig());
const pgConfig = getPgConfig();
const hasPostgresConfig = Boolean(pgConfig);

let pool;
let schemaReady = isCloudSql;
let schemaInitPromise = null;
let schemaCooldownUntil = 0;

if (hasPostgresConfig) {
  pool = new Pool({
    ...pgConfig,
    max: process.env.VERCEL ? 5 : 10,
    idleTimeoutMillis: process.env.VERCEL ? 10000 : 30000,
    connectionTimeoutMillis: process.env.VERCEL ? 3000 : 12000,
    query_timeout: process.env.VERCEL ? 4000 : 30000,
  });
  pool.on('error', (err) => {
    console.error('[DB] Unexpected idle client error:', err.message);
  });
} else {
  if (!configWarning) {
    console.warn('[AI Studio] PostgreSQL not configured — using in-memory mock pool');
  }
  const query = (text, params, cb) => {
    const callback = typeof params === 'function' ? params : cb;
    const result = { rows: [], rowCount: 0 };
    if (typeof callback === 'function') {
      process.nextTick(() => callback(null, result));
      return;
    }
    return Promise.resolve(result);
  };
  pool = {
    query,
    connect: async () => ({ query, release: () => {} }),
    end: async () => {},
  };
}

const runSchemaSetup = async () => {
  if (!hasPostgresConfig || isCloudSql) {
    schemaReady = true;
    return { ok: true, skipped: true };
  }

  const maxAttempts = process.env.VERCEL ? 1 : 2;
  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let client;
    try {
      client = await pool.connect();
      try {
        await client.query(SCHEMA_STATEMENTS.join('\n'));
      } catch (batchErr) {
        // Fallback statement-by-statement so optional ALTER/INDEX statements don't block core tables
        for (const statement of SCHEMA_STATEMENTS) {
          try {
            await client.query(statement);
          } catch (stmtErr) {
            if (!/^(ALTER TABLE|CREATE UNIQUE INDEX)/i.test(statement.trim())) {
              throw stmtErr;
            }
            console.warn('[DB] Optional migration statement skipped:', stmtErr.message);
          }
        }
      }
      schemaReady = true;
      return { ok: true };
    } catch (err) {
      lastError = err;
      console.error(`[DB] Schema bootstrap attempt ${attempt} failed:`, err.code || '', err.message);
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
    } finally {
      if (client && typeof client.release === 'function') {
        client.release();
      }
    }
  }

  schemaReady = false;
  return { ok: false, error: lastError };
};

pool.ensureSchema = () => {
  if (schemaReady) {
    return Promise.resolve({ ok: true });
  }
  if (schemaCooldownUntil && Date.now() < schemaCooldownUntil) {
    return Promise.resolve({ ok: false, skippedCooldown: true });
  }
  if (!schemaInitPromise) {
    schemaInitPromise = runSchemaSetup().then((res) => {
      if (!res.ok) {
        schemaInitPromise = null;
        schemaCooldownUntil = Date.now() + (process.env.VERCEL ? 30000 : 5000);
      } else {
        schemaCooldownUntil = 0;
      }
      return res;
    });
  }
  return schemaInitPromise;
};

pool.isSchemaReady = () => schemaReady;
pool.isCloudSql = isCloudSql;
pool.hasPostgresConfig = hasPostgresConfig;
pool.pgConfig = pgConfig;
pool.configWarning = configWarning;

module.exports = pool;
