/**
 * getFileUrl – business logic only. Resolves a public URL for a Product QR Code by file_key.
 * Input: { file_key } (string). Returns: { statusCode, headers, body }.
 */

const { S3Client, CopyObjectCommand, DeleteObjectCommand, PutObjectAclCommand } = require('@aws-sdk/client-s3');
const mysql = require('mysql2/promise');

const s3Client = new S3Client({
  region: process.env.AWS_DEFAULT_REGION || process.env.AWS_REGION,
  ...(process.env.AWS_ENDPOINT && { endpoint: process.env.AWS_ENDPOINT }),
});
const Bucket = process.env.AWS_BUCKET;
const AWS_URL = process.env.AWS_URL;

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function getPublicUrl(s3Path) {
  if (AWS_URL) {
    const base = AWS_URL.replace(/\/$/, '');
    const key = s3Path.replace(/^\//, '');
    return `${base}/${key}`;
  }
  return `https://${Bucket}.s3.${process.env.AWS_DEFAULT_REGION || process.env.AWS_REGION || 'us-east-1'}.amazonaws.com/${s3Path}`;
}

async function ensurePublicPath(s3Path) {
  const path = s3Path.replace(/^\//, '');

  if (path.startsWith('tmp/')) {
    const filename = path.split('/').pop();
    const finalKey = `public-qr-codes/${filename}`;

    await s3Client.send(new CopyObjectCommand({
      Bucket,
      CopySource: `${Bucket}/${path}`,
      Key: finalKey,
      ACL: 'public-read',
    }));
    await s3Client.send(new DeleteObjectCommand({ Bucket, Key: path }));
    return finalKey;
  }

  try {
    await s3Client.send(new PutObjectAclCommand({
      Bucket,
      Key: path,
      ACL: 'public-read',
    }));
  } catch (e) {
    // Bucket may have blanket public read; continue
  }
  return path;
}

async function getDbConnection() {
  return mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
  });
}

/**
 * Resolve public URL for a QR code by file_key. Input: { file_key }.
 */
async function getFileUrl({ file_key: fileKey }) {
  if (!fileKey || typeof fileKey !== 'string') {
    return jsonResponse(422, {
      success: false,
      message: 'Validation failed',
      errors: { file_key: ['The file_key field is required.'] },
    });
  }

  let connection;
  try {
    connection = await getDbConnection();
  } catch (err) {
    return jsonResponse(500, {
      success: false,
      message: 'Database connection failed',
    });
  }

  try {
    const [rows] = await connection.execute(
      'SELECT * FROM product_qr_codes WHERE file_key = ? LIMIT 1',
      [fileKey]
    );
    const qrCode = rows[0];

    if (!qrCode) {
      return jsonResponse(404, {
        success: false,
        message: 'Product QR code not found',
      });
    }

    let s3Path = qrCode.s3_path;
    if (!s3Path) {
      return jsonResponse(500, {
        success: false,
        message: 'Missing s3_path for this QR code',
      });
    }

    if (s3Path.startsWith('tmp/')) {
      const corrected = await ensurePublicPath(s3Path);
      await connection.execute(
        'UPDATE product_qr_codes SET s3_path = ? WHERE id = ?',
        [corrected, qrCode.id]
      );
      s3Path = corrected;
    }

    const fileUrl = getPublicUrl(s3Path);

    await connection.execute(
      'UPDATE product_qr_codes SET views = views + 1 WHERE id = ?',
      [qrCode.id]
    );

    const updated = { ...qrCode, s3_path: s3Path, views: (qrCode.views || 0) + 1 };

    return jsonResponse(200, {
      success: true,
      data: {
        qr_code: updated,
        file_key: updated.file_key,
        s3_path: s3Path,
        file_url: fileUrl,
      },
    });
  } finally {
    await connection.end();
  }
}

module.exports = { getFileUrl };
