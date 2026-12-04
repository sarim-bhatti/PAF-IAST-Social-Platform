const { z } = require('zod');

const blockSchema = z
  .object({
    facilityId: z.number({ message: 'Facility is required.' }).int().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must look like 2026-12-05.'),
    startHour: z.number({ message: 'Start hour is required.' }).int().min(0).max(23),
    endHour: z.number({ message: 'End hour is required.' }).int().min(1).max(24),
    reason: z.string().trim().min(3, 'Please write a short reason.').max(150, 'Reason is too long.'),
  })
  .refine((v) => v.startHour < v.endHour, { message: 'The end hour must be after the start hour.', path: ['endHour'] });

module.exports = { blockSchema };