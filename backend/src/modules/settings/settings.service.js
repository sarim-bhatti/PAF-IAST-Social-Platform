const { pool } = require('../../config/db');
const { logAction } = require('../../utils/audit');

const KEYS = {
  maxDaysAhead: 'booking.max_days_ahead',
  sports: 'booking.max_per_day.sports',
  library_room: 'booking.max_per_day.library_room',
};

// Used only if a value is missing from the database.
const DEFAULTS = { maxDaysAhead: 7, maxPerDay: { sports: 2, library_room: 2 } };

function toInt(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

async function getBookingRules() {
  const [rows] = await pool.query(
    "SELECT setting_key, setting_value FROM settings WHERE setting_key LIKE 'booking.%'"
  );
  const map = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  return {
    maxDaysAhead: toInt(map[KEYS.maxDaysAhead], DEFAULTS.maxDaysAhead),
    maxPerDay: {
      sports: toInt(map[KEYS.sports], DEFAULTS.maxPerDay.sports),
      library_room: toInt(map[KEYS.library_room], DEFAULTS.maxPerDay.library_room),
    },
  };
}

async function updateBookingRules(adminId, data) {
  await pool.query(
    `INSERT INTO settings (setting_key, setting_value, updated_by) VALUES
       (:k1, :v1, :adminId), (:k2, :v2, :adminId), (:k3, :v3, :adminId)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
    {
      k1: KEYS.maxDaysAhead, v1: String(data.maxDaysAhead),
      k2: KEYS.sports, v2: String(data.maxPerDay.sports),
      k3: KEYS.library_room, v3: String(data.maxPerDay.library_room),
      adminId,
    }
  );
  await logAction({
    userId: adminId,
    action: 'settings.update',
    targetType: 'settings',
    details: `days=${data.maxDaysAhead}, sports=${data.maxPerDay.sports}, library=${data.maxPerDay.library_room}`,
  });
  return getBookingRules();
}

module.exports = { getBookingRules, updateBookingRules };