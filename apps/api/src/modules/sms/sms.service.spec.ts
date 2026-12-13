import type { SmsLog } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { lowStockMessage, SmsService } from './sms.service';
import { SMS_MAX_ATTEMPTS, SmsGateway, SmsUnavailableError } from './sms.types';

describe('SmsService (FR-13)', () => {
  let prisma: Record<string, any>;
  let gateway: { send: jest.Mock };
  let service: SmsService;
  const low = { id: 1, name: 'Canned Sardines 155g', stockQty: 4, reorderLevel: 10 };
  const log = (o: Partial<SmsLog> = {}) => ({ id: 1, toNumber: '09171234567', message: 'm', attempts: 0, status: 'PENDING', ...o }) as SmsLog;

  beforeEach(() => {
    prisma = {
      product: { findMany: jest.fn().mockResolvedValue([low]) },
      setting: { findUnique: jest.fn().mockResolvedValue({ smsAlertNumber: '09171234567' }) },
      smsLog: { create: jest.fn().mockImplementation(async ({ data }) => log({ ...data })), update: jest.fn(), findMany: jest.fn() },
    };
    gateway = { send: jest.fn().mockResolvedValue({ messageId: 'M1' }) };
    service = new SmsService(prisma as unknown as PrismaService, gateway as unknown as SmsGateway);
  });

  it('builds the SRS message format', () => {
    expect(lowStockMessage(low)).toBe('Low stock: Canned Sardines 155g - 4 left, reorder level 10.');
  });

  it('sends one alert for a low product and marks it SENT', async () => {
    await service.notifyLowStock([1]);
    expect(prisma.smsLog.create.mock.calls[0][0].data).toMatchObject({ productId: 1, toNumber: '09171234567', status: 'PENDING' });
    expect(gateway.send).toHaveBeenCalledWith('09171234567', 'Low stock: Canned Sardines 155g - 4 left, reorder level 10.');
    expect(prisma.smsLog.update.mock.calls[0][0].data).toMatchObject({ status: 'SENT', providerMessageId: 'M1', attempts: 1 });
  });

  it('ignores products above their reorder level', async () => {
    prisma.product.findMany.mockResolvedValue([{ ...low, stockQty: 11 }]);
    await service.notifyLowStock([1]);
    expect(prisma.smsLog.create).not.toHaveBeenCalled();
    expect(gateway.send).not.toHaveBeenCalled();
  });

  it('sends at most one alert per product per day (unique violation = already alerted)', async () => {
    prisma.smsLog.create.mockRejectedValue({ code: 'P2002' });
    await service.notifyLowStock([1]);
    expect(gateway.send).not.toHaveBeenCalled();
  });

  it('skips quietly when no alert number is configured', async () => {
    prisma.setting.findUnique.mockResolvedValue({ smsAlertNumber: null });
    await service.notifyLowStock([1]);
    expect(prisma.smsLog.create).not.toHaveBeenCalled();
  });

  it('keeps the message PENDING when the provider fails, and never throws (NFR-08)', async () => {
    gateway.send.mockRejectedValue(new SmsUnavailableError('timeout'));
    await expect(service.notifyLowStock([1])).resolves.toBeUndefined();
    expect(prisma.smsLog.update.mock.calls[0][0].data).toMatchObject({ status: 'PENDING', attempts: 1, lastError: 'timeout' });
  });

  it('never throws even when the database fails', async () => {
    prisma.product.findMany.mockRejectedValue(new Error('db down'));
    await expect(service.notifyLowStock([1])).resolves.toBeUndefined();
  });

  it('marks a message FAILED after the maximum number of attempts', async () => {
    gateway.send.mockRejectedValue(new Error('still down'));
    await service.deliver(log({ attempts: SMS_MAX_ATTEMPTS - 1 }));
    expect(prisma.smsLog.update.mock.calls[0][0].data.status).toBe('FAILED');
  });

  it('retryPending delivers PENDING messages and counts successes', async () => {
    prisma.smsLog.findMany.mockResolvedValue([log({ id: 1 }), log({ id: 2 })]);
    gateway.send.mockResolvedValueOnce({ messageId: 'A' }).mockRejectedValueOnce(new Error('x'));
    expect(await service.retryPending()).toBe(1);
  });
});
