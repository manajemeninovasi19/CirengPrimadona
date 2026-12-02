export type ScreenId =
  | 'login'
  | 'dashboard'
  | 'kasir'
  | 'produk'
  | 'riwayat'
  | 'analisis'
  | 'pengaturan';

export type UserRole = 'kasir' | 'owner';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  roleTitle: string;
  shift: string;
  avatarUrl: string;
}

export type ProductCategory =
  | 'goreng'
  | 'isi'
  | 'frozen'
  | 'saus'
  | 'minuman'
  | 'umum';

export interface Product {
  id: string;
  sku: string;
  name: string;
  shortDesc: string;
  category: ProductCategory;
  categoryLabel: string;
  badgeText?: string;
  badgeVariant?: 'primary' | 'secondary' | 'tertiary' | 'inverse' | 'neutral';
  price: number;
  hpp: number;
  stock: number;
  unit: string;
  minStock: number;
  imageUrl: string;
  featuredInPos?: boolean;
}

export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  price: number;
  hpp: number;
  qty: number;
  note?: string;
}

export type PaymentMethod = 'cash' | 'qris';

export interface TransactionItem {
  productId: string;
  name: string;
  qty: number;
  price: number;
  hpp: number;
  note?: string;
}

export interface Transaction {
  id: string;
  code: string;
  timestamp: string;
  displayTime: string;
  displayDate: string;
  cashierName: string;
  method: PaymentMethod;
  methodLabel: string;
  referenceCode?: string;
  items: TransactionItem[];
  subtotal: number;
  tax: number;
  total: number;
  cashTendered?: number;
  changeAmount?: number;
  status: 'Sukses' | 'Selesai';
  channel: 'Kasir' | 'Takeaway' | 'GoFood';
  relativeTimeLabel?: string;
}

export interface StoreSettings {
  storeName: string;
  branchName: string;
  address: string;
  phone: string;
  logoUrl?: string;
  shiftName: string;
  shiftHours: string;
  pb1Enabled: boolean;
  pb1Rate: number;
  printerConnected: boolean;
  printerName: string;
  dailyTarget: number;
  monthlyTarget: number;
}
