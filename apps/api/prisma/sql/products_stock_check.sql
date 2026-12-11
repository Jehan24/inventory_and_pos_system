-- NFR-09 / BRL-01: stock quantity can never become negative.
-- Prisma cannot express CHECK constraints in schema.prisma, so this is applied as a custom SQL migration.
-- Requires MySQL 8.0.16+ (CHECK constraints are enforced from that version).
ALTER TABLE `products`
  ADD CONSTRAINT `chk_products_stock_nonneg` CHECK (`stock_qty` >= 0);
