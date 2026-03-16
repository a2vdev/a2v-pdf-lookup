/**
 * CLI entry point. Usage: npm run invoke -- <file_key>
 * Extracts file_key from process.argv and calls getFileUrl.
 */

require('dotenv').config();
const { getFileUrl } = require('./getFileUrl');

const args = process.argv.slice(2);
const fileKey = args[0];

if (!fileKey) {
  console.error('Usage: npm run invoke -- <file_key>');
  process.exit(1);
}

console.log('[invoke] args:', args);
console.log('[invoke] file_key:', fileKey);

(async () => {
  const res = await getFileUrl({ file_key: fileKey });
  console.log(JSON.stringify(JSON.parse(res.body), null, 2));
})();
