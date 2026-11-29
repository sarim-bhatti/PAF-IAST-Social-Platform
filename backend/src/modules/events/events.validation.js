const { z } = require('zod');

// starts_at comes as 'YYYY-MM-DDTHH:mm' (Pakistan time) from the browser.
const startsAt = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Start time must look like 2026-12-05T14:30.');

const eventSchema = z.object({
  societyId: z.number({ message: 'Society is required.' }).int().min(1),
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(150, 'Title is too long.'),
  description: z.string().trim().max(1000, 'Description is too long.').optional().nullable(),
  venue: z.string().trim().min(2, 'Venue is required.').max(150, 'Venue is too long.'),
  startsAt,
  capacity: z.number().int().min(1, 'Capacity must be at least 1.').max(5000).optional().nullable(),
});

const eventUpdateSchema = z
  .object({
    title: z.string().trim().min(3).max(150).optional(),
    description: z.string().trim().max(1000).optional().nullable(),
    venue: z.string().trim().min(2).max(150).optional(),
    startsAt: startsAt.optional(),
    capacity: z.number().int().min(1).max(5000).optional().nullable(),
    status: z.enum(['published', 'cancelled']).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' });

module.exports = { eventSchema, eventUpdateSchema };