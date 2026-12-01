const express = require('express');
const controller = require('./notifications.controller');
const authenticate = require('../../middleware/authenticate');

const router = express.Router();

// Every logged-in user, but only for their own notifications.
router.use(authenticate);

router.get('/', controller.list);
router.get('/unread-count', controller.unreadCount);
router.patch('/read-all', controller.markAllRead);
router.patch('/:id/read', controller.markRead);

module.exports = router;