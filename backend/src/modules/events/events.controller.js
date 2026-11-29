const service = require('./events.service');
const HttpError = require('../../utils/httpError');
const parseId = require('../../utils/parseId');

async function list(req, res) {
  const societyId = req.query.societyId ? parseId(req.query.societyId) : null;
  const scope = req.query.scope === 'all' ? 'all' : 'upcoming';
  const events = await service.list(req.user.id, { societyId, scope });
  res.json({ success: true, events });
}

async function mine(req, res) {
  const events = await service.listMine(req.user.id);
  res.json({ success: true, events });
}

async function manageableSocieties(req, res) {
  const societies = await service.manageableSocieties(req.user);
  res.json({ success: true, societies });
}

async function getOne(req, res) {
  const event = await service.getOne(parseId(req.params.id), req.user.id);
  res.json({ success: true, event });
}

async function create(req, res) {
  const event = await service.create(req.user, req.body);
  res.status(201).json({ success: true, event });
}

async function update(req, res) {
  const event = await service.update(req.user, parseId(req.params.id), req.body);
  res.json({ success: true, event });
}

async function register(req, res) {
  const event = await service.register(req.user, parseId(req.params.id));
  res.status(201).json({ success: true, event });
}

async function cancelRegistration(req, res) {
  const event = await service.cancelRegistration(req.user, parseId(req.params.id));
  res.json({ success: true, event });
}

async function attendees(req, res) {
  const attendees = await service.listAttendees(req.user, parseId(req.params.id));
  res.json({ success: true, attendees });
}

module.exports = { list, mine, manageableSocieties, getOne, create, update, register, cancelRegistration, attendees };