const { z } = require('zod');

const createSchema = z.object({
  facilityId: z.number({ message: 'Facility is required.' }).int().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must look like 2026-12-01.'),
  hour: z.number({ message: 'Hour is required.' }).int().min(0).max(23),
});

module.exports = { createSchema };