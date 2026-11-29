const adminService = require('./admin.service');
const HttpError = require('../../utils/httpError');
const parseId = require('../../utils/parseId');
const { toPublicUser } = require('../../utils/userMapper');

const STATUSES = ['pending', 'active', 'suspended'];

async function listUsers(req, res) {
  const { status } = req.query;
  if (status && !STATUSES.includes(status)) throw new HttpError(400, 'Invalid status filter.');
  const users = await adminService.listUsers(status);
  res.json({ success: true, users: users.map(toPublicUser) });
}

async function verifyUser(req, res) {
  const user = await adminService.verifyUser(req.user.id, parseId(req.params.id));
  res.json({ success: true, user: toPublicUser(user) });
}

async function changeStatus(req, res) {
  const user = await adminService.changeStatus(req.user.id, parseId(req.params.id), req.body.action);
  res.json({ success: true, user: toPublicUser(user) });
}

async function changeRole(req, res) {
  const user = await adminService.changeRole(req.user.id, parseId(req.params.id), req.body.role);
  res.json({ success: true, user: toPublicUser(user) });
}

module.exports = { listUsers, verifyUser, changeStatus, changeRole };