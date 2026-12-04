const service = require('./food.service');
const HttpError = require('../../utils/httpError');
const parseId = require('../../utils/parseId');

const PROVIDER_STATUSES = ['pending', 'approved', 'rejected', 'suspended'];

const getMyProvider = async (req, res) => res.json({ success: true, provider: await service.getMyProvider(req.user.id) });
const saveMyProvider = async (req, res) => res.json({ success: true, provider: await service.saveMyProvider(req.user, req.body) });
const listProviders = async (req, res) => res.json({ success: true, providers: await service.listApprovedProviders() });
const providerItems = async (req, res) => res.json({ success: true, items: await service.listProviderItems(parseId(req.params.id)) });

const listMyItems = async (req, res) => res.json({ success: true, items: await service.listMyItems(req.user) });
const addItem = async (req, res) => res.status(201).json({ success: true, item: await service.addItem(req.user, req.body) });
const updateItem = async (req, res) => res.json({ success: true, item: await service.updateItem(req.user, parseId(req.params.id), req.body) });

const listGroups = async (req, res) => res.json({ success: true, groups: await service.listGroups(req.user) });
const createGroup = async (req, res) => res.status(201).json({ success: true, group: await service.createGroup(req.user, req.body) });
const getGroup = async (req, res) => res.json({ success: true, group: await service.getGroup(req.user, parseId(req.params.id)) });
const saveOrder = async (req, res) => res.json({ success: true, group: await service.saveOrder(req.user, parseId(req.params.id), req.body.lines) });
const leaveGroup = async (req, res) => {
  await service.leaveGroup(req.user, parseId(req.params.id));
  res.json({ success: true });
};
const changeStatus = async (req, res) => res.json({ success: true, group: await service.changeStatus(req.user, parseId(req.params.id), req.body.action) });
const listOrders = async (req, res) => res.json({ success: true, ...(await service.listOrders(req.user, parseId(req.params.id))) });

async function adminListProviders(req, res) {
  const status = req.query.status ? String(req.query.status) : null;
  if (status && !PROVIDER_STATUSES.includes(status)) throw new HttpError(400, 'Invalid status filter.');
  res.json({ success: true, providers: await service.adminListProviders(status) });
}
const reviewProvider = async (req, res) =>
  res.json({ success: true, provider: await service.reviewProvider(req.user, parseId(req.params.id), req.body.action) });

module.exports = {
  getMyProvider, saveMyProvider, listProviders, providerItems, listMyItems, addItem, updateItem,
  listGroups, createGroup, getGroup, saveOrder, leaveGroup, changeStatus, listOrders,
  adminListProviders, reviewProvider,
};