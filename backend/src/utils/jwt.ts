import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET!;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET!;
const SUPER_ADMIN_JWT_SECRET = process.env.SUPER_ADMIN_JWT_SECRET!;

export const signAccessToken = (payload: Record<string, unknown>) =>
  jwt.sign(payload, JWT_SECRET, { expiresIn: '15m' });

export const signRefreshToken = (payload: Record<string, unknown>) =>
  jwt.sign(payload, JWT_REFRESH_SECRET, { expiresIn: '30d' });

export const signSuperAdminToken = () =>
  jwt.sign({ role: 'super_admin' }, SUPER_ADMIN_JWT_SECRET, { expiresIn: '8h' });

export const verifyAccessToken = (token: string) =>
  jwt.verify(token, JWT_SECRET) as Record<string, unknown>;

export const verifyRefreshToken = (token: string) =>
  jwt.verify(token, JWT_REFRESH_SECRET) as Record<string, unknown>;

export const verifySuperAdminToken = (token: string) =>
  jwt.verify(token, SUPER_ADMIN_JWT_SECRET) as Record<string, unknown>;
