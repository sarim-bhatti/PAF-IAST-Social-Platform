const service = require('./blocks.service');
const parseId = require('../../utils/parseId');

async function list(req, res) {
  const facilityId = req.query.facilityId ? parseId(req.query.facilityId) : null;
  res.json({ success: true, blocks: await service.list({ facilityId }) });
}

async function create(req, res) {
  const result = await service.create(req.user, req.body);
  res.status(201).json({ success: true, ...result });
}

async function remove(req, res) {
  await service.remove(req.user, parseId(req.params.id));
  res.json({ success: true });
}

module.exports = { list, create, remove };