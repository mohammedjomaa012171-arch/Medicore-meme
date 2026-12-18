'use strict';

const https = require('node:https');

const MAX_RESPONSE = 1024 * 1024;

function requestJson({ hostname, path, method = 'GET', headers = {}, body, timeoutMs = 30000 }) {
  const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname,
      path,
      method,
      headers: {
        Accept: 'application/json',
        ...headers,
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {}),
      },
    }, res => {
      const chunks = [];
      let size = 0;
      res.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_RESPONSE) {
          req.destroy(new Error('AI provider response exceeded the allowed size.'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        let data;
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
        catch { reject(new Error('AI provider returned an invalid response.')); return; }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(Object.assign(new Error('AI provider request failed.'), { status: res.statusCode }));
          return;
        }
        resolve(data);
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('AI provider timed out.')));
    req.on('error', error => reject(error));
    if (payload) req.write(payload);
    req.end();
  });
}

module.exports = { requestJson };
