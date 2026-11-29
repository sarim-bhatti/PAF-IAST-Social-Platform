const express = require('express');
const controller = require('./events.controller');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const { requireRoles } = require('../../middleware/authorize');
const { eventSchema, eventUpdateSchema } = require('./events.validation');

const router = express.Router();
const organisers = requireRoles('admin', 'society_rep');

router.use(authenticate);

router.get('/', controller.list);
router.get('/mine', controller.mine);
router.get('/manageable-societies', organisers, controller.manageableSocieties);
router.post('/', organisers, validate(eventSchema), controller.create);

router.get('/:id', controller.getOne);
router.patch('/:id', organisers, validate(eventUpdateSchema), controller.update);
router.get('/:id/attendees', organisers, controller.attendees);
router.post('/:id/register', controller.register);
router.delete('/:id/register', controller.cancelRegistration);

module.exports = router;