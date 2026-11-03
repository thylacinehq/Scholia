import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.DATABASE_HOST || '/var/run/postgresql',
        user: process.env.DATABASE_USER || 'agentai',
        database: process.env.DATABASE_NAME || 'pulse_db',
      },
);

Object.assign(pool.options, { max: 20, idleTimeoutMillis: 30000, connectionTimeoutMillis: 2000 });

pool.on('error', (err) => {
  console.error('Unexpected DB pool error', err);
});

export const query = (text: string, params?: unknown[]) => pool.query(text, params);

export const getClient = () => pool.connect();

export default pool;
