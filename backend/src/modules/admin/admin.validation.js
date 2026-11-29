const { z } = require('zod');

const ROLE_NAMES = [
  'student',
  'society_rep',
  'facility_admin',
  'mess_manager',
  'home_food_coordinator',
  'admin',
];

const statusSchema = z.object({
  action: z.enum(['suspend', 'restore'], { message: 'Action must be suspend or restore.' }),
});

const roleSchema = z.object({
  role: z.enum(ROLE_NAMES, { message: 'Unknown role.' }),
});

module.exports = { statusSchema, roleSchema };