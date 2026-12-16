jest.mock('@nestjs/jwt', () => ({ JwtService: { signAsync: jest.fn() } }));

import { AuthService } from '../../src/auth/auth.service';
import { isTokenCurrent } from '../../src/auth/token-version';

process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret';

describe('WBT-LOGIN-004 logout', () => {
  it('logout menaikkan tokenVersion user', async () => {
    const prisma: any = {
      user: { update: jest.fn().mockResolvedValue({ tokenVersion: 2 }) },
    };
    const service = new AuthService(prisma, {} as any);

    await expect(service.logout(7)).resolves.toEqual({ ok: true });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: { tokenVersion: { increment: 1 } },
    });
  });

  it('token versi lama dianggap tidak valid', () => {
    expect(isTokenCurrent(2, 3)).toBe(false);
  });

  it('token versi aktif dianggap valid', () => {
    expect(isTokenCurrent(3, 3)).toBe(true);
  });

  it('token tanpa tv cocok dengan versi 0', () => {
    expect(isTokenCurrent(undefined, 0)).toBe(true);
  });
});