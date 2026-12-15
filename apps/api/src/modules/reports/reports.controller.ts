import { Controller, Get, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  DailySalesQuery,
  dailySalesQuerySchema,
  InventoryReportQuery,
  inventoryReportQuerySchema,
  TopProductsQuery,
  topProductsQuerySchema,
} from './reports.schemas';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  private sendFile(res: Response, buffer: Buffer, filename: string, format: 'csv' | 'pdf'): StreamableFile {
    res.setHeader('Content-Type', format === 'csv' ? 'text/csv; charset=utf-8' : 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.${format}"`);
    return new StreamableFile(buffer);
  }

  // ───────────── Daily Sales (FR-26)
  @Roles(Role.ADMIN)
  @Get('daily-sales')
  @ApiOperation({ summary: 'Daily sales summary by payment method, cashier, and category (FR-26). Supports ?format=json|csv|pdf' })
  async dailySales(
    @Query(new ZodValidationPipe(dailySalesQuerySchema)) q: DailySalesQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (q.format === 'csv' || q.format === 'pdf') {
      const buf = await this.reports.exportDailySales(q, q.format);
      return this.sendFile(res, buf, `daily-sales-${q.date ?? 'today'}`, q.format);
    }
    return this.reports.dailySales(q);
  }

  @Roles(Role.ADMIN)
  @Get('daily-sales.csv')
  @ApiOperation({ summary: 'Export daily sales report as CSV (FR-26, FR-28)' })
  async dailySalesCsv(
    @Query(new ZodValidationPipe(dailySalesQuerySchema)) q: DailySalesQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.sendFile(res, await this.reports.exportDailySales(q, 'csv'), `daily-sales-${q.date ?? 'today'}`, 'csv');
  }

  @Roles(Role.ADMIN)
  @Get('daily-sales.pdf')
  @ApiOperation({ summary: 'Export daily sales report as PDF (FR-26, FR-28)' })
  async dailySalesPdf(
    @Query(new ZodValidationPipe(dailySalesQuerySchema)) q: DailySalesQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.sendFile(res, await this.reports.exportDailySales(q, 'pdf'), `daily-sales-${q.date ?? 'today'}`, 'pdf');
  }

  // ───────────── Inventory Report (FR-27)
  @Roles(Role.ADMIN, Role.INVENTORY_STAFF)
  @Get('inventory')
  @ApiOperation({ summary: 'Inventory valuation, low-stock items, and movement summary by date range (FR-27). Supports ?format=json|csv|pdf' })
  async inventory(
    @Query(new ZodValidationPipe(inventoryReportQuerySchema)) q: InventoryReportQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (q.format === 'csv' || q.format === 'pdf') {
      const buf = await this.reports.exportInventory(q, q.format);
      return this.sendFile(res, buf, 'inventory-report', q.format);
    }
    return this.reports.inventoryReport(q);
  }

  @Roles(Role.ADMIN, Role.INVENTORY_STAFF)
  @Get('inventory.csv')
  @ApiOperation({ summary: 'Export inventory report as CSV (FR-27, FR-28)' })
  async inventoryCsv(
    @Query(new ZodValidationPipe(inventoryReportQuerySchema)) q: InventoryReportQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.sendFile(res, await this.reports.exportInventory(q, 'csv'), 'inventory-report', 'csv');
  }

  @Roles(Role.ADMIN, Role.INVENTORY_STAFF)
  @Get('inventory.pdf')
  @ApiOperation({ summary: 'Export inventory report as PDF (FR-27, FR-28)' })
  async inventoryPdf(
    @Query(new ZodValidationPipe(inventoryReportQuerySchema)) q: InventoryReportQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.sendFile(res, await this.reports.exportInventory(q, 'pdf'), 'inventory-report', 'pdf');
  }

  // ───────────── Top & Slow Products (FR-28)
  @Roles(Role.ADMIN)
  @Get('top-products')
  @ApiOperation({ summary: 'Top-selling and slow-moving products by date range (FR-28). Supports ?format=json|csv|pdf' })
  async topProducts(
    @Query(new ZodValidationPipe(topProductsQuerySchema)) q: TopProductsQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (q.format === 'csv' || q.format === 'pdf') {
      const buf = await this.reports.exportTopProducts(q, q.format);
      return this.sendFile(res, buf, 'top-products-report', q.format);
    }
    return this.reports.topProducts(q);
  }

  @Roles(Role.ADMIN)
  @Get('top-products.csv')
  @ApiOperation({ summary: 'Export top/slow products report as CSV (FR-28)' })
  async topProductsCsv(
    @Query(new ZodValidationPipe(topProductsQuerySchema)) q: TopProductsQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.sendFile(res, await this.reports.exportTopProducts(q, 'csv'), 'top-products-report', 'csv');
  }

  @Roles(Role.ADMIN)
  @Get('top-products.pdf')
  @ApiOperation({ summary: 'Export top/slow products report as PDF (FR-28)' })
  async topProductsPdf(
    @Query(new ZodValidationPipe(topProductsQuerySchema)) q: TopProductsQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.sendFile(res, await this.reports.exportTopProducts(q, 'pdf'), 'top-products-report', 'pdf');
  }
}
