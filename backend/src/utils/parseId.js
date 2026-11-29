const HttpError = require('./httpError');

// Turns a URL value like "5" into the number 5, or rejects bad values.
function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) {
    throw new HttpError(400, 'Invalid id.');
  }
  return id;
}

module.exports = parseId;