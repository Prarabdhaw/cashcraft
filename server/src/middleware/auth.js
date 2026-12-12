import jwt from 'jsonwebtoken';
import { HttpError } from './errors.js';

export const COOKIE = 'session';
const WEEK = 7 * 24 * 60 * 60 * 1000;

export const cookieOptions = (config) => ({
  httpOnly: true, secure: config.production, sameSite: 'lax', path: '/', maxAge: WEEK,
});

export function setSession(res, config, userId) {
  const token = jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: '7d', algorithm: 'HS256' });
  res.cookie(COOKIE, token, cookieOptions(config));
}

export const requireAuth = (config, pool) => async (req, res, next) => {
  let payload;
  try {
    payload = jwt.verify(req.cookies?.[COOKIE] ?? '', config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Please sign in');
  }
  const [rows] = await pool.execute(
    'SELECT id, google_sub, email, name, avatar_url, created_at FROM users WHERE id = ?', [payload.sub]);
  if (!rows.length) throw new HttpError(401, 'Please sign in');
  req.user = rows[0];
  next();
};

// CSRF defence on top of SameSite=Lax: writes need a custom header, which a
// cross-site page cannot send without passing the CORS preflight.
export function requireCsrfHeader(req, res, next) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('X-Requested-With') !== 'fetch') {
    throw new HttpError(403, 'Missing X-Requested-With header');
  }
  next();
}
