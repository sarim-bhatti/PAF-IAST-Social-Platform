const service = require('./settings.service');

async function getBookingRules(req, res) {
  res.json({ success: true, rules: await service.getBookingRules() });
}

async function updateBookingRules(req, res) {
  const rules = await service.updateBookingRules(req.user.id, req.body);
  res.json({ success: true, rules });
}

module.exports = { getBookingRules, updateBookingRules };