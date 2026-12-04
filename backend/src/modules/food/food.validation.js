const { z } = require('zod');

const providerSchema = z.object({
  displayName: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100, 'Name is too long.'),
  description: z.string().trim().max(300, 'Description is too long.').optional().nullable(),
  pickupPoint: z.string().trim().min(2, 'Pickup point is required.').max(150, 'Pickup point is too long.'),
});

const itemSchema = z.object({
  name: z.string().trim().min(2, 'Item name is too short.').max(100, 'Item name is too long.'),
  description: z.string().trim().max(200, 'Description is too long.').optional().nullable(),
  price: z.number({ message: 'Price must be a number.' }).int('Price must be a whole number.').min(0).max(100000).optional().nullable(),
});

const itemUpdateSchema = itemSchema
  .partial()
  .extend({ isAvailable: z.boolean().optional() })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' });

const groupSchema = z.object({
  providerId: z.number({ message: 'Provider is required.' }).int().min(1),
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(120, 'Title is too long.'),
  pickupPoint: z.string().trim().min(2, 'Pickup point is required.').max(150, 'Pickup point is too long.'),
  cutoffAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Cutoff must look like 2026-12-05T14:30.'),
  maxMembers: z.number().int().min(2, 'A group needs at least 2 people.').max(6, 'A group can have at most 6 people.').optional(),
});

const orderSchema = z.object({
  lines: z
    .array(
      z.object({
        itemId: z.number({ message: 'Item is required.' }).int().min(1),
        quantity: z.number({ message: 'Quantity must be a number.' }).int().min(1, 'Quantity must be at least 1.').max(10, 'Quantity can be at most 10.'),
      })
    )
    .min(1, 'Choose at least one item.')
    .max(10, 'Too many different items.'),
});

const statusSchema = z.object({
  action: z.enum(['close', 'confirm', 'complete', 'cancel'], { message: 'Unknown action.' }),
});

const reviewSchema = z.object({
  action: z.enum(['approve', 'reject', 'suspend'], { message: 'Unknown action.' }),
});

module.exports = { providerSchema, itemSchema, itemUpdateSchema, groupSchema, orderSchema, statusSchema, reviewSchema };