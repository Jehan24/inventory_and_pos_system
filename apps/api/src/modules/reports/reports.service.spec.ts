import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { ReportsService } from './reports.service';

const D = (v: string) => new Prisma.Decimal(v);

describe('ReportsService (FR-26, FR-27, FR-28)', () => {
  let prisma: Record<string, any>;
  let service: ReportsService;

  beforeEach(() => {
    prisma = {
      sale: { findMany: jest.fn() },
      product: { findMany: jest.fn() },
      stockMovement: { groupBy: jest.fn() },
      saleItem: { groupBy: jest.fn() },
    };
    service = new ReportsService(prisma as unknown as PrismaService);
  });

  it('computes daily sales breakdown by payment method, cashier, category and cashless share', async () => {
    prisma.sale.findMany
      .mockResolvedValueOnce([
        {
          id: 1,
          cashierId: 3,
          subtotal: D('100.00'),
          discountAmount: D('0.00'),
          vatAmount: D('12.00'),
          total: D('112.00'),
          createdAt: new Date('2026-12-15T01:00:00Z'),
          completedAt: new Date('2026-12-15T01:00:30Z'),
          cashier: { id: 3, fullName: 'Cash One' },
          payments: [{ method: 'CASH', amount: D('112.00') }],
          items: [{ quantity: 2, unitCost: D('35.00'), lineTotal: D('100.00'), product: { category: { id: 1, name: 'Beverages' } } }],
        },
        {
          id: 2,
          cashierId: 4,
          subtotal: D('100.00'),
          discountAmount: D('20.00'),
          vatAmount: D('9.60'),
          total: D('89.60'),
          createdAt: new Date('2026-12-15T02:00:00Z'),
          completedAt: new Date('2026-12-15T02:00:20Z'),
          cashier: { id: 4, fullName: 'Cash Two' },
          payments: [{ method: 'EWALLET', amount: D('89.60') }],
          items: [{ quantity: 1, unitCost: D('50.00'), lineTotal: D('100.00'), product: { category: { id: 2, name: 'Snacks' } } }],
        },
      ])
      .mockResolvedValueOnce([{ status: 'VOIDED', total: D('50.00') }]);

    const r = await service.dailySales({ date: '2026-12-15', format: 'json' });

    expect(r.summary).toMatchObject({
      completedCount: 2,
      netSales: '201.60',
      totalDiscounts: '20.00',
      totalVat: '21.60',
      estimatedCost: '120.00',
      estimatedGrossProfit: '60.00', // (200 - 20) - 120
      cashlessTotal: '89.60',
      cashlessSharePercent: '44.44',
      avgCheckoutSeconds: 25,
      voidedCount: 1,
      voidedTotal: '50.00',
    });
    expect(r.byPaymentMethod).toHaveLength(3);
    expect(r.byCashier[0].cashierName).toBe('Cash One');
    expect(r.byCategory).toHaveLength(2);
  });

  it('computes inventory valuation, low/out items, and movement totals', async () => {
    prisma.product.findMany.mockResolvedValue([
      {
        id: 1, name: 'Water', barcode: '111', sku: null, unit: 'bottle', stockQty: 0, reorderLevel: 5,
        costPrice: D('10.00'), sellingPrice: D('15.00'), category: { name: 'Beverages' }, supplier: { name: 'ABC' },
      },
      {
        id: 2, name: 'Juice', barcode: '222', sku: null, unit: 'pack', stockQty: 10, reorderLevel: 5,
        costPrice: D('20.00'), sellingPrice: D('30.00'), category: { name: 'Beverages' }, supplier: null,
      },
    ]);
    prisma.stockMovement.groupBy.mockResolvedValue([
      { type: 'STOCK_IN', _count: { _all: 2 }, _sum: { quantity: 50 } },
      { type: 'SALE', _count: { _all: 3 }, _sum: { quantity: -12 } },
    ]);

    const r = await service.inventoryReport({ from: '2026-12-01', to: '2026-12-15', format: 'json' });
    expect(r.summary).toMatchObject({
      totalProducts: 2,
      totalUnits: 10,
      inStockCount: 1,
      outOfStockCount: 1,
      totalCostValue: '200.00',
      totalRetailValue: '300.00',
    });
    expect(r.lowAndOutItems).toHaveLength(1);
    expect(r.movementsSummary.find((m) => m.type === 'SALE')?.netQuantity).toBe(-12);
  });

  it('ranks top-selling and slow-moving products including zero-sale items', async () => {
    prisma.product.findMany.mockResolvedValue([
      { id: 1, name: 'Fast Item', barcode: '1', sku: null, stockQty: 5, reorderLevel: 5, sellingPrice: D('25.00'), category: { name: 'Snacks' } },
      { id: 2, name: 'Idle Item', barcode: '2', sku: null, stockQty: 20, reorderLevel: 5, sellingPrice: D('40.00'), category: { name: 'Snacks' } },
    ]);
    prisma.saleItem.groupBy.mockResolvedValue([
      { productId: 1, _sum: { quantity: 14, lineTotal: D('350.00') } },
    ]);

    const r = await service.topProducts({ from: '2026-12-01', to: '2026-12-15', limit: 5, format: 'json' });
    expect(r.topSelling.map((x) => x.name)).toEqual(['Fast Item']);
    expect(r.slowMoving[0]).toMatchObject({ name: 'Idle Item', unitsSold: 0, currentStock: 20 });
  });
});
