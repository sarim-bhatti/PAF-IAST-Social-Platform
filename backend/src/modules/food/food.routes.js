const express = require('express');
const controller = require('./food.controller');
const providerGroups = require('./food.providerGroups');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const { requireRoles } = require('../../middleware/authorize');
const { providerSchema, itemSchema, itemUpdateSchema, groupSchema, orderSchema, statusSchema, reviewSchema } = require('./food.validation');

const router = express.Router();

router.use(authenticate);

// A student who wants to cook for groups
router.get('/provider/me', controller.getMyProvider);
router.put('/provider/me', validate(providerSchema), controller.saveMyProvider);
router.get('/provider/items', controller.listMyItems);
router.post('/provider/items', validate(itemSchema), controller.addItem);
router.patch('/provider/items/:id', validate(itemUpdateSchema), controller.updateItem);
router.get('/provider/groups', providerGroups.list);

// Browsing
router.get('/providers', controller.listProviders);
router.get('/providers/:id/items', controller.providerItems);

// Group orders
router.get('/groups', controller.listGroups);
router.post('/groups', validate(groupSchema), controller.createGroup);
router.get('/groups/:id', controller.getGroup);
router.put('/groups/:id/order', validate(orderSchema), controller.saveOrder);
router.delete('/groups/:id/order', controller.leaveGroup);
router.patch('/groups/:id/status', validate(statusSchema), controller.changeStatus);
router.get('/groups/:id/orders', controller.listOrders);

// Coordinator and admin
const staff = requireRoles('admin', 'home_food_coordinator');
router.get('/admin/providers', staff, controller.adminListProviders);
router.patch('/admin/providers/:id/review', staff, validate(reviewSchema), controller.reviewProvider);

module.exports = router;