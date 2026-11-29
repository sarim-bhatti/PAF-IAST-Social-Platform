const HttpError = require('../utils/httpError');

// Allow only the listed roles, e.g. requireRoles('admin').
function requireRoles(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      throw new HttpError(403, 'You do not have permission to do this.');
    }
    next();
  };
}

// Allow only students that an administrator has verified.
function requireVerified(req, res, next) {
  if (!req.user.is_verified || req.user.status !== 'active') {
    throw new HttpError(403, 'Your account must be verified by an administrator first.');
  }
  next();
}

module.exports = { requireRoles, requireVerified };