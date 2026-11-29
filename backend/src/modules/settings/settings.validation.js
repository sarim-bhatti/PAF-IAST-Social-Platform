const { z } = require('zod');

const bookingRulesSchema = z.object({
  maxDaysAhead: z
    .number({ message: 'Days ahead must be a number.' })
    .int('Days ahead must be a whole number.')
    .min(1, 'Days ahead must be at least 1.')
    .max(60, 'Days ahead must be at most 60.'),
  maxPerDay: z.object({
    sports: z
      .number({ message: 'Sports limit must be a number.' })
      .int('Sports limit must be a whole number.')
      .min(1, 'Sports limit must be at least 1.')
      .max(8, 'Sports limit must be at most 8.'),
    library_room: z
      .number({ message: 'Library limit must be a number.' })
      .int('Library limit must be a whole number.')
      .min(1, 'Library limit must be at least 1.')
      .max(8, 'Library limit must be at most 8.'),
  }),
});

module.exports = { bookingRulesSchema };