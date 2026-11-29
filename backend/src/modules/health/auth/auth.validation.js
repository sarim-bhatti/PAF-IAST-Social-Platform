const { z } = require('zod');
const { allowedEmailDomain } = require('../../config/env');

// ASSUMPTION: format taken from sample registration numbers such as B25F0656CS005.
// Change this pattern if PAF-IAST numbers differ.
const registrationNoPattern = /^[A-Za-z]\d{2}[A-Za-z]\d{4}[A-Za-z]{2,3}\d{3}$/;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(150, 'Email is too long.')
  .email('Enter a valid email address.')
  .refine((value) => !allowedEmailDomain || value.endsWith(`@${allowedEmailDomain}`), {
    message: `Email must end with @${allowedEmailDomain}`,
  });

// bcrypt only uses the first 72 characters, so we cap the length there.
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password must be at most 72 characters.')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
  .regex(/\d/, 'Password must contain at least one number.');

const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(3, 'Full name must be at least 3 characters.')
    .max(100, 'Full name is too long.')
    .regex(/^[A-Za-z][A-Za-z .'-]*$/, 'Name may contain letters, spaces and . \' - only.'),
  email,
  registrationNo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(registrationNoPattern, 'Enter a valid registration number, e.g. B25F0656CS005.'),
  password,
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Email is required.'),
  password: z.string().min(1, 'Password is required.').max(72),
});

module.exports = { registerSchema, loginSchema };