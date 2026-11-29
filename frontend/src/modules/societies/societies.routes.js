const express = require('express');
const controller = require('./societies.controller');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const { requireRoles } = require('../../middleware/authorize');
const { societySchema, societyUpdateSchema, repSchema } = require('./societies.validation');

const router = express.Router();
const adminOnly = requireRoles('admin');

router.use(authenticate);

router.get('/', controller.list);
router.post('/', adminOnly, validate(societySchema), controller.create);
router.patch('/:id', adminOnly, validate(societyUpdateSchema), controller.update);

router.get('/:id/reps', adminOnly, controller.listReps);
router.post('/:id/reps', adminOnly, validate(repSchema), controller.addRep);
router.delete('/:id/reps/:userId', adminOnly, controller.removeRep);

module.exports = router;