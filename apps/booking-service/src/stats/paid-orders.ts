import { OrderStatus, Prisma } from "../generated/prisma";

/**
 * Which orders had money collected — the base of every revenue figure (revenue = totalAmount - refundedAmount).
 * Not just PAID / TICKET_ISSUED: an order also ends up CANCELED once all its tickets are gone, either refunded (it
 * must stay in the gross and in the refunded total) or given up by the buyer without a refund (the money is kept).
 * An order canceled before payment has neither a refund nor a voided ticket, so it doesn't count.
 * refundedAmount only grows when a refund is COMPLETED, so a refund still waiting to be sent isn't subtracted yet.
 */
export const PAID_ORDER_WHERE: Prisma.OrderWhereInput = {
  OR: [
    { status: { in: [OrderStatus.PAID, OrderStatus.TICKET_ISSUED] } },
    { status: OrderStatus.CANCELED, OR: [{ refundedAmount: { gt: 0 } }, { items: { some: { refundedAt: { not: null } } } }] },
  ],
};

/** The same rule for raw SQL over an "Order" row aliased `o`. `orderItemTable` is prisma.table("OrderItem"). */
export function paidOrderSql(orderItemTable: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`(o."status" IN ('PAID', 'TICKET_ISSUED') OR (o."status" = 'CANCELED' AND (o."refundedAmount" > 0 OR EXISTS (SELECT 1 FROM ${orderItemTable} x WHERE x."orderId" = o."id" AND x."refundedAt" IS NOT NULL))))`;
}
