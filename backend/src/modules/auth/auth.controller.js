const authService = require('./auth.service');
const { signToken, setAuthCookie, clearAuthCookie } = require('../../utils/token');
const { toPublicUser } = require('../../utils/userMapper');

async function register(req, res) {
  const user = await authService.register(req.body);
  setAuthCookie(res, signToken(user.id));
  res.status(201).json({
    success: true,
    message: 'Account created. An administrator must verify you before you can make bookings.',
    user: toPublicUser(user),
  });
}

async function login(req, res) {
  const user = await authService.login(req.body);
  setAuthCookie(res, signToken(user.id));
  res.json({ success: true, user: toPublicUser(user) });
}

function logout(req, res) {
  clearAuthCookie(res);
  res.json({ success: true, message: 'Logged out.' });
}

function me(req, res) {
  res.json({ success: true, user: toPublicUser(req.user) });
}

module.exports = { register, login, logout, me };