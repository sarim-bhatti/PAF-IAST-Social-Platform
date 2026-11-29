const express = require('express');
const controller = require('./settings.controller');
const validate = require('../../middleware/validate');
const authenticate = require('../../middleware/authenticate');
const { requireRoles } = require('../../middleware/authorize');
const { bookingRulesSchema } = require('./settings.validation');

const router = express.Router();

router.use(authenticate);

// Any logged-in user may read the rules (the booking page needs them).
router.get('/booking-rules', controller.getBookingRules);
// Only an admin may change them.
router.put('/booking-rules', requireRoles('admin'), validate(bookingRulesSchema), controller.updateBookingRules);

module.exports = router;