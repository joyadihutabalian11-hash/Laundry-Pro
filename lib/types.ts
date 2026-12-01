export type UserRole = 'owner' | 'admin' | 'kasir' | 'produksi' | 'kurir';
export type InviteRole = 'admin' | 'kasir' | 'produksi' | 'kurir';
export type UserStatus = 'approved' | 'suspended';

export type ServiceCategory = 'kiloan' | 'satuan' | 'express';
export type ServiceUnit = 'kg' | 'pcs' | 'paket';

export type OrderStatus =
  | 'Diterima'
  | 'Dicuci'
  | 'Dikeringkan'
  | 'Disetrika'
  | 'Siap Diambil'
  | 'Selesai';

export type PaymentStatus = 'belum_bayar' | 'dp' | 'lunas';
export type PaymentMethod = 'tunai' | 'transfer' | 'qris' | 'belum_pilih';

export const BOOTSTRAP_OWNER_EMAIL = 'joyadihutabalian11@gmail.com';

export const ORDER_STATUS_STEPS: OrderStatus[] = [
  'Diterima',
  'Dicuci',
  'Dikeringkan',
  'Disetrika',
  'Siap Diambil',
  'Selesai',
];

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  kasir: 'Kasir',
  produksi: 'Petugas Produksi',
  kurir: 'Kurir',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  belum_bayar: 'Belum Bayar',
  dp: 'DP / Sebagian',
  lunas: 'Lunas',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  tunai: 'Tunai',
  transfer: 'Transfer Bank',
  qris: 'QRIS',
  belum_pilih: 'Bayar Nanti',
};

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  tenantId: string;
  role: UserRole;
  status: UserStatus;
  branchName: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Tenant {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  name: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface TenantMember {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  status: UserStatus;
  branchName: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface StaffInvite {
  email: string;
  tenantId: string;
  ownerUid: string;
  role: InviteRole;
  branchName: string;
  storeName: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface StoreSettings {
  name: string;
  tagline: string;
  address: string;
  phone: string;
  branchName: string;
  receiptFooter: string;
  qrisImageBase64: string;
  logoBase64: string;
  ownerEmail: string;
  updatedAt: unknown;
}

export interface LaundryService {
  id: string;
  name: string;
  category: ServiceCategory;
  unit: ServiceUnit;
  price: number;
  estimatedHours: number;
  isActive: boolean;
  description: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  notes: string;
  memberPoints: number;
  totalOrders: number;
  totalSpent: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface OrderItem {
  serviceId: string;
  serviceName: string;
  category: ServiceCategory;
  unit: ServiceUnit;
  qty: number;
  price: number;
  subtotal: number;
}

export interface Order {
  id: string;
  invoiceNumber: string;
  publicToken: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  depositUsed: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  estimatedDoneAt: string;
  notes: string;
  conditionPhotoBase64: string;
  createdByUid: string;
  createdByName: string;
  isOfflineCreated: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface PublicOrderStatus {
  token: string;
  tenantId: string;
  orderId: string;
  invoiceNumber: string;
  storeName: string;
  status: OrderStatus;
  estimatedDoneAt: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: PaymentStatus;
  updatedAt: unknown;
}

export type NavTab =
  | 'dashboard'
  | 'kasir'
  | 'orders'
  | 'customers'
  | 'services'
  | 'users'
  | 'settings';
