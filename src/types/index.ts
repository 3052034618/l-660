export enum LockerSize {
  SMALL = 'small',
  MEDIUM = 'medium',
  LARGE = 'large',
  EXTRA_LARGE = 'extra_large'
}

export enum LockerStatus {
  IDLE = 'idle',
  OCCUPIED = 'occupied',
  LOCKED = 'locked',
  MAINTENANCE = 'maintenance',
  TEMP_STORAGE = 'temp_storage',
  RECYCLED = 'recycled',
  FAULTY = 'faulty'
}

export enum PackageStatus {
  DELIVERED = 'delivered',
  PICKED_UP = 'picked_up',
  OVERDUE_CHARGED = 'overdue_charged',
  RETURN_PENDING = 'return_pending',
  RETURNED = 'returned'
}

export enum TaskStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  ESCALATED = 'escalated',
  CANCELLED = 'cancelled'
}

export enum TaskType {
  MAINTENANCE = 'maintenance',
  RECYCLE = 'recycle',
  RETURN_PACKAGE = 'return_package'
}

export enum FaultType {
  DOOR_ERROR = 'door_error',
  SCREEN_ERROR = 'screen_error',
  NETWORK_ERROR = 'network_error',
  LOCK_ERROR = 'lock_error',
  POWER_ERROR = 'power_error',
  OTHER = 'other'
}

export interface User {
  id: string;
  phone: string;
  name: string;
  role: 'customer' | 'courier' | 'maintenance' | 'supervisor' | 'admin';
  area?: string;
  createdAt: string;
}

export interface Locker {
  id: string;
  groupId: string;
  code: string;
  size: LockerSize;
  status: LockerStatus;
  location: string;
  lastMaintenanceAt?: string;
  occupiedAt?: string;
  utilizationRate: number;
  createdAt: string;
}

export interface LockerGroup {
  id: string;
  name: string;
  location: string;
  area: string;
  networkId?: string;
  createdAt: string;
}

export interface Package {
  id: string;
  lockerId: string;
  groupId: string;
  courierId: string;
  recipientPhone: string;
  recipientName?: string;
  size: LockerSize;
  pickupCode: string;
  status: PackageStatus;
  deliveredAt: string;
  pickedUpAt?: string;
  overdueCharge: number;
  createdAt: string;
}

export interface PickupHistory {
  id: string;
  userId: string;
  lockerSize: LockerSize;
  groupId: string;
  pickupTime: string;
}

export interface WorkOrder {
  id: string;
  type: TaskType;
  status: TaskStatus;
  lockerId?: string;
  groupId: string;
  assigneeId?: string;
  assigneeRole: 'maintenance' | 'courier' | 'supervisor';
  faultType?: FaultType;
  description?: string;
  escalatedAt?: string;
  completedAt?: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  type: 'warning' | 'info' | 'error' | 'success';
  title: string;
  content: string;
  read: boolean;
  relatedId?: string;
  createdAt: string;
}

export interface DailyReport {
  id: string;
  date: string;
  area?: string;
  turnoverRate: number;
  faultRate: number;
  totalOverdueCharge: number;
  totalDeliveries: number;
  totalPickups: number;
  createdAt: string;
}
