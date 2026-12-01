const service = require('./menus.service');
const HttpError = require('../../utils/httpError');
const parseId = require('../../utils/parseId');
const { nowInPakistan } = require('../../utils/time');

const MANAGERS = ['admin', 'mess_manager'];

async function listOutlets(req, res) {
  const { type } = req.query;
  if (type && !['cafeteria', 'mess'].includes(type)) throw new HttpError(400, 'Invalid type.');
  // Only managers may see switched-off outlets.
  const includeInactive = MANAGERS.includes(req.user.role) && req.query.all === '1';
  const outlets = await service.listOutlets({ type, includeInactive });
  res.json({ success: true, outlets });
}

async function getOutlet(req, res) {
  const row = await service.getOutletRow(parseId(req.params.id));
  if (!row.is_active && !MANAGERS.includes(req.user.role)) throw new HttpError(404, 'Outlet not found.');
  res.json({ success: true, outlet: service.toOutlet(row) });
}

async function createOutlet(req, res) {
  const outlet = await service.createOutlet(req.user.id, req.body);
  res.status(201).json({ success: true, outlet });
}

async function updateOutlet(req, res) {
  const outlet = await service.updateOutlet(req.user, parseId(req.params.id), req.body);
  res.json({ success: true, outlet });
}

async function listItems(req, res) {
  const date = req.query.date ? String(req.query.date) : nowInPakistan().date;
  const includeAll = MANAGERS.includes(req.user.role) && req.query.all === '1';
  const data = await service.listItems(parseId(req.params.id), { date, includeAll });
  res.json({ success: true, ...data });
}

async function createItem(req, res) {
  const item = await service.createItem(req.user, parseId(req.params.id), req.body);
  res.status(201).json({ success: true, item });
}

async function updateItem(req, res) {
  const item = await service.updateItem(req.user, parseId(req.params.id), req.body);
  res.json({ success: true, item });
}

module.exports = { listOutlets, getOutlet, createOutlet, updateOutlet, listItems, createItem, updateItem };