const crypto = require('node:crypto');

const HASH_ALGO = 'scrypt';
const KEY_LENGTH = 64;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const digest = crypto.scryptSync(password, salt, KEY_LENGTH).toString('hex');
  return `${HASH_ALGO}$${salt}$${digest}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== HASH_ALGO) {
    return false;
  }
  const [, salt, digest] = parts;
  const current = crypto.scryptSync(password, salt, KEY_LENGTH).toString('hex');
  const a = Buffer.from(current, 'hex');
  const b = Buffer.from(digest, 'hex');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function createToken() {
  return crypto.randomBytes(24).toString('hex');
}

module.exports = {
  hashPassword,
  verifyPassword,
  createToken
};
