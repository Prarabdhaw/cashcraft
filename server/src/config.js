export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const required = ['DB_HOST', 'DB_USER', 'DB_NAME', 'JWT_SECRET', 'GOOGLE_CLIENT_ID'];
  const missing = required.filter((k) => !env[k]);
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  if (production && env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  return {
    production,
    port: Number(env.PORT || 4000),
    jwtSecret: env.JWT_SECRET,
    googleClientId: env.GOOGLE_CLIENT_ID,
    clientOrigins: (env.CLIENT_ORIGIN || 'http://localhost:5173')
      .split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
    db: dbConfig(env),
  };
}

export function dbConfig(env = process.env) {
  return {
    host: env.DB_HOST,
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER,
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME,
    ssl: env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
  };
}
