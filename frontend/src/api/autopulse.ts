import {
  Appointment,
  AppointmentItem,
  AppointmentStatus,
  AuthResponse,
  DashboardSummary,
  InventoryItem,
  InventoryTransaction,
  InventoryTransactionType,
  Invoice,
  InvoicePreview,
  MaintenanceReminder,
  PaginatedResponse,
  Payment,
  PaymentMethod,
  PaymentStatus,
  ReminderStatus,
  ReminderType,
  ServiceProgress,
  ServiceType,
  Technician,
  TechnicianAvailability,
  UserAccount,
  UserRole,
  Vehicle,
} from '../types';
import { apiClient } from './client';

export const authApi = {
  login: (email: string, password: string) =>
    apiClient.post<AuthResponse>('/auth/login', { email, password }).then((r) => r.data),
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    phoneNumber?: string;
  }) => apiClient.post<AuthResponse>('/auth/register', payload).then((r) => r.data),
  getProfile: () => apiClient.get<UserAccount>('/auth/profile').then((r) => r.data),
  updateProfile: (payload: {
    fullName?: string;
    phoneNumber?: string;
    currentPassword?: string;
    newPassword?: string;
  }) => apiClient.patch<UserAccount>('/auth/profile', payload).then((r) => r.data),
};

export const dashboardApi = {
  getSummary: (salesPeriod: 'year' | 'month' | 'week' = 'year') =>
    apiClient.get<DashboardSummary>('/dashboard/summary', { params: { salesPeriod } }).then((r) => r.data),
};

export const usersApi = {
  list: (params?: { role?: UserRole; accountStatus?: 'PENDING' | 'ACTIVE' | 'DISABLED'; search?: string; page?: number; limit?: number }) =>
    apiClient
      .get<PaginatedResponse<UserAccount>>('/users', { params })
      .then((r) => r.data),
  create: (payload: {
    fullName: string;
    email: string;
    password: string;
    phoneNumber?: string;
    role: UserRole;
  }) => apiClient.post<UserAccount>('/users', payload).then((r) => r.data),
  update: (id: number, payload: Partial<UserAccount> & { password?: string }) =>
    apiClient.patch<UserAccount>(`/users/${id}`, payload).then((r) => r.data),
  updateStatus: (id: number, accountStatus: 'PENDING' | 'ACTIVE' | 'DISABLED') =>
    apiClient
      .patch<UserAccount>(`/users/${id}/status`, { accountStatus })
      .then((r) => r.data),
  remove: (id: number) => apiClient.delete(`/users/${id}`),
};

export const techniciansApi = {
  list: (params?: { availabilityStatus?: TechnicianAvailability; limit?: number }) =>
    apiClient
      .get<PaginatedResponse<Technician>>('/technicians', { params })
      .then((r) => r.data),
  create: (payload: {
    userId: number;
    specialization: string;
    availabilityStatus?: TechnicianAvailability;
    hireDate?: string;
    shiftStart?: string;
    shiftEnd?: string;
  }) => apiClient.post<Technician>('/technicians', payload).then((r) => r.data),
  update: (id: number, payload: Partial<Technician>) =>
    apiClient.patch<Technician>(`/technicians/${id}`, payload).then((r) => r.data),
  remove: (id: number) => apiClient.delete(`/technicians/${id}`),
};

export const vehiclesApi = {
  list: (params?: { ownerUserId?: number; search?: string; limit?: number }) =>
    apiClient
      .get<PaginatedResponse<Vehicle>>('/vehicles', { params })
      .then((r) => r.data),
  create: (payload: {
    ownerUserId?: number;
    plateNumber: string;
    make: string;
    model: string;
    year: number;
    chassisNumber?: string;
    currentMileage?: number;
  }) => apiClient.post<Vehicle>('/vehicles', payload).then((r) => r.data),
  update: (id: number, payload: Partial<Vehicle>) =>
    apiClient.patch<Vehicle>(`/vehicles/${id}`, payload).then((r) => r.data),
  remove: (id: number) => apiClient.delete(`/vehicles/${id}`),
};

export const serviceTypesApi = {
  list: (params?: { includeInactive?: boolean; search?: string; limit?: number }) =>
    apiClient
      .get<PaginatedResponse<ServiceType>>('/service-types', { params })
      .then((r) => r.data),
  listManager: (params?: { includeInactive?: boolean; search?: string; limit?: number }) =>
    apiClient
      .get<PaginatedResponse<ServiceType>>('/service-types/manage', { params })
      .then((r) => r.data),
  create: (payload: {
    serviceName: string;
    description?: string;
    estimatedDuration: number;
    basePrice: number;
    recommendedIntervalKm?: number | null;
    recommendedIntervalMonths?: number | null;
    isActive?: boolean;
    imageType?: 'built_in' | 'custom';
    imagePath?: string;
  }, imageFile?: File) => {
    const form = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (value !== undefined) form.append(key, value === null ? '' : String(value));
    });
    if (imageFile) form.append('image', imageFile);
    return apiClient.post<ServiceType>('/service-types', form, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data);
  },
  update: (id: number, payload: Partial<ServiceType>, imageFile?: File) => {
    const form = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (value !== undefined) form.append(key, value === null ? '' : String(value));
    });
    if (imageFile) form.append('image', imageFile);
    return apiClient.patch<ServiceType>(`/service-types/${id}`, form, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data);
  },
  remove: (id: number) => apiClient.delete(`/service-types/${id}`),
};

