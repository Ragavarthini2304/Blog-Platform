const path = require('node:path');
const { openDatabase } = require('./db');
const { createApp } = require('./app');
const { seed, addCovers } = require('./seed');

const port = Number(process.env.PORT) || 3000;
const dbFile = path.resolve(__dirname, '..', process.env.DB_FILE || 'data/blogspace.db');

async function main() {
  const db = openDatabase(dbFile);
  // On a new, empty database, add sample blogs so the home page is not blank.
  const uploadDir = path.join(path.dirname(dbFile), 'uploads');
  if (process.env.NODE_ENV !== 'production' || process.env.SEED_DEMO === 'true') {
    if (!db.prepare('SELECT 1 FROM posts').get()) await seed(db);
    addCovers(db, uploadDir);
  }
  createApp(db, { uploadDir }).listen(port, () => {
    console.log(`Blog platform running at http://localhost:${port}`);
  });
}

main();
