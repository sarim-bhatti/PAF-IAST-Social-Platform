const express = require('express');
const controller = require('./homefood.controller');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const { requireRoles, requireVerified } = require('../../middleware/authorize');
const v = require('./homefood.validation');

const router = express.Router();
const staff = requireRoles('admin', 'home_food_coordinator');

router.use(authenticate);

// ----- providers -----
router.get('/providers', controller.listProviders);                                   // approved ones, for students
router.get('/providers/manage', staff, controller.listProvidersToReview);             // coordinator / admin
router.get('/providers/mine', controller.myProfile);
router.post('/providers/apply', requireVerified, validate(v.providerApplySchema), controller.apply);
router.patch('/providers/mine', validate(v.providerUpdateSchema), controller.updateMyProfile);
router.patch('/providers/:id/review', staff, validate(v.reviewSchema), controller.reviewProvider);
router.get('/providers/:id/items', controller.listItems);

// ----- items (a provider edits only their own) -----
router.post('/items', validate(v.itemSchema), controller.addItem);
router.patch('/items/:id', validate(v.itemUpdateSchema), controller.updateItem);

// ----- group orders (fixed paths come before /:id) -----
router.get('/groups', controller.listOpen);
router.get('/groups/mine', controller.listMine);
router.get('/groups/provider', controller.listForProvider);
router.get('/groups/manage', staff, controller.listManage);
router.post('/groups', requireVerified, validate(v.groupCreateSchema), controller.createGroup);
router.get('/groups/:id', controller.getGroup);
router.put('/groups/:id/join', requireVerified, validate(v.joinSchema), controller.joinGroup);
router.delete('/groups/:id/join', controller.leaveGroup);
router.patch('/groups/:id/status', validate(v.statusSchema), controller.changeStatus);

module.exports = router;