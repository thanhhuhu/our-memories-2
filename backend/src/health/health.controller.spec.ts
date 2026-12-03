import { ServiceUnavailableException } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  const setup = async (execute: () => Promise<unknown>) => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: getDrizzleToken(), useValue: { execute } }],
    }).compile();
    return moduleRef.get(HealthController);
  };

  it('reports ok when the database answers', async () => {
    const controller = await setup(vi.fn().mockResolvedValue({ rows: [] }));
    await expect(controller.check()).resolves.toEqual({ status: 'ok', database: 'up' });
  });

  it('returns 503 when the database is down', async () => {
    const controller = await setup(vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));
    await expect(controller.check()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
