const service = require('./reservations.service');
const HttpError = require('../../utils/httpError');
const parseId = require('../../utils/parseId');

const STATUSES = ['confirmed', 'cancelled', 'completed'];

async function availability(req, res) {
  const facilityId = parseId(req.query.facilityId);
  const data = await service.getAvailability(facilityId, String(req.query.date || ''));
  res.json({ success: true, ...data });
}

async function create(req, res) {
  const reservation = await service.create(req.user, req.body);
  res.status(201).json({ success: true, reservation });
}

async function mine(req, res) {
  const reservations = await service.listMine(req.user.id);
  res.json({ success: true, reservations });
}

async function all(req, res) {
  const facilityId = req.query.facilityId ? parseId(req.query.facilityId) : null;
  const date = req.query.date ? String(req.query.date) : null;
  const status = req.query.status ? String(req.query.status) : null;
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Invalid date.');
  if (status && !STATUSES.includes(status)) throw new HttpError(400, 'Invalid status.');
  const reservations = await service.listAll({ date, facilityId, status });
  res.json({ success: true, reservations });
}

async function cancel(req, res) {
  const reservation = await service.cancel(req.user, parseId(req.params.id));
  res.json({ success: true, reservation });
}

module.exports = { availability, create, mine, all, cancel };