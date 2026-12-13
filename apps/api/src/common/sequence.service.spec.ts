import type { Prisma } from '@prisma/client';
import { SequenceService } from './sequence.service';

describe('SequenceService', () => {
  const svc = new SequenceService();
  const txWith = (upsert: jest.Mock) => ({ sequence: { upsert } }) as unknown as Prisma.TransactionClient;

  it('formats SL-YYYY-000001 style numbers', async () => {
    const upsert = jest.fn().mockResolvedValue({ key: 'SL-2026', value: 7 });
    const no = await svc.nextNumber(txWith(upsert), 'SL', new Date('2026-06-15T04:00:00Z'));
    expect(no).toBe('SL-2026-000007');
    expect(upsert.mock.calls[0][0].where).toEqual({ key: 'SL-2026' });
    expect(upsert.mock.calls[0][0].update).toEqual({ value: { increment: 1 } });
  });

  it('retries once when two transactions race to create the first row', async () => {
    const upsert = jest.fn().mockRejectedValueOnce({ code: 'P2002' }).mockResolvedValueOnce({ value: 2 });
    expect(await svc.next(txWith(upsert), 'SI-2026')).toBe(2);
    expect(upsert).toHaveBeenCalledTimes(2);
  });

  it('rethrows other errors', async () => {
    const upsert = jest.fn().mockRejectedValue(new Error('db down'));
    await expect(svc.next(txWith(upsert), 'SI-2026')).rejects.toThrow('db down');
  });
});
