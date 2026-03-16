# doc-js

Standalone serverless JS that mirrors selected Laravel API behaviour. Right now: **getFileUrl** (Product QR Code → public file URL).

**Structure:**

| File | Role |
|------|------|
| `index.js` | Lambda/URL entry – extracts `file_key` from GET query, POST body, or path params; calls `getFileUrl`; logs request data for debugging |
| `invoke.js` | CLI entry – reads `file_key` from `process.argv`; calls `getFileUrl`; logs args for debugging |
| `getFileUrl.js` | Business logic only – accepts `{ file_key }`, returns `{ statusCode, headers, body }` |

Copy the folder elsewhere, run `npm install`; no Laravel required.

---

## getFileUrl

Same behaviour as `ProductQRCodeController::getFileUrl`: resolve a public URL for a Product QR Code by its user-searchable `file_key`. Validates input, looks up `product_qr_codes`, normalizes any `tmp/` S3 path to `public-qr-codes/`, checks the object exists, increments `views`, and returns the URL and model data.

### Request

- **GET:** `?file_key=user-searchable-key.pdf`
- **POST:** `Content-Type: application/json`, body: `{ "file_key": "user-searchable-key.pdf" }`
- `file_key` is required (string); same value users scan or type to find the file.

### Response (success)

- **Status:** 200  
- **Body:**

```json
{
  "success": true,
  "data": {
    "qr_code": { "id": 1, "name": "...", "file_key": "...", "s3_path": "...", "views": 2, ... },
    "file_key": "user-searchable-key.pdf",
    "s3_path": "public-qr-codes/user-searchable-key.pdf",
    "file_url": "https://bucket.s3.region.amazonaws.com/public-qr-codes/..."
  }
}
```

### Response (errors)

| Status | When |
|--------|------|
| 422 | Missing or invalid `file_key`, or invalid JSON (POST). |
| 404 | No row for that `file_key`, or file missing in S3. |
| 500 | DB connection failed, or `s3_path` missing for the row. |

Body shape: `{ "success": false, "message": "...", "errors": { ... } }` (errors only on validation).

---

## Environment variables

Set these where the function runs (e.g. `.env`, Lambda env).

| Variable | Required | Purpose |
|----------|----------|---------|
| `DB_HOST` | Yes | MySQL host (defaults to `127.0.0.1` in code) |
| `DB_PORT` | No | MySQL port (default `3306`) |
| `DB_USERNAME` | Yes | MySQL user |
| `DB_PASSWORD` | Yes | MySQL password |
| `DB_DATABASE` | Yes | MySQL database name |
| `AWS_ACCESS_KEY_ID` | Yes | S3 access key |
| `AWS_SECRET_ACCESS_KEY` | Yes | S3 secret key |
| `AWS_DEFAULT_REGION` or `AWS_REGION` | Yes | S3 region (e.g. `us-east-1`) |
| `AWS_BUCKET` | Yes | S3 bucket name |
| `AWS_URL` | No | Custom base URL for public links (e.g. CDN); if set, `file_url` uses this instead of default S3 URL |
| `AWS_ENDPOINT` | No | Custom S3 endpoint |

See `.env.example` for a template. Do not commit `.env` or secrets.

---

## Local run

```bash
npm install
```

**CLI (invoke)** – pass `file_key` as first argument (logs args to console):

```bash
npm run invoke -- your-file-key.pdf
```

**HTTP server** – GET `?file_key=…` or POST JSON body (no debug logs):

```bash
npm run serve
# then open http://localhost:3333?file_key=your-file-key.pdf
```

**Direct call** (e.g. from another script):

```js
const { getFileUrl } = require('./getFileUrl');
const result = await getFileUrl({ file_key: 'your-file-key.pdf' });
// result: { statusCode, headers, body }
```

---

## Deploy (AWS Lambda)

- **Entry:** `index.handler` – `index.js` reads the API Gateway event, extracts `file_key` from GET query, POST body, or path parameters, logs request data to CloudWatch, and calls `getFileUrl({ file_key })`.
- Use **Lambda proxy integration** in API Gateway so the request (including query string) is passed to Lambda.

### Deployment package (.zip)

1. **Install dependencies:**  
   `npm install`

2. **Create the zip** so the **root** contains `index.js`, `getFileUrl.js`, and `node_modules/`. Do **not** include `.env`, `invoke.js`, `serve.js`, or other dev-only files.

   - **Windows:** run `deploy.bat` (uses `tar`; creates `deploy.zip` in the project folder).
   - **Linux / WSL / Git Bash:**  
     `tar -a -c -f deploy.zip index.js getFileUrl.js node_modules`  
     or `zip -r deploy.zip index.js getFileUrl.js node_modules`

   Build on **Linux** (e.g. WSL) if you use native modules (e.g. `mysql2`); Lambda runs on Amazon Linux.

3. **Upload** `deploy.zip` in the Lambda console (Code → Upload from → .zip file) or:  
   `aws lambda update-function-code --function-name YOUR_FUNCTION_NAME --zip-file fileb://deploy.zip`

### Lambda configuration

- **Handler:** `index.handler`
- **Runtime:** Node 18.x or 20.x
- **Env vars:** Set all `DB_*` and `AWS_*` in the Lambda configuration (or use IAM role for S3 and Secrets Manager for DB).
- **Timeout:** At least 10 seconds.
- **VPC:** If the database is in a VPC, put the Lambda in the same VPC and subnets with DB access.
- **IAM:** Execution role needs at least `s3:GetObject`, `s3:HeadObject`, `s3:CopyObject`, `s3:DeleteObject`, `s3:PutObjectAcl` on the bucket.

### Debug logs

In CloudWatch, each invocation logs from `index.js`: `httpMethod`, `queryStringParameters`, `body` (parsed), `pathParameters`, `args`, and the extracted `file_key`.

---

## Other platforms

**Vercel (API route)** – extract `file_key` from query or body, then call the core:

```js
const { getFileUrl } = require('./getFileUrl');
module.exports = async (req, res) => {
  const file_key = req.query.file_key || (req.body && req.body.file_key);
  const r = await getFileUrl({ file_key });
  res.status(r.statusCode).setHeader('Content-Type', 'application/json').send(r.body);
};
```

**Netlify Functions** – same idea: build `file_key` from `event.queryStringParameters` or `event.body`, then `getFileUrl({ file_key })`.

---

## Dependencies

- `@aws-sdk/client-s3` – S3 Head, Copy, Delete, ACL.
- `mysql2` – MySQL connection for `product_qr_codes` table.

No Laravel or PHP required.
