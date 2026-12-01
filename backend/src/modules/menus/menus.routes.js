const express = require('express');
const controller = require('./menus.controller');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const { requireRoles } = require('../../middleware/authorize');
const { outletSchema, outletUpdateSchema, itemSchema, itemUpdateSchema } = require('./menus.validation');

const router = express.Router();
const managers = requireRoles('admin', 'mess_manager');

router.use(authenticate);

// Everyone who is logged in may read menus.
router.get('/outlets', controller.listOutlets);
router.get('/outlets/:id', controller.getOutlet);
router.get('/outlets/:id/items', controller.listItems);

// Only an administrator creates outlets.
router.post('/outlets', requireRoles('admin'), validate(outletSchema), controller.createOutlet);

// Administrators and mess managers update outlets and items.
router.patch('/outlets/:id', managers, validate(outletUpdateSchema), controller.updateOutlet);
router.post('/outlets/:id/items', managers, validate(itemSchema), controller.createItem);
router.patch('/items/:id', managers, validate(itemUpdateSchema), controller.updateItem);

module.exports = router;