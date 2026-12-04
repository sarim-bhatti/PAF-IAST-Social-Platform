const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const { clientUrl } = require('./config/env');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const healthRoutes = require('./modules/health/health.routes');
const authRoutes = require('./modules/auth/auth.routes');
const adminRoutes = require('./modules/admin/admin.routes');
const facilityRoutes = require('./modules/facilities/facilities.routes');
const reservationRoutes = require('./modules/reservations/reservations.routes');
const societyRoutes = require('./modules/societies/societies.routes');
const eventRoutes = require('./modules/events/events.routes');
const settingsRoutes = require('./modules/settings/settings.routes');
const auditRoutes = require('./modules/audit/audit.routes');
const menuRoutes = require('./modules/menus/menus.routes');
const notificationRoutes = require('./modules/notifications/notifications.routes');
const announcementRoutes = require('./modules/announcements/announcements.routes');
const bloodRoutes = require('./modules/blood/blood.routes');
const blockRoutes = require('./modules/blocks/blocks.routes');
const homeFoodRoutes = require('./modules/homefood/homefood.routes');

const app = express();

app.use(helmet());                                              // safer HTTP headers
app.use(cors({ origin: clientUrl, credentials: true }));        // only our React app, with cookies
app.use(express.json({ limit: '1mb' }));                        // read JSON request bodies
app.use(cookieParser());                                        // read cookies
app.use(morgan('dev'));                                         // log each request

// Slow down guessing of passwords: max 30 tries per 15 minutes per IP.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Please try again in a few minutes.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/facilities', facilityRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/societies', societyRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/menus', menuRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/blood', bloodRoutes);
app.use('/api/blocks', blockRoutes);
app.use('/api/home-food', homeFoodRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;