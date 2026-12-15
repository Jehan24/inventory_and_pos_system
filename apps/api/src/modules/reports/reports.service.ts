import { Injectable } from '@nestjs/common';
import { PaymentMethod, PaymentStatus, Prisma, SaleStatus, StockMovementType } from '@prisma/client';
import { manilaDateString, manilaDayEndExclusive, manilaDayStart } from '../../common/utils/dates';
import { PrismaService } from '../../prisma/prisma.service';
import { stockStatus } from '../inventory/stock-status';
import { PdfReportDoc, toCsv, toPdf } from './report-export';
import type { DailySalesQuery, InventoryReportQuery, TopProductsQuery } from './reports.schemas';

const D = Prisma.Decimal;
const round2 = (d: Prisma.Decimal) => d.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

function shiftManilaDate(ymd: string, deltaDays: number): string {
  const dt = new Date(`${ymd}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  // ───────────── FR-26 Daily Sales Report
  async dailySales(q: DailySalesQuery) {
    const date = q.date ?? manilaDateString();
    const start = manilaDayStart(date);
    const end = manilaDayEndExclusive(date);

    const [completed, voidedOrRefunded] = await Promise.all([
      this.prisma.sale.findMany({
        where: { status: SaleStatus.COMPLETED, completedAt: { gte: start, lt: end } },
        include: {
          cashier: { select: { id: true, fullName: true } },
          payments: { where: { status: PaymentStatus.PAID }, select: { method: true, amount: true } },
          items: {
            select: {
              quantity: true,
              unitCost: true,
              lineTotal: true,
              product: { select: { category: { select: { id: true, name: true } } } },
            },
          },
        },
      }),
      this.prisma.sale.findMany({
        where: {
          status: { in: [SaleStatus.VOIDED, SaleStatus.REFUNDED] },
          completedAt: { not: null },
          voidedAt: { gte: start, lt: end },
        },
        select: { status: true, total: true },
      }),
    ]);

    let grossSubtotal = new D(0);
    let totalDiscounts = new D(0);
    let totalVat = new D(0);
    let netSales = new D(0);
    let estimatedCost = new D(0);
    let checkoutSecondsSum = 0;

    const methodMap = new Map<PaymentMethod, { count: number; total: Prisma.Decimal }>([
      [PaymentMethod.CASH, { count: 0, total: new D(0) }],
      [PaymentMethod.EWALLET, { count: 0, total: new D(0) }],
      [PaymentMethod.CARD, { count: 0, total: new D(0) }],
    ]);
    const cashierMap = new Map<number, { cashierId: number; cashierName: string; salesCount: number; totalSales: Prisma.Decimal; discounts: Prisma.Decimal }>();
    const categoryMap = new Map<string, { categoryName: string; itemsSold: number; grossLineRevenue: Prisma.Decimal }>();

    for (const s of completed) {
      grossSubtotal = grossSubtotal.plus(s.subtotal);
      totalDiscounts = totalDiscounts.plus(s.discountAmount);
      totalVat = totalVat.plus(s.vatAmount);
      netSales = netSales.plus(s.total);

      if (s.completedAt) {
        checkoutSecondsSum += Math.max(0, (s.completedAt.getTime() - s.createdAt.getTime()) / 1000);
      }

      for (const p of s.payments) {
        const entry = methodMap.get(p.method);
        if (entry) {
          entry.count += 1;
          entry.total = entry.total.plus(p.amount);
        }
      }

      const cRow = cashierMap.get(s.cashierId) ?? {
        cashierId: s.cashierId,
        cashierName: s.cashier.fullName,
        salesCount: 0,
        totalSales: new D(0),
        discounts: new D(0),
      };
      cRow.salesCount += 1;
      cRow.totalSales = cRow.totalSales.plus(s.total);
      cRow.discounts = cRow.discounts.plus(s.discountAmount);
      cashierMap.set(s.cashierId, cRow);

      for (const item of s.items) {
        estimatedCost = estimatedCost.plus(item.unitCost.mul(item.quantity));
        const catName = item.product.category.name;
        const catRow = categoryMap.get(catName) ?? { categoryName: catName, itemsSold: 0, grossLineRevenue: new D(0) };
        catRow.itemsSold += item.quantity;
        catRow.grossLineRevenue = catRow.grossLineRevenue.plus(item.lineTotal);
        categoryMap.set(catName, catRow);
      }
    }

    const netExVat = round2(grossSubtotal.minus(totalDiscounts));
    const estimatedGrossProfit = round2(netExVat.minus(estimatedCost));

    const cashlessTotal = (methodMap.get(PaymentMethod.EWALLET)?.total ?? new D(0)).plus(
      methodMap.get(PaymentMethod.CARD)?.total ?? new D(0),
    );
    const cashlessSharePercent = netSales.gt(0)
      ? round2(cashlessTotal.mul(100).div(netSales)).toFixed(2)
      : '0.00';

    let voidedCount = 0;
    let voidedTotal = new D(0);
    let refundedCount = 0;
    let refundedTotal = new D(0);
    for (const vr of voidedOrRefunded) {
      if (vr.status === SaleStatus.VOIDED) {
        voidedCount += 1;
        voidedTotal = voidedTotal.plus(vr.total);
      } else {
        refundedCount += 1;
        refundedTotal = refundedTotal.plus(vr.total);
      }
    }

    const byPaymentMethod = ([PaymentMethod.CASH, PaymentMethod.EWALLET, PaymentMethod.CARD] as PaymentMethod[]).map((m) => {
      const e = methodMap.get(m)!;
      const share = netSales.gt(0) ? round2(e.total.mul(100).div(netSales)).toFixed(2) : '0.00';
      return { method: m, count: e.count, total: round2(e.total).toFixed(2), sharePercent: share };
    });

    const byCashier = [...cashierMap.values()]
      .sort((a, b) => Number(b.totalSales.minus(a.totalSales)))
      .map((c) => ({
        cashierId: c.cashierId,
        cashierName: c.cashierName,
        salesCount: c.salesCount,
        discounts: round2(c.discounts).toFixed(2),
        totalSales: round2(c.totalSales).toFixed(2),
      }));

    const byCategory = [...categoryMap.values()]
      .sort((a, b) => Number(b.grossLineRevenue.minus(a.grossLineRevenue)))
      .map((c) => ({
        categoryName: c.categoryName,
        itemsSold: c.itemsSold,
        grossLineRevenue: round2(c.grossLineRevenue).toFixed(2),
      }));

    return {
      date,
      summary: {
        completedCount: completed.length,
        grossSubtotal: round2(grossSubtotal).toFixed(2),
        totalDiscounts: round2(totalDiscounts).toFixed(2),
        netExVat: netExVat.toFixed(2),
        totalVat: round2(totalVat).toFixed(2),
        netSales: round2(netSales).toFixed(2),
        estimatedCost: round2(estimatedCost).toFixed(2),
        estimatedGrossProfit: estimatedGrossProfit.toFixed(2),
        cashlessTotal: round2(cashlessTotal).toFixed(2),
        cashlessSharePercent,
        avgCheckoutSeconds: completed.length > 0 ? Math.round(checkoutSecondsSum / completed.length) : 0,
        voidedCount,
        voidedTotal: round2(voidedTotal).toFixed(2),
        refundedCount,
        refundedTotal: round2(refundedTotal).toFixed(2),
      },
      byPaymentMethod,
      byCashier,
      byCategory,
    };
  }

  async exportDailySales(q: DailySalesQuery, format: 'csv' | 'pdf'): Promise<Buffer> {
    const data = await this.dailySales(q);
    const sections = [
      {
        heading: 'By Payment Method',
        headers: ['Method', 'Transactions', 'Total (PHP)', 'Share (%)'],
        rows: data.byPaymentMethod.map((r) => [r.method, r.count, r.total, `${r.sharePercent}%`]),
      },
      {
        heading: 'By Cashier',
        headers: ['Cashier', 'Sales', 'Discounts (PHP)', 'Total Sales (PHP)'],
        rows: data.byCashier.map((r) => [r.cashierName, r.salesCount, r.discounts, r.totalSales]),
      },
      {
        heading: 'By Category',
        headers: ['Category', 'Units Sold', 'Line Revenue (PHP)'],
        rows: data.byCategory.map((r) => [r.categoryName, r.itemsSold, r.grossLineRevenue]),
      },
    ];
    if (format === 'csv') return toCsv(sections);

    const doc: PdfReportDoc = {
      title: 'Daily Sales Report',
      subtitle: `Date: ${data.date} (Asia/Manila)`,
      summary: [
        ['Completed Sales', String(data.summary.completedCount)],
        ['Net Sales (incl. VAT)', `PHP ${data.summary.netSales}`],
        ['Discounts / VAT', `PHP ${data.summary.totalDiscounts} / PHP ${data.summary.totalVat}`],
        ['Cashless Share', `${data.summary.cashlessSharePercent}% (PHP ${data.summary.cashlessTotal})`],
        ['Est. Gross Profit (ex-VAT)', `PHP ${data.summary.estimatedGrossProfit}`],
        ['Voids / Refunds', `${data.summary.voidedCount} void (PHP ${data.summary.voidedTotal}), ${data.summary.refundedCount} refund (PHP ${data.summary.refundedTotal})`],
      ],
      sections,
    };
    return toPdf(doc);
  }

  // ───────────── FR-27 Inventory Report
  async inventoryReport(q: InventoryReportQuery) {
    const to = q.to ?? manilaDateString();
    const from = q.from ?? shiftManilaDate(to, -29);
    const start = manilaDayStart(from);
    const end = manilaDayEndExclusive(to);

    const [products, movementGroups] = await Promise.all([
      this.prisma.product.findMany({
        where: { archived: false },
        orderBy: [{ stockQty: 'asc' }, { name: 'asc' }],
        include: {
          category: { select: { name: true } },
          supplier: { select: { name: true } },
        },
      }),
      this.prisma.stockMovement.groupBy({
        by: ['type'],
        where: { createdAt: { gte: start, lt: end } },
        _count: { _all: true },
        _sum: { quantity: true },
      }),
    ]);

    let totalUnits = 0;
    let inStockCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let totalCostValue = new D(0);
    let totalRetailValue = new D(0);

    const items = products.map((p) => {
      const status = stockStatus(p.stockQty, p.reorderLevel);
      totalUnits += p.stockQty;
      if (status === 'IN_STOCK') inStockCount += 1;
      else if (status === 'LOW_STOCK') lowStockCount += 1;
      else outOfStockCount += 1;

      const qtyDec = new D(Math.max(0, p.stockQty));
      const costVal = round2(p.costPrice.mul(qtyDec));
      const retailVal = round2(p.sellingPrice.mul(qtyDec));
      totalCostValue = totalCostValue.plus(costVal);
      totalRetailValue = totalRetailValue.plus(retailVal);

      return {
        id: p.id,
        name: p.name,
        barcode: p.barcode,
        sku: p.sku,
        categoryName: p.category.name,
        supplierName: p.supplier?.name ?? null,
        unit: p.unit,
        stockQty: p.stockQty,
        reorderLevel: p.reorderLevel,
        status,
        costPrice: p.costPrice.toFixed(2),
        sellingPrice: p.sellingPrice.toFixed(2),
        stockCostValue: costVal.toFixed(2),
        stockRetailValue: retailVal.toFixed(2),
      };
    });

    const lowAndOutItems = items.filter((i) => i.status !== 'IN_STOCK');

    const groupByType = new Map(movementGroups.map((g) => [g.type, g]));
    const movementsSummary = (
      [StockMovementType.STOCK_IN, StockMovementType.SALE, StockMovementType.VOID, StockMovementType.REFUND, StockMovementType.ADJUSTMENT] as StockMovementType[]
    ).map((type) => {
      const g = groupByType.get(type);
      return {
        type,
        movementCount: g?._count._all ?? 0,
        netQuantity: g?._sum.quantity ?? 0,
      };
    });

    return {
      from,
      to,
      summary: {
        totalProducts: products.length,
        totalUnits,
        inStockCount,
        lowStockCount,
        outOfStockCount,
        totalCostValue: round2(totalCostValue).toFixed(2),
        totalRetailValue: round2(totalRetailValue).toFixed(2),
      },
      movementsSummary,
      lowAndOutItems,
      items,
    };
  }

  async exportInventory(q: InventoryReportQuery, format: 'csv' | 'pdf'): Promise<Buffer> {
    const data = await this.inventoryReport(q);
    const sections = [
      {
        heading: `Low & Out-of-Stock Items (${data.lowAndOutItems.length})`,
        headers: ['Product', 'Category', 'Qty', 'Reorder', 'Status'],
        rows: data.lowAndOutItems.map((i) => [i.name, i.categoryName, i.stockQty, i.reorderLevel, i.status]),
      },
      {
        heading: `Movements Summary (${data.from} to ${data.to})`,
        headers: ['Movement Type', 'Count', 'Net Qty Change'],
        rows: data.movementsSummary.map((m) => [m.type, m.movementCount, m.netQuantity]),
      },
      {
        heading: 'All Active Stock',
        headers: ['Product', 'Category', 'Qty', 'Cost Value', 'Retail Value'],
        rows: data.items.map((i) => [i.name, i.categoryName, i.stockQty, i.stockCostValue, i.stockRetailValue]),
      },
    ];
    if (format === 'csv') return toCsv(sections);

    return toPdf({
      title: 'Inventory Valuation & Stock Report',
      subtitle: `Movements Window: ${data.from} to ${data.to} (Asia/Manila)`,
      summary: [
        ['Active Products / Total Units', `${data.summary.totalProducts} / ${data.summary.totalUnits}`],
        ['Stock Status Counts', `In: ${data.summary.inStockCount}, Low: ${data.summary.lowStockCount}, Out: ${data.summary.outOfStockCount}`],
        ['Total Stock Cost Value', `PHP ${data.summary.totalCostValue}`],
        ['Total Stock Retail Value', `PHP ${data.summary.totalRetailValue}`],
      ],
      sections,
    });
  }

  // ───────────── FR-28 Top & Slow-Moving Products Report
  async topProducts(q: TopProductsQuery) {
    const to = q.to ?? manilaDateString();
    const from = q.from ?? shiftManilaDate(to, -29);
    const start = manilaDayStart(from);
    const end = manilaDayEndExclusive(to);
    const limit = q.limit ?? 10;

    const [products, soldGroups] = await Promise.all([
      this.prisma.product.findMany({
        where: { archived: false },
        select: {
          id: true,
          name: true,
          barcode: true,
          sku: true,
          stockQty: true,
          reorderLevel: true,
          sellingPrice: true,
          category: { select: { name: true } },
        },
      }),
      this.prisma.saleItem.groupBy({
        by: ['productId'],
        where: {
          sale: { status: SaleStatus.COMPLETED, completedAt: { gte: start, lt: end } },
        },
        _sum: { quantity: true, lineTotal: true },
      }),
    ]);

    const soldMap = new Map(
      soldGroups.map((g) => [
        g.productId,
        {
          unitsSold: g._sum.quantity ?? 0,
          grossRevenue: round2(g._sum.lineTotal ?? new D(0)),
        },
      ]),
    );

    const rows = products.map((p) => {
      const sold = soldMap.get(p.id);
      return {
        productId: p.id,
        name: p.name,
        barcode: p.barcode,
        sku: p.sku,
        categoryName: p.category.name,
        currentStock: p.stockQty,
        reorderLevel: p.reorderLevel,
        sellingPrice: p.sellingPrice.toFixed(2),
        unitsSold: sold?.unitsSold ?? 0,
        grossRevenue: (sold?.grossRevenue ?? new D(0)).toFixed(2),
      };
    });

    const topSelling = [...rows]
      .filter((r) => r.unitsSold > 0)
      .sort((a, b) => b.unitsSold - a.unitsSold || Number(b.grossRevenue) - Number(a.grossRevenue) || a.name.localeCompare(b.name))
      .slice(0, limit);

    const slowMoving = [...rows]
      .sort((a, b) => a.unitsSold - b.unitsSold || b.currentStock - a.currentStock || a.name.localeCompare(b.name))
      .slice(0, limit);

    return { from, to, limit, topSelling, slowMoving };
  }

  async exportTopProducts(q: TopProductsQuery, format: 'csv' | 'pdf'): Promise<Buffer> {
    const data = await this.topProducts(q);
    const sections = [
      {
        heading: `Top ${data.limit} Selling Products`,
        headers: ['Product', 'Category', 'Units Sold', 'Gross Revenue (PHP)', 'Stock'],
        rows: data.topSelling.map((r) => [r.name, r.categoryName, r.unitsSold, r.grossRevenue, r.currentStock]),
      },
      {
        heading: `Slowest ${data.limit} Moving Products`,
        headers: ['Product', 'Category', 'Units Sold', 'Gross Revenue (PHP)', 'Stock'],
        rows: data.slowMoving.map((r) => [r.name, r.categoryName, r.unitsSold, r.grossRevenue, r.currentStock]),
      },
    ];
    if (format === 'csv') return toCsv(sections);

    return toPdf({
      title: 'Top & Slow-Moving Products Report',
      subtitle: `Period: ${data.from} to ${data.to} (Asia/Manila)`,
      summary: [
        ['Date Range', `${data.from} to ${data.to}`],
        ['Limit', String(data.limit)],
      ],
      sections,
    });
  }
}
