const jwt = require('jsonwebtoken');
const { jwt: jwtConfig, nodeEnv } = require('../config/env');

const COOKIE_NAME = 'paf_token';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

// The token holds only the user id. Role and status are always read fresh from the database.
function signToken(userId) {
  return jwt.sign({ sub: userId }, jwtConfig.secret, { expiresIn: '7d', algorithm: 'HS256' });
}

function verifyToken(token) {
  return jwt.verify(token, jwtConfig.secret, { algorithms: ['HS256'] });
}

const baseCookie = {
  httpOnly: true,                      // JavaScript in the browser cannot read it
  sameSite: 'lax',
  secure: nodeEnv === 'production',    // HTTPS only when deployed
};

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, { ...baseCookie, maxAge: SEVEN_DAYS_MS });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, baseCookie);
}

module.exports = { COOKIE_NAME, signToken, verifyToken, setAuthCookie, clearAuthCookie };