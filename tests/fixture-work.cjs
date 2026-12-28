const { after } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

// A test owns only the directory it created. Never sweep neighbouring runs.
module.exports = function fixtureWork(prefix) {
  if (!/^[a-z-]+-$/.test(prefix)) throw new Error('Invalid fixture name');
  const root = fs.realpathSync(path.join(__dirname, '..'));
  const work = path.join(root, 'work');
  fs.mkdirSync(work, { recursive: true });
  if (path.relative(work, fs.realpathSync(work))) throw new Error('Unexpected work directory');
  const dir = fs.mkdtempSync(path.join(work, prefix));
  const original = fs.lstatSync(dir, { bigint: true });
  after(() => {
    if (!fs.existsSync(dir)) return;
    const current = fs.lstatSync(dir, { bigint: true });
    if (!current.isDirectory() || current.dev !== original.dev || current.ino !== original.ino ||
        path.relative(dir, fs.realpathSync(dir)) || path.dirname(dir) !== work) {
      throw new Error('Temporary directory changed during the test');
    }
    fs.rmSync(dir, { recursive: true, maxRetries: 5, retryDelay: 100 });
  });
  return dir;
};
