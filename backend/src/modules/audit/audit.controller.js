const service = require('./audit.service');
const HttpError = require('../../utils/httpError');

// Only these areas are allowed in the filter (keeps the query safe).
const AREAS = ['user', 'society', 'event', 'facility', 'reservation', 'settings', 'menu', 'blood', 'block', 'food'];

async function list(req, res) {
  const area = req.query.area ? String(req.query.area) : null;
  if (area && !AREAS.includes(area)) throw new HttpError(400, 'Invalid area filter.');

  const requested = Number(req.query.limit) || 100;
  const limit = Math.min(Math.max(Math.floor(requested), 1), 300);

  const entries = await service.list({ area, limit });
  res.json({ success: true, entries });
}

module.exports = { list };