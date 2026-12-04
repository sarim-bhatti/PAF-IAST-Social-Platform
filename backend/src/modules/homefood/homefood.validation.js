const { z } = require('zod');

const displayName = z.string().trim().min(2, 'Name is too short.').max(80, 'Name is too long.');
const description = z.string().trim().min(10, 'Please describe what you cook (at least 10 characters).').max(300, 'Description is too long.');
const pickupPoint = z.string().trim().min(2, 'Pickup point is required.').max(120, 'Pickup point is too long.');

const providerApplySchema = z.object({ displayName, description, pickupPoint });

const providerUpdateSchema = z
  .object({ displayName: displayName.optional(), description: description.optional(), pickupPoint: pickupPoint.optional() })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' });

const reviewSchema = z.object({
  action: z.enum(['approve', 'reject', 'suspend', 'reinstate'], { message: 'Action must be approve, reject, suspend or reinstate.' }),
  note: z.string().trim().max(200, 'Note is too long.').optional().nullable(),
});

const price = z.number({ message: 'Price must be a number.' }).int('Price must be a whole number.')
  .min(0, 'Price cannot be negative.').max(100000, 'Price is too large.');

const itemSchema = z.object({
  name: z.string().trim().min(2, 'Item name is too short.').max(80, 'Item name is too long.'),
  // Providers are asked to list the ingredients here.
  description: z.string().trim().max(200, 'Description is too long.').optional().nullable(),
  price: price.optional().nullable(),
});

const itemUpdateSchema = z
  .object({
    name: z.string().trim().min(2, 'Item name is too short.').max(80, 'Item name is too long.').optional(),
    description: z.string().trim().max(200, 'Description is too long.').optional().nullable(),
    price: price.optional().nullable(),
    isAvailable: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' });

const orderItems = z
  .array(
    z.object({
      itemId: z.number({ message: 'Item is required.' }).int().min(1),
      quantity: z.number({ message: 'Quantity must be a number.' }).int('Quantity must be a whole number.')
        .min(1, 'Quantity must be at least 1.').max(10, 'Quantity cannot be more than 10.'),
    }),
    { message: 'Choose at least one item.' }
  )
  .min(1, 'Choose at least one item.')
  .max(10, 'You can choose at most 10 different items.')
  .refine((list) => new Set(list.map((l) => l.itemId)).size === list.length, { message: 'Each item can appear only once.' });

const groupCreateSchema = z.object({
  providerId: z.number({ message: 'Provider is required.' }).int().min(1),
  pickupPoint,
  cutoffAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Cutoff must look like 2026-12-05T14:30.'),
  maxPeople: z.number().int().min(2, 'A group needs room for at least 2 people.').max(6, 'A group can have at most 6 people.').optional(),
  items: orderItems,
});

const joinSchema = z.object({ items: orderItems });

const statusSchema = z.object({
  action: z.enum(['close', 'confirm', 'complete', 'cancel'], { message: 'Action must be close, confirm, complete or cancel.' }),
});

module.exports = {
  providerApplySchema, providerUpdateSchema, reviewSchema,
  itemSchema, itemUpdateSchema, groupCreateSchema, joinSchema, statusSchema,
};