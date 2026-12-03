export type UserRole = 'CUSTOMER' | 'TECHNICIAN' | 'WORKSHOP_MANAGER';
export type AccountStatus = 'PENDING' | 'ACTIVE' | 'DISABLED';
export type TechnicianAvailability = 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE';
export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
export type ServiceProgress =
  | 'VEHICLE_RECEIVED'
  | 'UNDER_INSPECTION'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'RELEASED';
export type InventoryTransactionType = 'INCOMING' | 'RESTOCKED' | 'USAGE' | 'ADJUSTMENT' | 'RETURN' | 'SALE';
export type PaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'VOIDED';
export type PaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'EWALLET' | 'OTHER';
export type ReminderType = 'DATE' | 'MILEAGE' | 'DATE_AND_MILEAGE';
export type ReminderStatus = 'PENDING' | 'SENT' | 'COMPLETED' | 'DISMISSED';

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface Technician {
  technicianId: number;
  userId: number;
  specialization: string;
  availabilityStatus: TechnicianAvailability;
  hireDate: string | null;
  shiftStart: string | null;
  shiftEnd: string | null;
  user?: UserAccount;
}

export interface UserAccount {
  userId: number;
  fullName: string;
  email?: string;
  phoneNumber?: string | null;
  role: UserRole;
  accountStatus: AccountStatus;
  createdAt: string;
  updatedAt: string;
  technicianProfile?: Technician | null;
}

export interface Vehicle {
  vehicleId: number;
  ownerUserId: number;
  plateNumber: string;
  make: string;
  model: string;
  year: number;
  chassisNumber: string | null;
  currentMileage: number;
  createdAt: string;
  updatedAt: string;
  owner?: UserAccount;
}

export interface ServiceType {
  serviceTypeId: number;
  serviceName: string;
  description: string | null;
  estimatedDuration: number;
  basePrice: number;
  recommendedIntervalKm: number | null;
  recommendedIntervalMonths: number | null;
  isActive: boolean;
  imagePath: string | null;
  imageType: 'built_in' | 'custom' | null;
}

export interface InventoryItem {
  itemId: number;
  sku: string;
  itemName: string;
  category: string;
  description: string | null;
  quantityInStock: number;
  unitOfMeasure: string;
  reorderLevel: number;
  hardLimit: number;
  unitCost: number;
  supplierName: string | null;
  isActive: boolean;
  createdAt: string;
  lastUpdated: string;
}

export interface AppointmentItem {
  appointmentId: number;
  itemId: number;
  quantityUsed: number;
  unitCostAtUse: number;
  inventoryItem?: InventoryItem;
}

export interface InventoryTransaction {
  transactionId: number;
  itemId: number;
  transactionType: InventoryTransactionType;
  quantity: number;
  transactionDate: string;
  responsibleUserId: number;
  appointmentId: number | null;
  invoiceId?: number | null;
  notes: string | null;
  inventoryItem?: InventoryItem;
  responsibleUser?: UserAccount;
}

export interface Payment {
  paymentId: number;
  invoiceId: number;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentDate: string;
  referenceNumber: string | null;
  recordedByUserId: number;
  notes: string | null;
  recordedBy?: UserAccount;
  invoice?: Invoice;
}

export interface Invoice {
  invoiceId: number;
  appointmentId: number;
  invoiceDate: string;
  laborCost: number;
  itemsCost: number;
  additionalItemsCost: number;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  paidAt: string | null;
  amountPaid?: number;
  outstandingBalance?: number;
  appointment?: Appointment;
  payments?: Payment[];
  additionalItems?: InvoiceAdditionalItem[];
}

export interface InvoicePreview {
  appointment: Appointment;
  invoice: Invoice | null;
  serviceFee: number;
  partsSubtotal: number;
  additionalItems: InvoiceAdditionalItem[];
  additionalItemsSubtotal: number;
  totalAmount: number;
  amountPaid: number;
  outstandingBalance: number;
  paymentStatus: PaymentStatus;
}

export interface InvoiceAdditionalItem {
  invoiceAdditionalItemId: number;
  invoiceId: number;
  itemId: number;
  skuSnapshot: string;
  itemNameSnapshot: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Appointment {
  appointmentId: number;
  customerUserId: number;
  vehicleId: number;
  serviceTypeId: number;
  serviceNameSnapshot?: string | null;
  serviceDescriptionSnapshot?: string | null;
  estimatedDurationSnapshot?: number | null;
  basePriceSnapshot?: number | null;
  technicianId: number | null;
  scheduledStart: string;
  scheduledEnd: string;
  status: AppointmentStatus;
  serviceProgress: ServiceProgress | null;
  customerNotes: string | null;
  inspectionNotes: string | null;
  dateStarted: string | null;
  dateCompleted: string | null;
  odometerReading: number | null;
  diagnosis: string | null;
  repairNotes: string | null;
  laborHours: number | null;
  createdAt: string;
  updatedAt: string;
  customer?: UserAccount;
  vehicle?: Vehicle;
  serviceType?: ServiceType;
  technician?: Technician | null;
  appointmentItems?: AppointmentItem[];
  invoice?: Invoice | null;
}

export interface MaintenanceReminder {
  reminderId: number;
  vehicleId: number;
  serviceTypeId: number;
  reminderType: ReminderType;
  dueDate: string | null;
  dueMileage: number | null;
  status: ReminderStatus;
  notificationSentAt: string | null;
  notes: string | null;
  createdAt: string;
  isDue?: boolean;
  vehicle?: Vehicle;
  serviceType?: ServiceType;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: string;
  user: UserAccount;
}

export interface DashboardSummary {
  role: UserRole;
  customersCount?: number;
  techniciansCount?: number;
  vehiclesCount?: number;
  pendingAppointments?: number;
  confirmedAppointments?: number;
  completedAppointments?: number;
  lowStockItems?: number;
  unpaidInvoices?: number;
  totalCollectedRevenue?: number;
  activeReminders?: number;
  appointmentsCount?: number;
  upcomingAppointmentsCount?: number;
  unpaidInvoicesCount?: number;
  activeRemindersCount?: number;
  assignedTotal?: number;
  activeServices?: number;
  completedServices?: number;
  userAccountsCount?: number;
  productsCount?: number;
  invoicesCount?: number;
  reservations?: Array<Pick<Appointment, 'appointmentId' | 'scheduledStart' | 'status' | 'serviceNameSnapshot'> & {
    customer?: Pick<UserAccount, 'fullName'>;
    vehicle?: Pick<Vehicle, 'plateNumber'>;
    serviceType?: Pick<ServiceType, 'serviceName'>;
  }>;
  pendingPayments?: Array<{ invoiceId: number; customerName: string; amount: number; paymentStatus: PaymentStatus }>;
  topProducts?: Array<{ id: number; name: string; quantity: number }>;
  topServices?: Array<{ id: number; name: string; bookings: number }>;
  salesPeriod?: 'year' | 'month' | 'week';
  sales?: Array<{ label: string; serviceSales: number; productSales: number }>;
}
