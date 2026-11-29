const express = require('express');
const controller = require('./audit.controller');
const authenticate = require('../../middleware/authenticate');
const { requireRoles } = require('../../middleware/authorize');

const router = express.Router();

// The audit log is read-only and only for administrators.
router.use(authenticate, requireRoles('admin'));
router.get('/', controller.list);

module.exports = router;