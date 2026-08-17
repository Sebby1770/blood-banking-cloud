const { Sequelize } = require('sequelize');

const databaseUrl = process.env.DATABASE_URL || 'sqlite:./blood_bank.sqlite';

function sqliteStorage(url) {
  let file = url.replace(/^sqlite:(?:\/\/)?/, '');
  if (file.indexOf('localhost/') === 0) file = file.slice('localhost/'.length);
  return file || './blood_bank.sqlite';
}

const isSqlite = databaseUrl.indexOf('sqlite') === 0;

// Sequelize 3 parses `sqlite:./file.db` as host=".", which cannot be opened.
// Pass `storage` so local/docker SQLite URLs actually create a file.
const sequelize = new Sequelize(databaseUrl, {
  logging: false,
  dialect: isSqlite ? 'sqlite' : undefined,
  storage: isSqlite ? sqliteStorage(databaseUrl) : undefined,
  dialectOptions: databaseUrl.startsWith('postgres')
    ? { ssl: { require: true, rejectUnauthorized: false } }
    : {},
});

module.exports = { sequelize };
