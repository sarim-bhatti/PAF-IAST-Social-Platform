const service = require('./blood.service');
const HttpError = require('../../utils/httpError');
const parseId = require('../../utils/parseId');
const { GROUPS } = require('./blood.validation');

async function getMine(req, res) {
  res.json({ success: true, ...(await service.getMine(req.user.id)) });
}

async function saveMine(req, res) {
  res.json({ success: true, ...(await service.saveMine(req.user, req.body)) });
}

async function withdraw(req, res) {
  await service.withdraw(req.user);
  res.json({ success: true });
}

async function listDonors(req, res) {
  const group = req.query.group ? String(req.query.group) : null;
  if (group && !GROUPS.includes(group)) throw new HttpError(400, 'Invalid blood group.');
  res.json({ success: true, donors: await service.listDonors(req.user, group) });
}

async function createRequest(req, res) {
  const request = await service.createRequest(req.user, req.body);
  res.status(201).json({ success: true, request });
}

async function listIncoming(req, res) {
  res.json({ success: true, requests: await service.listIncoming(req.user.id) });
}

async function listSent(req, res) {
  res.json({ success: true, requests: await service.listSent(req.user.id) });
}

async function respond(req, res) {
  await service.respond(req.user, parseId(req.params.id), req.body.action);
  res.json({ success: true });
}

async function cancelSent(req, res) {
  await service.cancelSent(req.user, parseId(req.params.id));
  res.json({ success: true });
}

async function getContact(req, res) {
  res.json({ success: true, ...(await service.getContact(req.user, parseId(req.params.id))) });
}

async function adminListDonors(req, res) {
  res.json({ success: true, donors: await service.adminListDonors() });
}

async function adminListRequests(req, res) {
  res.json({ success: true, requests: await service.adminListRequests() });
}

async function adminRemoveDonor(req, res) {
  await service.adminRemoveDonor(req.user.id, parseId(req.params.id));
  res.json({ success: true });
}

module.exports = {
  getMine, saveMine, withdraw, listDonors,
  createRequest, listIncoming, listSent, respond, cancelSent, getContact,
  adminListDonors, adminListRequests, adminRemoveDonor,
};