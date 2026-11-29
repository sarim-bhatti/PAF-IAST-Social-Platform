const HttpError = require('../utils/httpError');
const { COOKIE_NAME, verifyToken } = require('../utils/token');
const { findById } = require('../modules/auth/auth.service');

// Runs before any protected route: who is this person?
// Express 5 passes thrown errors to the error handler automatically.
async function authenticate(req, res, next) {
  const token = req.cookies && req.cookies[COOKIE_NAME];
  if (!token) throw new HttpError(401, 'Please log in first.');

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw new HttpError(401, 'Your session has expired. Please log in again.');
  }

  // Read the user fresh so a suspension or role change takes effect immediately.
  const user = await findById(payload.sub);
  if (!user) throw new HttpError(401, 'Please log in again.');
  if (user.status === 'suspended') {
    throw new HttpError(403, 'This account has been suspended. Please contact the administrator.');
  }

  req.user = user;
  next();
}

module.exports = authenticate;