const express = require('express');
const controller = require('./blocks.controller');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const { requireRoles } = require('../../middleware/authorize');
const { blockSchema } = require('./blocks.validation');

const router = express.Router();

router.use(authenticate);
router.use(requireRoles('admin', 'facility_admin'));

router.get('/', controller.list);
router.post('/', validate(blockSchema), controller.create);
router.delete('/:id', controller.remove);

module.exports = router;