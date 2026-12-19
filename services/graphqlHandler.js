const pool = require('../db');

let postgraphileHandler = null;
let postgraphileInitPromise = null;

async function getPostgraphileHandler() {
  if (!pool.hasPostgresConfig) {
    return null;
  }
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
      console.warn('[GraphQL] PostGraphile disabled:', err && err.message ? err.message : err);
      postgraphileInitPromise = null;
      return null;
    });
  }
  return postgraphileInitPromise;
}

module.exports = { getPostgraphileHandler };
