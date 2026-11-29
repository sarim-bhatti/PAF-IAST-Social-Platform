const express = require('express');
const controller = require('./reservations.controller');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const { requireRoles } = require('../../middleware/authorize');
const { createSchema } = require('./reservations.validation');

const router = express.Router();

router.use(authenticate);

router.get('/availability', controller.availability);
router.get('/mine', controller.mine);
router.get('/', requireRoles('admin', 'facility_admin'), controller.all);
router.post('/', validate(createSchema), controller.create);
router.patch('/:id/cancel', controller.cancel);

module.exports = router;