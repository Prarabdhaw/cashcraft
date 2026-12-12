import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function notFound(req, res) {
  res.status(404).json({ error: 'Not found' });
}

// Express 5 forwards rejected promises here automatically.
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Invalid input',
      details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
  }
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong' : err.message });
}
