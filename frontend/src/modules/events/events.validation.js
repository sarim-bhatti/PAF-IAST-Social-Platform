const { z } = require('zod');

// Times come as 'YYYY-MM-DDTHH:mm' (Pakistan time) from the browser.
const startsAt = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Start time must look like 2026-12-05T14:30.');

// Optional deadline: empty text or null means "no deadline".
const deadline = z
  .union([
    z.literal(''),
    z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Deadline must look like 2026-12-05T14:30.'),
  ])
  .optional()
  .nullable();

// Optional external registration link: must be http(s). Empty means "none".
const externalUrl = z
  .union([
    z.literal(''),
    z
      .string()
      .trim()
      .max(300, 'Link is too long.')
      .regex(/^https?:\/\/\S+$/, 'Link must start with http:// or https://'),
  ])
  .optional()
  .nullable();

const eligibility = z.string().trim().max(150, 'Eligibility text is too long.').optional().nullable();

const eventSchema = z.object({
  societyId: z.number({ message: 'Society is required.' }).int().min(1),
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(150, 'Title is too long.'),
  description: z.string().trim().max(1000, 'Description is too long.').optional().nullable(),
  venue: z.string().trim().min(2, 'Venue is required.').max(150, 'Venue is too long.'),
  startsAt,
  capacity: z.number().int().min(1, 'Capacity must be at least 1.').max(5000).optional().nullable(),
  registrationDeadline: deadline,
  externalUrl,
  eligibility,
});

const eventUpdateSchema = z
  .object({
    title: z.string().trim().min(3).max(150).optional(),
    description: z.string().trim().max(1000).optional().nullable(),
    venue: z.string().trim().min(2).max(150).optional(),
    startsAt: startsAt.optional(),
    capacity: z.number().int().min(1).max(5000).optional().nullable(),
    status: z.enum(['published', 'cancelled']).optional(),
    registrationDeadline: deadline,
    externalUrl,
    eligibility,
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' });

module.exports = { eventSchema, eventUpdateSchema };