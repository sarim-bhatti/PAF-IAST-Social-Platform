// Checks req.body against a Zod schema before the controller runs.
function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      return res.status(400).json({
        success: false,
        message: 'Please correct the highlighted fields.',
        errors,
      });
    }
    req.body = result.data; // cleaned values (trimmed, lowercase email ...)
    next();
  };
}

module.exports = validate;