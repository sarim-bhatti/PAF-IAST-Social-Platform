const providers = require('./providers.service');
const groups = require('./groups.service');
const parseId = require('../../utils/parseId');

// ----- providers -----
async function apply(req, res) {
  res.status(201).json({ success: true, provider: await providers.apply(req.user, req.body) });
}
async function myProfile(req, res) {
  res.json({ success: true, ...(await providers.mine(req.user)) });
}
async function updateMyProfile(req, res) {
  res.json({ success: true, provider: await providers.updateMine(req.user, req.body) });
}
async function listProviders(req, res) {
  res.json({ success: true, providers: await providers.listApproved() });
}
async function listProvidersToReview(req, res) {
  res.json({ success: true, providers: await providers.listForReview({ status: req.query.status || null }) });
}
async function reviewProvider(req, res) {
  res.json({ success: true, provider: await providers.review(req.user, parseId(req.params.id), req.body) });
}

// ----- items -----
async function listItems(req, res) {
  res.json({ success: true, items: await providers.listItems(req.user, parseId(req.params.id)) });
}
async function addItem(req, res) {
  res.status(201).json({ success: true, item: await providers.addItem(req.user, req.body) });
}
async function updateItem(req, res) {
  res.json({ success: true, item: await providers.updateItem(req.user, parseId(req.params.id), req.body) });
}

// ----- groups -----
async function listOpen(req, res) {
  res.json({ success: true, groups: await groups.listOpen(req.user) });
}
async function listMine(req, res) {
  res.json({ success: true, groups: await groups.listMine(req.user) });
}
async function listForProvider(req, res) {
  res.json({ success: true, groups: await groups.listForProvider(req.user) });
}
async function listManage(req, res) {
  res.json({ success: true, groups: await groups.listManage({ status: req.query.status || null }, req.user) });
}
async function getGroup(req, res) {
  res.json({ success: true, group: await groups.getOne(req.user, parseId(req.params.id)) });
}
async function createGroup(req, res) {
  res.status(201).json({ success: true, group: await groups.create(req.user, req.body) });
}
async function joinGroup(req, res) {
  res.json({ success: true, group: await groups.join(req.user, parseId(req.params.id), req.body.items) });
}
async function leaveGroup(req, res) {
  res.json({ success: true, group: await groups.leave(req.user, parseId(req.params.id)) });
}
async function changeStatus(req, res) {
  res.json({ success: true, group: await groups.changeStatus(req.user, parseId(req.params.id), req.body.action) });
}

module.exports = {
  apply, myProfile, updateMyProfile, listProviders, listProvidersToReview, reviewProvider,
  listItems, addItem, updateItem,
  listOpen, listMine, listForProvider, listManage, getGroup, createGroup, joinGroup, leaveGroup, changeStatus,
};