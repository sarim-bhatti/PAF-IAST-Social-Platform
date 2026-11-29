const express = require('express');
const controller = require('./admin.controller');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const { requireRoles } = require('../../middleware/authorize');
const { statusSchema, roleSchema } = require('./admin.validation');

const router = express.Router();

// Everything below needs a logged-in admin.
router.use(authenticate, requireRoles('admin'));

router.get('/users', controller.listUsers);
router.patch('/users/:id/verify', controller.verifyUser);
router.patch('/users/:id/status', validate(statusSchema), controller.changeStatus);
router.patch('/users/:id/role', validate(roleSchema), controller.changeRole);

module.exports = router;