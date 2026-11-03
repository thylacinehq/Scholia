import { Router, Request, Response } from 'express';
import { signSuperAdminToken } from '../../utils/jwt';
import { ok, unauthorized } from '../../utils/response';

const router = Router();

router.post('/login', (req: Request, res: Response) => {
  const { passphrase } = req.body as { passphrase: string };
  if (!passphrase || passphrase !== process.env.SUPER_ADMIN_PASSPHRASE) {
    return unauthorized(res, 'Invalid passphrase');
  }
  const token = signSuperAdminToken();
  return ok(res, { token, role: 'super_admin' }, 'Login successful');
});

export default router;
