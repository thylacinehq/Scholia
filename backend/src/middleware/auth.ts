import { Response, NextFunction } from 'express';
import { AuthRequest, SuperAdminRequest } from '../types';
import { verifyAccessToken, verifySuperAdminToken } from '../utils/jwt';
import { unauthorized } from '../utils/response';

export const requireAuth = (req: AuthRequest, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return unauthorized(res);

  try {
    const token = header.slice(7);
    const payload = verifyAccessToken(token) as {
      id: string;
      tenantId: string;
      email: string;
      role: string;
    };
    req.user = payload;
    next();
  } catch {
    unauthorized(res, 'Invalid or expired token');
  }
};

export const requireSuperAdmin = (req: SuperAdminRequest, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return unauthorized(res);

  try {
    const token = header.slice(7);
    verifySuperAdminToken(token);
    req.superAdmin = { authenticated: true };
    next();
  } catch {
    unauthorized(res, 'Invalid super admin token');
  }
};

export const requireRole = (roles: string[]) =>
  (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) return unauthorized(res);
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Insufficient permissions' });
    }
    next();
  };
