require('dotenv/config');
require('ts-node/register/transpile-only');

const express = require('express');
const bcrypt = require('bcrypt');
const { DatabaseConnection } = require('../src/core/helpers/DatabaseConnection');
const { Utilisateur } = require('../src/modules/auth/models/Utilisateur');
const authRouter = require('../src/modules/auth/routers/AuthRouter').default;

const EXPECTED_DATABASE = 'easyecole_perf_synthetic_20261213';
const EXPECTED_PORT = 3001;
const HASH_MODE = process.env.PERF_HASH_MODE || 'async';
const databaseHost = String(process.env.DB_HOST || '').replace(/^\[|\]$/g, '').toLowerCase();
const databasePort = Number(process.env.DB_PORT || 3306);

if (process.env.NODE_ENV !== 'development') {
  throw new Error('Local registration harness requires NODE_ENV=development.');
}
if (process.env.DB_NAME !== EXPECTED_DATABASE) {
  throw new Error(`Refusing to run unless DB_NAME=${EXPECTED_DATABASE}.`);
}
if (!['localhost', '127.0.0.1', '::1'].includes(databaseHost) || databasePort !== 3307) {
  throw new Error('Refusing to connect unless the database is the local WAMP listener on port 3307.');
}
if (!['async', 'sync'].includes(HASH_MODE)) {
  throw new Error('PERF_HASH_MODE must be "async" or "sync".');
}
if (HASH_MODE === 'sync') {
  bcrypt.hash = (password, rounds) => bcrypt.hashSync(password, rounds);
}

async function ensureUserLookupIndexes(sequelize) {
  const [rows] = await sequelize.query('SHOW INDEX FROM `aut_utilisateurs`');
  for (const column of ['email', 'identifiant']) {
    const alreadyIndexed = rows.some((row) =>
      row.Column_name === column && Number(row.Non_unique) === 0
    );
    if (!alreadyIndexed) {
      await sequelize.query(
        `CREATE UNIQUE INDEX \`uq_aut_utilisateurs_${column}\` ON \`aut_utilisateurs\` (\`${column}\`)`
      );
    }
  }
}

async function start() {
  const sequelize = DatabaseConnection.getInstance().sequelize;
  await sequelize.authenticate();
  await Utilisateur.sync();
  const [nonSyntheticRows] = await sequelize.query(
    "SELECT COUNT(*) AS count FROM `aut_utilisateurs` WHERE `email` NOT LIKE 'perf-%@example.invalid'"
  );
  if (Number(nonSyntheticRows[0].count) > 0) {
    throw new Error('Refusing to run: the isolated user table contains non-synthetic accounts.');
  }
  await ensureUserLookupIndexes(sequelize);

  const app = express();
  app.use(express.json({ limit: '16kb' }));
  app.use('/api/v1/auth', authRouter);

  const server = app.listen(EXPECTED_PORT, '::1', () => {
    console.log(`Local registration harness ready on http://[::1]:${EXPECTED_PORT}`);
  });

  const close = () => server.close(async () => {
    await sequelize.close();
    process.exit(0);
  });
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
}

start().catch((error) => {
  console.error('Local registration harness failed to start:', error.message);
  process.exitCode = 1;
});
