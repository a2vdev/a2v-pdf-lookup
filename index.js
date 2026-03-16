/**
 * Lambda entry point (index.handler).
 * Extracts file_key from GET query string or POST body, then calls getFileUrl.
 */

const { getFileUrl } = require('./getFileUrl');

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function extractFileKey(event) {
  const qs = event.queryStringParameters || {};
  const pathParams = event.pathParameters || {};
  let body = event.body;
  let bodyError = null;

  if (body === undefined || body === null || body === '') {
    body = {};
  } else {
    if (event.isBase64Encoded && typeof body === 'string') {
      body = Buffer.from(body, 'base64').toString('utf8');
    }
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        bodyError = 'Invalid JSON';
        body = {};
      }
    }
  }
  body = body || {};

  const file_key =
    body.file_key ??
    qs.file_key ??
    pathParams.file_key ??
    (event.args && event.args.file_key) ??
    null;

  return { file_key, qs, body, pathParams, args: event.args, bodyError };
}

async function handler(event) {
  const { file_key, qs, body, pathParams, args, bodyError } = extractFileKey(event);

  console.log('[index] httpMethod:', event.httpMethod);
  console.log('[index] queryStringParameters:', qs);
  console.log('[index] body (parsed):', body);
  console.log('[index] pathParameters:', pathParams);
  console.log('[index] args:', args);
  console.log('[index] extracted file_key:', file_key);

  if (bodyError) {
    return jsonResponse(422, {
      success: false,
      message: 'Validation failed',
      errors: { body: ['Invalid JSON'] },
    });
  }

  return getFileUrl({ file_key });
}

exports.handler = handler;
