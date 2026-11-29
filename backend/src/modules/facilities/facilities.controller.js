const service = require('./facilities.service');
const HttpError = require('../../utils/httpError');
const parseId = require('../../utils/parseId');

const MANAGERS = ['admin', 'facility_admin'];

async function list(req, res) {
  const { type } = req.query;
  if (type && !['sports', 'library_room'].includes(type)) throw new HttpError(400, 'Invalid type.');
  // Only managers may see switched-off facilities.
  const includeInactive = MANAGERS.includes(req.user.role) && req.query.all === '1';
  const facilities = await service.list({ type, includeInactive });
  res.json({ success: true, facilities });
}

async function create(req, res) {
  const facility = await service.create(req.user.id, req.body);
  res.status(201).json({ success: true, facility });
}

async function update(req, res) {
  const facility = await service.update(req.user.id, parseId(req.params.id), req.body);
  res.json({ success: true, facility });
}

module.exports = { list, create, update };