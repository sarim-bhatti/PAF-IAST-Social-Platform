const service = require('./notifications.service');
const parseId = require('../../utils/parseId');

async function list(req, res) {
  const data = await service.list(req.user.id);
  res.json({ success: true, ...data });
}

async function unreadCount(req, res) {
  res.json({ success: true, unreadCount: await service.unreadCount(req.user.id) });
}

async function markRead(req, res) {
  await service.markRead(req.user.id, parseId(req.params.id));
  res.json({ success: true });
}

async function markAllRead(req, res) {
  await service.markAllRead(req.user.id);
  res.json({ success: true });
}

module.exports = { list, unreadCount, markRead, markAllRead };