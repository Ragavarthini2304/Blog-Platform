// Sample blogs. Added automatically on first start, or by running: npm run seed
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { openDatabase } = require('./db');
const { hashPassword } = require('./auth');
const { saveImage } = require('./content');

// [category, title, sub title, introduction, [[heading, paragraph], ...]]
const SAMPLES = [
  ['Lifestyle', 'A step by step guide to manage your lifestyle', 'Small habits that make a big difference',
    'A balanced life is built from small choices repeated every day. You do not need to change everything at once.',
    [['1. Set clear goals', 'Write down two or three things you want to improve. Make each one specific, such as walking for twenty minutes after dinner.'],
      ['2. Build a daily routine', 'Fixed times for waking, working and resting reduce the number of decisions you make. Plan tomorrow before you finish today.'],
      ['3. Review every week', 'Look at what worked and what did not. Adjust the plan instead of giving it up.']]],
  ['Startup', 'How to create an effective startup roadmap', 'Turn an idea into a clear plan',
    'A roadmap shows what your team will build, why it matters and in what order. It keeps everyone working towards the same result.',
    [['1. Define the problem', 'Talk to the people you want to help. A clear problem is more useful than a long list of features.'],
      ['2. Plan small milestones', 'Start with the smallest version that solves the problem. Give each milestone an owner and a target date.'],
      ['3. Learn and update', 'Collect feedback after every release and change the roadmap when the evidence changes.']]],
  ['Technology', 'Learning new technology to boost your career', 'Pick one skill and build with it',
    'Technology changes quickly, and trying to learn everything at once leads to confusion. Steady, focused practice works better.',
    [['1. Choose one skill', 'Pick a skill that matches the work you want to do, such as building REST APIs or designing databases.'],
      ['2. Build a real project', 'A working project teaches you how the parts connect, including errors, testing and deployment.'],
      ['3. Share your work', 'Publish your code and explain your decisions. Writing about a topic shows what you still need to learn.']]],
  ['Technology', 'Getting the most out of apps and software', 'Use fewer tools, and use them well',
    'Most of us install many apps and use only a small part of each. A simpler setup saves time and attention.',
    [['1. Remove what you do not use', 'Fewer apps mean fewer notifications, updates and accounts to protect.'],
      ['2. Learn the shortcuts', 'A few keyboard shortcuts in the tools you open daily can save many clicks.'],
      ['3. Protect your accounts', 'Use a password manager, turn on two-step verification and install updates.']]],
  ['Finance', 'Budgeting basics for beginners', 'Know where your money goes',
    'A budget is a plan for your money. It helps you pay for what you need and save for what you want.',
    [['1. Track your spending', 'Record every expense for one month and group them into needs, wants and savings.'],
      ['2. Set limits', 'Decide how much each group can use before the month begins.'],
      ['3. Save first', 'Move your savings aside as soon as you receive income, even if the amount is small.']]],
  ['Startup', 'Doing more with limited resources', 'Focus is a startup advantage',
    'Small teams cannot do everything, so choosing well matters more than moving in every direction.',
    [['1. Pick one priority', 'Agree on the single result that matters most this month.'],
      ['2. Use simple tools', 'Start with free or low-cost tools and upgrade only when they slow you down.'],
      ['3. Measure results', 'Track a few numbers that show whether customers find your product useful.']]],
  ['Lifestyle', 'Why travel changes how you think', 'New places, new questions',
    'Travel takes you out of familiar routines and shows you other ways of living, even on a short trip nearby.',
    [['1. Stay curious', 'Ask people about their food, language and daily life, and listen carefully.'],
      ['2. Handle surprises', 'Delays and wrong turns build patience and problem-solving.'],
      ['3. Bring it home', 'Write down what you noticed and try one new idea in your own routine.']]],
  ['Finance', 'Understanding simple and compound interest', 'Two ideas worth knowing early',
    'Interest is the cost of borrowing money, or the reward for saving it. How it is calculated makes a real difference.',
    [['1. Simple interest', 'It is calculated only on the original amount. At 10% a year, 1,000 rupees earns 100 rupees each year.'],
      ['2. Compound interest', 'It is calculated on the amount plus earlier interest. At 10% a year, 1,000 rupees becomes 1,210 rupees after two years.'],
      ['3. Why time matters', 'The longer money compounds, the faster it grows. The same applies to unpaid debt.']]],
];

const toHtml = (intro, sections) => `<p>${intro}</p>${sections.map(([h, p]) => `<h2>${h}</h2><p>${p}</p>`).join('')}`;

// Does nothing if the demo author already exists, so deleted samples stay deleted.
async function seed(db) {
  if (db.prepare("SELECT 1 FROM users WHERE email = 'demo@example.com' OR username = 'demo'").get()) return false;
  const chosen = process.env.DEMO_PASSWORD?.length >= 8 ? process.env.DEMO_PASSWORD : null;
  const password = chosen || crypto.randomBytes(6).toString('hex');
  const hash = await hashPassword(password);
  const user = db.prepare("INSERT INTO users (username, email, password_hash) VALUES ('demo', 'demo@example.com', ?)").run(hash);
  const insert = db.prepare('INSERT INTO posts (user_id, category, title, subtitle, content, published) VALUES (?, ?, ?, ?, ?, 1)');
  for (const [category, title, subtitle, intro, sections] of SAMPLES) {
    insert.run(user.lastInsertRowid, category, title, subtitle, toHtml(intro, sections));
  }
  const shown = chosen ? 'the value of DEMO_PASSWORD' : `${password}\n(Save it now. It is not shown again.)`;
  console.log(`Added ${SAMPLES.length} sample blogs.\nDemo login: demo@example.com\nPassword: ${shown}`);
  return true;
}

// Gives sample blogs without a cover their picture: seed-images/1.jpg belongs to the first sample, and so on.
// Covers you have uploaded yourself are never replaced.
function addCovers(db, uploadDir) {
  const find = db.prepare(`SELECT p.id FROM posts p JOIN users u ON u.id = p.user_id
    WHERE u.email = 'demo@example.com' AND p.title = ? AND p.image IS NULL`);
  const update = db.prepare('UPDATE posts SET image = ? WHERE id = ?');
  let added = 0;
  SAMPLES.forEach(([, title], index) => {
    const post = find.get(title);
    const file = path.join(__dirname, 'seed-images', `${index + 1}.jpg`);
    if (!post || !fs.existsSync(file)) return;
    update.run(saveImage(uploadDir, `data:image/jpeg;base64,${fs.readFileSync(file, 'base64')}`), post.id);
    added += 1;
  });
  return added;
}

module.exports = { seed, addCovers };

if (require.main === module) {
  const dbFile = path.resolve(__dirname, '..', process.env.DB_FILE || 'data/blogspace.db');
  const db = openDatabase(dbFile);
  seed(db).then((added) => {
    if (!added) console.log('Sample data was already added.');
    addCovers(db, path.join(path.dirname(dbFile), 'uploads'));
  });
}