export const appointmentsApi = {
  getDaySlots: (params: { date: string; serviceTypeId: number; vehicleId?: number }) =>
    apiClient
      .get<Array<{
        scheduledStart: string;
        scheduledEnd: string;
        available: boolean;
        reason: 'AVAILABLE' | 'BOOKED' | 'OUTSIDE_HOURS';
      }>>('/appointments/day-slots', { params })
      .then((r) => r.data),
  getSchedule: (params: { from: string; to: string }) =>
    apiClient
      .get<Array<Pick<Appointment, 'scheduledStart' | 'scheduledEnd' | 'status'>>>(
        '/appointments/schedule',
        { params },
      )
      .then((r) => r.data),
  list: (params?: { status?: AppointmentStatus; page?: number; limit?: number }) =>
    apiClient
      .get<PaginatedResponse<Appointment>>('/appointments', { params })
      .then((r) => r.data),
  checkAvailability: (params: {
    serviceTypeId: number;
    scheduledStart: string;
    technicianId?: number;
  }) =>
    apiClient
      .get<{
        available: boolean;
        scheduledStart: string;
        scheduledEnd: string;
        estimatedDurationMinutes: number;
        technicians: Array<{
          technicianId: number;
          fullName: string;
          specialization: string;
        }>;
      }>('/appointments/availability', { params })
      .then((r) => r.data),
  create: (payload: {
    vehicleId: number;
    serviceTypeId: number;
    technicianId?: number;
    scheduledStart: string;
    customerNotes?: string;
  }) => apiClient.post<Appointment>('/appointments', payload).then((r) => r.data),
  update: (
    id: number,
    payload: {
      technicianId?: number | null;
      scheduledStart?: string;
      status?: AppointmentStatus;
      customerNotes?: string;
    },
  ) => apiClient.patch<Appointment>(`/appointments/${id}`, payload).then((r) => r.data),
  remove: (id: number) => apiClient.delete(`/appointments/${id}`),
};

export const vehicleServicesApi = {
  list: (params?: { serviceProgress?: ServiceProgress; page?: number; limit?: number }) =>
    apiClient
      .get<PaginatedResponse<Appointment>>('/vehicle-services', { params })
      .then((r) => r.data),
  getOne: (id: number) =>
    apiClient.get<Appointment>(`/vehicle-services/${id}`).then((r) => r.data),
  start: (payload: {
    appointmentId: number;
    serviceProgress?: ServiceProgress;
    odometerReading?: number;
    inspectionNotes?: string;
  }) =>
    apiClient.post<Appointment>('/vehicle-services', payload).then((r) => r.data),
  update: (
    id: number,
    payload: {
      serviceProgress?: ServiceProgress;
      inspectionNotes?: string;
      diagnosis?: string;
      repairNotes?: string;
      odometerReading?: number;
      laborHours?: number;
    },
  ) =>
    apiClient
      .patch<Appointment>(`/vehicle-services/${id}`, payload)
      .then((r) => r.data),
  addItem: (
    appointmentId: number,
    payload: { itemId: number; quantityUsed: number; unitCostAtUse?: number },
  ) =>
    apiClient
      .post<AppointmentItem>(`/vehicle-services/${appointmentId}/items`, payload)
      .then((r) => r.data),
  updateItem: (
    appointmentId: number,
    itemId: number,
    payload: { quantityUsed?: number },
  ) =>
    apiClient
      .patch<AppointmentItem>(
        `/vehicle-services/${appointmentId}/items/${itemId}`,
        payload,
      )
      .then((r) => r.data),
  removeItem: (appointmentId: number, itemId: number) =>
    apiClient.delete(`/vehicle-services/${appointmentId}/items/${itemId}`),
};

