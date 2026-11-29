const { z } = require('zod');

const capacity = z.number().int().min(1, 'Capacity must be at least 1.').max(100, 'Capacity is too large.');

const facilitySchema = z
  .object({
    type: z.enum(['sports', 'library_room'], { message: 'Type must be sports or library_room.' }),
    name: z.string().trim().min(2, 'Name is too short.').max(100, 'Name is too long.'),
    location: z.string().trim().max(150).optional().nullable(),
    description: z.string().trim().max(255).optional().nullable(),
    capacity: capacity.optional().nullable(),
    openHour: z.number().int().min(0).max(23),
    closeHour: z.number().int().min(1).max(24),
  })
  .refine((v) => v.openHour < v.closeHour, {
    message: 'Opening hour must be earlier than closing hour.',
    path: ['closeHour'],
  })
  .refine((v) => v.type !== 'library_room' || (v.capacity !== undefined && v.capacity !== null), {
    message: 'Library rooms need a capacity (number of seats).',
    path: ['capacity'],
  });

const facilityUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    location: z.string().trim().max(150).optional().nullable(),
    description: z.string().trim().max(255).optional().nullable(),
    capacity: capacity.optional().nullable(),
    openHour: z.number().int().min(0).max(23).optional(),
    closeHour: z.number().int().min(1).max(24).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' });

module.exports = { facilitySchema, facilityUpdateSchema };