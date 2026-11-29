const express = require('express');
const controller = require('./facilities.controller');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const { requireRoles } = require('../../middleware/authorize');
const { facilitySchema, facilityUpdateSchema } = require('./facilities.validation');

const router = express.Router();
const managers = requireRoles('admin', 'facility_admin');

router.use(authenticate);

router.get('/', controller.list);
router.post('/', managers, validate(facilitySchema), controller.create);
router.patch('/:id', managers, validate(facilityUpdateSchema), controller.update);

module.exports = router;