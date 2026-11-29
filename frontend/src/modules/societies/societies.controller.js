const service = require('./societies.service');
const parseId = require('../../utils/parseId');

async function list(req, res) {
  const includeInactive = req.user.role === 'admin' && req.query.all === '1';
  const societies = await service.list({ includeInactive });
  res.json({ success: true, societies });
}

async function create(req, res) {
  const society = await service.create(req.user.id, req.body);
  res.status(201).json({ success: true, society });
}

async function update(req, res) {
  const society = await service.update(req.user.id, parseId(req.params.id), req.body);
  res.json({ success: true, society });
}

async function listReps(req, res) {
  const reps = await service.listReps(parseId(req.params.id));
  res.json({ success: true, reps });
}

async function addRep(req, res) {
  const reps = await service.addRep(req.user.id, parseId(req.params.id), req.body.userId);
  res.json({ success: true, reps });
}

async function removeRep(req, res) {
  const reps = await service.removeRep(req.user.id, parseId(req.params.id), parseId(req.params.userId));
  res.json({ success: true, reps });
}

module.exports = { list, create, update, listReps, addRep, removeRep };