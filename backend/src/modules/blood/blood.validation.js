const { z } = require('zod');

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

// Spaces and dashes are removed first; then 10 to 13 digits with an optional leading +.
const phone = z
  .string({ message: 'Phone number is required.' })
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .refine((v) => /^\+?\d{10,13}$/.test(v), { message: 'Enter a valid phone number (10 to 13 digits).' });

const donorSchema = z.object({
  bloodGroup: z.enum(GROUPS, { message: 'Please choose a blood group.' }),
  phone,
  isAvailable: z.boolean().optional(),
  consent: z.literal(true, { message: 'You must agree to be contacted through the platform.' }),
});

const requestSchema = z.object({
  donorId: z.number({ message: 'Donor is required.' }).int().min(1),
  message: z.string().trim().max(200, 'Message must be at most 200 characters.').optional().nullable(),
});

const respondSchema = z.object({
  action: z.enum(['accept', 'decline'], { message: 'Action must be accept or decline.' }),
});

module.exports = { GROUPS, donorSchema, requestSchema, respondSchema };