export const inventoryApi = {
  list: (params?: { lowStock?: boolean; includeInactive?: boolean; page?: number; limit?: number }) =>
    apiClient
      .get<PaginatedResponse<InventoryItem>>('/inventory-items', { params })
      .then((r) => r.data),
  listLowStock: () =>
    apiClient.get<InventoryItem[]>('/inventory-items/low-stock').then((r) => r.data),
  create: (payload: {
    sku: string;
    itemName: string;
    category: string;
    description?: string;
    quantityInStock?: number;
    unitOfMeasure: string;
    reorderLevel?: number;
    hardLimit?: number;
    unitCost: number;
    supplierName?: string;
  }) => apiClient.post<InventoryItem>('/inventory-items', payload).then((r) => r.data),
  update: (id: number, payload: Partial<InventoryItem>) =>
    apiClient
      .patch<InventoryItem>(`/inventory-items/${id}`, payload)
      .then((r) => r.data),
  recordMovement: (
    id: number,
    payload: {
      transactionType: InventoryTransactionType;
      quantity: number;
      notes?: string;
    },
  ) =>
    apiClient
      .post<{ item: InventoryItem; transaction: InventoryTransaction }>(
        `/inventory-items/${id}/stock-movement`,
        payload,
      )
      .then((r) => r.data),
  remove: (id: number) => apiClient.delete(`/inventory-items/${id}`),
  listTransactions: (params?: { page?: number; limit?: number }) =>
    apiClient
      .get<PaginatedResponse<InventoryTransaction>>('/inventory-transactions', {
        params,
      })
      .then((r) => r.data),
};

export const maintenanceApi = {
  list: (params?: { vehicleId?: number; status?: ReminderStatus; page?: number; limit?: number }) =>
    apiClient
      .get<PaginatedResponse<MaintenanceReminder>>('/maintenance-reminders', {
        params,
      })
      .then((r) => r.data),
  create: (payload: {
    vehicleId: number;
    serviceTypeId: number;
    reminderType: ReminderType;
    dueDate?: string;
    dueMileage?: number;
    notes?: string;
  }) =>
    apiClient
      .post<MaintenanceReminder>('/maintenance-reminders', payload)
      .then((r) => r.data),
  generateForVehicle: (vehicleId: number) =>
    apiClient
      .post<{ vehicleId: number; createdCount: number }>(
        `/maintenance-reminders/generate/${vehicleId}`,
      )
      .then((r) => r.data),
  update: (
    id: number,
    payload: {
      reminderType?: ReminderType;
      dueDate?: string | null;
      dueMileage?: number | null;
      status?: ReminderStatus;
      notes?: string;
    },
  ) =>
    apiClient
      .patch<MaintenanceReminder>(`/maintenance-reminders/${id}`, payload)
      .then((r) => r.data),
  remove: (id: number) => apiClient.delete(`/maintenance-reminders/${id}`),
  getVehicleHistory: (vehicleId: number) =>
    apiClient
      .get<{
        vehicle: Vehicle;
        completedServices: Appointment[];
        reminders: MaintenanceReminder[];
      }>(`/vehicles/${vehicleId}/maintenance-history`)
      .then((r) => r.data),
};

export const billingApi = {
  listInvoices: (params?: {
    paymentStatus?: PaymentStatus;
    limit?: number;
    page?: number;
    search?: string;
    vehicle?: string;
    dateFrom?: string;
    dateTo?: string;
    sort?: 'RECENT';
  }) =>
    apiClient
      .get<PaginatedResponse<Invoice>>('/invoices', { params })
      .then((r) => r.data),
  getInvoice: (id: number) =>
    apiClient.get<Invoice>(`/invoices/${id}`).then((r) => r.data),
  previewInvoice: (appointmentId: number) =>
    apiClient.get<InvoicePreview>(`/appointments/${appointmentId}/invoice-preview`).then((r) => r.data),
  createInvoice: (payload: {
    appointmentId: number;
    additionalItems?: Array<{ itemId: number; quantity: number }>;
  }) =>
    apiClient.post<Invoice>('/invoices', payload).then((r) => r.data),
  updateInvoice: (
    id: number,
    payload: {
      laborCost?: number;
      paymentStatus?: PaymentStatus;
      additionalItems?: Array<{ itemId: number; quantity: number }>;
    },
  ) => apiClient.patch<Invoice>(`/invoices/${id}`, payload).then((r) => r.data),
  recordPayment: (
    invoiceId: number,
    payload: {
      amount: number;
      paymentMethod: PaymentMethod;
      notes?: string;
    },
  ) =>
    apiClient
      .post<{ payment: Payment; invoice: Invoice }>(
        `/invoices/${invoiceId}/payments`,
        payload,
      )
      .then((r) => r.data),
  listPayments: (params?: {
    limit?: number;
    page?: number;
    search?: string;
    vehicle?: string;
    paymentStatus?: PaymentStatus;
    dateFrom?: string;
    dateTo?: string;
    sort?: 'RECENT';
  }) =>
    apiClient
      .get<PaginatedResponse<Payment>>('/payments', { params })
      .then((r) => r.data),
};
