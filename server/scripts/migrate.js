import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { dbConfig } from '../src/config.js';

const connection = await mysql.createConnection({ ...dbConfig(), multipleStatements: true });
try {
  await connection.query(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  console.log('Schema is up to date');
} finally {
  await connection.end();
}
