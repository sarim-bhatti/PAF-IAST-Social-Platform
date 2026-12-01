const { z } = require('zod');

// Only https links are accepted (blocks "javascript:" and other odd links).
const deliveryUrl = z
  .string()
  .trim()
  .max(255, 'Link is too long.')
  .refine((v) => v === '' || /^https:\/\/[^\s]+$/i.test(v), { message: 'Delivery link must start with https://' })
  .optional()
  .nullable();

const timings = z.string().trim().max(100, 'Timings are too long.').optional().nullable();
const contact = z.string().trim().max(100, 'Contact is too long.').optional().nullable();

const outletSchema = z.object({
  type: z.enum(['cafeteria', 'mess'], { message: 'Type must be cafeteria or mess.' }),
  name: z.string().trim().min(2, 'Name is too short.').max(100, 'Name is too long.'),
  timings,
  contact,
  deliveryUrl,
});

const outletUpdateSchema = z
  .object({
    name: z.string().trim().min(2, 'Name is too short.').max(100, 'Name is too long.').optional(),
    timings,
    contact,
    deliveryUrl,
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' });

const price = z.number({ message: 'Price must be a number.' }).int('Price must be a whole number.')
  .min(0, 'Price cannot be negative.').max(100000, 'Price is too large.');
const dayOfWeek = z.number().int().min(1, 'Day must be 1 (Monday) to 7 (Sunday).').max(7, 'Day must be 1 (Monday) to 7 (Sunday).');
const meal = z.enum(['breakfast', 'lunch', 'dinner'], { message: 'Meal must be breakfast, lunch or dinner.' });

const itemSchema = z.object({
  category: z.string().trim().min(1, 'Category is required.').max(60, 'Category is too long.'),
  name: z.string().trim().min(1, 'Name is required.').max(100, 'Name is too long.'),
  price: price.optional().nullable(),
  dayOfWeek: dayOfWeek.optional().nullable(),
  meal: meal.optional().nullable(),
});

const itemUpdateSchema = z
  .object({
    category: z.string().trim().min(1).max(60).optional(),
    name: z.string().trim().min(1).max(100).optional(),
    price: price.optional().nullable(),
    dayOfWeek: dayOfWeek.optional().nullable(),
    meal: meal.optional().nullable(),
    isAvailable: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' });

module.exports = { outletSchema, outletUpdateSchema, itemSchema, itemUpdateSchema };