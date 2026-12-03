/** The statuses a supplier can set on their orders: preparing and sending them. Payment and cancelling stay with Lucas Racing. */
export const supplierStatuses = ["confirmed", "in_production", "quality_check", "ready", "shipped", "completed"] as const
export type SupplierStatus = (typeof supplierStatuses)[number]
