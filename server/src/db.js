import mysql from 'mysql2/promise';

export function createPool(config) {
  return mysql.createPool({
    ...config,
    connectionLimit: 5,
    maxIdle: 2,
    idleTimeout: 60_000, // serverless databases drop idle connections
    enableKeepAlive: true,
    dateStrings: true,
    decimalNumbers: true,
  });
}
