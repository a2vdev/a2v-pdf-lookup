/** Local HTTP server for getFileUrl. GET/POST with file_key (query or JSON body). */
require('dotenv').config();
const http = require('http');
const { getFileUrl } = require('./getFileUrl');

const PORT = process.env.PORT || 3333;

const server = http.createServer(async (req, res) => {
  let body = {};
  if (req.method === 'GET') {
    const u = new URL(req.url || '', `http://localhost:${PORT}`);
    const fileKey = u.searchParams.get('file_key');
    if (fileKey) body = { file_key: fileKey };
  } else if (req.method === 'POST') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('utf8');
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        res.writeHead(422, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: false, message: 'Invalid JSON' }));
      }
    }
  } else {
    res.writeHead(405, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ success: false, message: 'Method not allowed' }));
  }

  const result = await getFileUrl({ file_key: body.file_key });
  res.writeHead(result.statusCode, result.headers);
  res.end(result.body);
});

server.listen(PORT, () => {
  console.log(`http://localhost:${PORT}  GET ?file_key=…  POST {"file_key":"…"}`);
});
