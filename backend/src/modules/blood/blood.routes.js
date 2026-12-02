const express = require('express');
const controller = require('./blood.controller');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const { requireRoles } = require('../../middleware/authorize');
const { donorSchema, requestSchema, respondSchema } = require('./blood.validation');

const router = express.Router();

router.use(authenticate);

// My donor profile
router.get('/me', controller.getMine);
router.put('/me', validate(donorSchema), controller.saveMine);
router.delete('/me', controller.withdraw);

// Directory (blood group only)
router.get('/donors', controller.listDonors);

// Requests
router.post('/requests', validate(requestSchema), controller.createRequest);
router.get('/requests/incoming', controller.listIncoming);
router.get('/requests/sent', controller.listSent);
router.patch('/requests/:id/respond', validate(respondSchema), controller.respond);
router.patch('/requests/:id/cancel', controller.cancelSent);
router.get('/requests/:id/contact', controller.getContact);

// Admin only: names and emails, never phone numbers
router.get('/admin/donors', requireRoles('admin'), controller.adminListDonors);
router.get('/admin/requests', requireRoles('admin'), controller.adminListRequests);
router.patch('/admin/donors/:id/remove', requireRoles('admin'), controller.adminRemoveDonor);

module.exports = router;