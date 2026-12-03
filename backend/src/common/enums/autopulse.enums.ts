export enum UserRole {
  CUSTOMER = 'CUSTOMER',
  TECHNICIAN = 'TECHNICIAN',
  WORKSHOP_MANAGER = 'WORKSHOP_MANAGER',
}

export enum AccountStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  DISABLED = 'DISABLED',
}

export enum TechnicianAvailability {
  AVAILABLE = 'AVAILABLE',
  BUSY = 'BUSY',
  UNAVAILABLE = 'UNAVAILABLE',
}

export enum AppointmentStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
}

export enum ServiceProgress {
  VEHICLE_RECEIVED = 'VEHICLE_RECEIVED',
  UNDER_INSPECTION = 'UNDER_INSPECTION',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  RELEASED = 'RELEASED',
}

export enum InventoryTransactionType {
  INCOMING = 'INCOMING',
  RESTOCKED = 'RESTOCKED',
  SALE = 'SALE',
  USAGE = 'USAGE',
  ADJUSTMENT = 'ADJUSTMENT',
  RETURN = 'RETURN',
}

export enum PaymentStatus {
  UNPAID = 'UNPAID',
  PARTIALLY_PAID = 'PARTIALLY_PAID',
  PAID = 'PAID',
  VOIDED = 'VOIDED',
}

export enum PaymentMethod {
  CASH = 'CASH',
  CARD = 'CARD',
  BANK_TRANSFER = 'BANK_TRANSFER',
  EWALLET = 'EWALLET',
  OTHER = 'OTHER',
}

export enum ReminderType {
  DATE = 'DATE',
  MILEAGE = 'MILEAGE',
  DATE_AND_MILEAGE = 'DATE_AND_MILEAGE',
}

export enum ReminderStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  COMPLETED = 'COMPLETED',
  DISMISSED = 'DISMISSED',
}
