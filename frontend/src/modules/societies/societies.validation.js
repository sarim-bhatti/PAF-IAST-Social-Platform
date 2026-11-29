const { z } = require('zod');

const societySchema = z.object({
  name: z.string().trim().min(3, 'Name must be at least 3 characters.').max(100, 'Name is too long.'),
  description: z.string().trim().max(500, 'Description is too long.').optional().nullable(),
});

const societyUpdateSchema = z
  .object({
    name: z.string().trim().min(3).max(100).optional(),
    description: z.string().trim().max(500).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' });

const repSchema = z.object({
  userId: z.number({ message: 'User is required.' }).int().min(1),
});

module.exports = { societySchema, societyUpdateSchema, repSchema };