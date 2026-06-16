import db from '../database';
import { v4 as uuidv4 } from 'uuid';
import { User, Locker, LockerGroup, Package, PickupHistory, WorkOrder, Notification, DailyReport } from '../types';

export const UserModel = {
  create(user: Omit<User, 'id' | 'createdAt'>): User {
    const id = uuidv4();
    const createdAt = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO users (id, phone, name, role, area, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, user.phone, user.name, user.role, user.area || null, createdAt);
    return { ...user, id, createdAt };
  },

  findById(id: string): User | null {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
    return row ? this.mapUser(row) : null;
  },

  findByPhone(phone: string): User | null {
    const row = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone) as any;
    return row ? this.mapUser(row) : null;
  },

  findByRole(role: string, area?: string): User[] {
    let sql = 'SELECT * FROM users WHERE role = ?';
    const params: any[] = [role];
    if (area) {
      sql += ' AND area = ?';
      params.push(area);
    }
    const rows = db.prepare(sql).all(...params) as any[];
    return rows.map(r => this.mapUser(r));
  },

  mapUser(row: any): User {
    return {
      id: row.id,
      phone: row.phone,
      name: row.name,
      role: row.role,
      area: row.area,
      createdAt: row.created_at
    };
  }
};

export const LockerGroupModel = {
  create(group: Omit<LockerGroup, 'id' | 'createdAt'>): LockerGroup {
    const id = uuidv4();
    const createdAt = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO locker_groups (id, name, location, area, network_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, group.name, group.location, group.area, group.networkId || null, createdAt);
    return { ...group, id, createdAt };
  },

  findById(id: string): LockerGroup | null {
    const row = db.prepare('SELECT * FROM locker_groups WHERE id = ?').get(id) as any;
    return row ? this.mapGroup(row) : null;
  },

  findByArea(area: string): LockerGroup[] {
    const rows = db.prepare('SELECT * FROM locker_groups WHERE area = ?').all(area) as any[];
    return rows.map(r => this.mapGroup(r));
  },

  findAll(): LockerGroup[] {
    const rows = db.prepare('SELECT * FROM locker_groups').all() as any[];
    return rows.map(r => this.mapGroup(r));
  },

  findAdjacentGroups(groupId: string): LockerGroup[] {
    const group = this.findById(groupId);
    if (!group || !group.networkId) return [];
    const rows = db.prepare(`
      SELECT * FROM locker_groups 
      WHERE network_id = ? AND id != ?
    `).all(group.networkId, groupId) as any[];
    return rows.map(r => this.mapGroup(r));
  },

  mapGroup(row: any): LockerGroup {
    return {
      id: row.id,
      name: row.name,
      location: row.location,
      area: row.area,
      networkId: row.network_id,
      createdAt: row.created_at
    };
  }
};

export const LockerModel = {
  create(locker: Omit<Locker, 'id' | 'createdAt' | 'utilizationRate'> & { utilizationRate?: number }): Locker {
    const id = uuidv4();
    const createdAt = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO lockers (id, group_id, code, size, status, location, utilization_rate, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, locker.groupId, locker.code, locker.size, locker.status, locker.location, locker.utilizationRate || 0, createdAt);
    return { ...locker, id, createdAt, utilizationRate: locker.utilizationRate || 0 };
  },

  findById(id: string): Locker | null {
    const row = db.prepare('SELECT * FROM lockers WHERE id = ?').get(id) as any;
    return row ? this.mapLocker(row) : null;
  },

  findAvailable(groupId: string, size: string): Locker[] {
    const rows = db.prepare(`
      SELECT * FROM lockers 
      WHERE group_id = ? AND size = ? AND status = 'idle'
      ORDER BY utilization_rate ASC
    `).all(groupId, size) as any[];
    return rows.map(r => this.mapLocker(r));
  },

  findByGroup(groupId: string): Locker[] {
    const rows = db.prepare('SELECT * FROM lockers WHERE group_id = ?').all(groupId) as any[];
    return rows.map(r => this.mapLocker(r));
  },

  updateStatus(id: string, status: string, extraFields?: Record<string, any>) {
    let fields = ['status = ?'];
    const values: any[] = [status];
    
    if (extraFields) {
      for (const [key, value] of Object.entries(extraFields)) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }
    values.push(id);
    
    const stmt = db.prepare(`UPDATE lockers SET ${fields.join(', ')} WHERE id = ?`);
    stmt.run(...values);
  },

  updateUtilizationRate(id: string, rate: number) {
    db.prepare('UPDATE lockers SET utilization_rate = ? WHERE id = ?').run(rate, id);
  },

  findIdleLockers(daysThreshold: number): Locker[] {
    const rows = db.prepare(`
      SELECT * FROM lockers 
      WHERE status = 'idle' 
      AND (occupied_at IS NULL OR occupied_at < datetime('now', ?))
    `).all(`-${daysThreshold} days`) as any[];
    return rows.map(r => this.mapLocker(r));
  },

  mapLocker(row: any): Locker {
    return {
      id: row.id,
      groupId: row.group_id,
      code: row.code,
      size: row.size,
      status: row.status,
      location: row.location,
      lastMaintenanceAt: row.last_maintenance_at,
      occupiedAt: row.occupied_at,
      utilizationRate: row.utilization_rate,
      createdAt: row.created_at
    };
  }
};

export const PackageModel = {
  create(pkg: Omit<Package, 'id' | 'createdAt' | 'overdueCharge' | 'status'> & { status?: string; overdueCharge?: number }): Package {
    const id = uuidv4();
    const createdAt = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO packages (id, locker_id, group_id, courier_id, recipient_phone, recipient_name, size, pickup_code, status, delivered_at, overdue_charge, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id, pkg.lockerId, pkg.groupId, pkg.courierId, pkg.recipientPhone,
      pkg.recipientName || null, pkg.size, pkg.pickupCode, pkg.status || 'delivered',
      pkg.deliveredAt, pkg.overdueCharge || 0, createdAt
    );
    return { ...pkg, id, createdAt, overdueCharge: pkg.overdueCharge || 0, status: pkg.status || 'delivered' } as Package;
  },

  findById(id: string): Package | null {
    const row = db.prepare('SELECT * FROM packages WHERE id = ?').get(id) as any;
    return row ? this.mapPackage(row) : null;
  },

  findByPickupCode(code: string): Package | null {
    const row = db.prepare("SELECT * FROM packages WHERE pickup_code = ? AND status IN ('delivered', 'overdue_charged')").get(code) as any;
    return row ? this.mapPackage(row) : null;
  },

  findByPhoneAndStatus(phone: string): Package[] {
    const rows = db.prepare(`
      SELECT * FROM packages 
      WHERE recipient_phone = ? AND status IN ('delivered', 'overdue_charged', 'return_pending')
    `).all(phone) as any[];
    return rows.map(r => this.mapPackage(r));
  },

  findOverduePackages(hours: number): Package[] {
    const rows = db.prepare(`
      SELECT * FROM packages 
      WHERE status IN ('delivered', 'overdue_charged') 
      AND delivered_at < datetime('now', ?)
    `).all(`-${hours} hours`) as any[];
    return rows.map(r => this.mapPackage(r));
  },

  findPendingReturns(): Package[] {
    const rows = db.prepare(`
      SELECT * FROM packages WHERE status = 'return_pending'
    `).all() as any[];
    return rows.map(r => this.mapPackage(r));
  },

  update(id: string, fields: Partial<Package>) {
    const setClauses: string[] = [];
    const values: any[] = [];
    
    const fieldMap: Record<string, string> = {
      status: 'status',
      pickedUpAt: 'picked_up_at',
      overdueCharge: 'overdue_charge'
    };
    
    for (const [key, value] of Object.entries(fields)) {
      const col = fieldMap[key] || key;
      setClauses.push(`${col} = ?`);
      values.push(value);
    }
    values.push(id);
    
    db.prepare(`UPDATE packages SET ${setClauses.join(', ')} WHERE id = ?`).run(...values);
  },

  mapPackage(row: any): Package {
    return {
      id: row.id,
      lockerId: row.locker_id,
      groupId: row.group_id,
      courierId: row.courier_id,
      recipientPhone: row.recipient_phone,
      recipientName: row.recipient_name,
      size: row.size,
      pickupCode: row.pickup_code,
      status: row.status,
      deliveredAt: row.delivered_at,
      pickedUpAt: row.picked_up_at,
      overdueCharge: row.overdue_charge,
      createdAt: row.created_at
    };
  }
};

export const PickupHistoryModel = {
  create(history: Omit<PickupHistory, 'id'>): PickupHistory {
    const id = uuidv4();
    db.prepare(`
      INSERT INTO pickup_histories (id, user_id, locker_size, group_id, pickup_time)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, history.userId, history.lockerSize, history.groupId, history.pickupTime);
    return { ...history, id };
  },

  findByUser(userId: string, limit = 10): PickupHistory[] {
    const rows = db.prepare(`
      SELECT * FROM pickup_histories 
      WHERE user_id = ? 
      ORDER BY pickup_time DESC 
      LIMIT ?
    `).all(userId, limit) as any[];
    return rows.map(r => ({
      id: r.id,
      userId: r.user_id,
      lockerSize: r.locker_size,
      groupId: r.group_id,
      pickupTime: r.pickup_time
    }));
  }
};

export const WorkOrderModel = {
  create(order: Omit<WorkOrder, 'id' | 'createdAt' | 'status'> & { status?: string }): WorkOrder {
    const id = uuidv4();
    const createdAt = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO work_orders (id, type, status, locker_id, group_id, assignee_id, assignee_role, fault_type, description, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id, order.type, order.status || 'pending', order.lockerId || null,
      order.groupId, order.assigneeId || null, order.assigneeRole,
      order.faultType || null, order.description || null, createdAt
    );
    return { ...order, id, createdAt, status: order.status || 'pending' } as WorkOrder;
  },

  findById(id: string): WorkOrder | null {
    const row = db.prepare('SELECT * FROM work_orders WHERE id = ?').get(id) as any;
    return row ? this.mapOrder(row) : null;
  },

  findByStatus(status: string): WorkOrder[] {
    const rows = db.prepare('SELECT * FROM work_orders WHERE status = ?').all(status) as any[];
    return rows.map(r => this.mapOrder(r));
  },

  findByAssignee(assigneeId: string): WorkOrder[] {
    const rows = db.prepare('SELECT * FROM work_orders WHERE assignee_id = ? AND status IN (?, ?, ?)')
      .all(assigneeId, 'pending', 'assigned', 'in_progress') as any[];
    return rows.map(r => this.mapOrder(r));
  },

  findUnassignedPending(minutesOld: number): WorkOrder[] {
    const rows = db.prepare(`
      SELECT * FROM work_orders 
      WHERE status = 'pending' AND assignee_id IS NULL
      AND created_at < datetime('now', ?)
    `).all(`-${minutesOld} minutes`) as any[];
    return rows.map(r => this.mapOrder(r));
  },

  update(id: string, fields: Partial<WorkOrder>) {
    const fieldMap: Record<string, string> = {
      status: 'status',
      assigneeId: 'assignee_id',
      escalatedAt: 'escalated_at',
      completedAt: 'completed_at'
    };
    
    const setClauses: string[] = [];
    const values: any[] = [];
    
    for (const [key, value] of Object.entries(fields)) {
      const col = fieldMap[key] || key;
      setClauses.push(`${col} = ?`);
      values.push(value);
    }
    values.push(id);
    
    db.prepare(`UPDATE work_orders SET ${setClauses.join(', ')} WHERE id = ?`).run(...values);
  },

  mapOrder(row: any): WorkOrder {
    return {
      id: row.id,
      type: row.type,
      status: row.status,
      lockerId: row.locker_id,
      groupId: row.group_id,
      assigneeId: row.assignee_id,
      assigneeRole: row.assignee_role,
      faultType: row.fault_type,
      description: row.description,
      escalatedAt: row.escalated_at,
      completedAt: row.completed_at,
      createdAt: row.created_at
    };
  }
};

export const NotificationModel = {
  create(notif: Omit<Notification, 'id' | 'read' | 'createdAt'> & { read?: boolean }): Notification {
    const id = uuidv4();
    const createdAt = new Date().toISOString();
    db.prepare(`
      INSERT INTO notifications (id, user_id, type, title, content, read, related_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, notif.userId, notif.type, notif.title, notif.content, notif.read ? 1 : 0, notif.relatedId || null, createdAt);
    return { ...notif, id, createdAt, read: notif.read || false };
  },

  findByUser(userId: string, unreadOnly = false): Notification[] {
    let sql = 'SELECT * FROM notifications WHERE user_id = ?';
    const params: any[] = [userId];
    if (unreadOnly) {
      sql += ' AND read = 0';
    }
    sql += ' ORDER BY created_at DESC LIMIT 50';
    const rows = db.prepare(sql).all(...params) as any[];
    return rows.map(r => ({
      id: r.id,
      userId: r.user_id,
      type: r.type,
      title: r.title,
      content: r.content,
      read: r.read === 1,
      relatedId: r.related_id,
      createdAt: r.created_at
    }));
  },

  markRead(id: string) {
    db.prepare('UPDATE notifications SET read = 1 WHERE id = ?').run(id);
  },

  markAllRead(userId: string) {
    db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(userId);
  }
};

export const DailyReportModel = {
  create(report: Omit<DailyReport, 'id' | 'createdAt'>): DailyReport {
    const id = uuidv4();
    const createdAt = new Date().toISOString();
    db.prepare(`
      INSERT INTO daily_reports (id, date, area, turnover_rate, fault_rate, total_overdue_charge, total_deliveries, total_pickups, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, report.date, report.area || null, report.turnoverRate, report.faultRate, report.totalOverdueCharge, report.totalDeliveries, report.totalPickups, createdAt);
    return { ...report, id, createdAt };
  },

  findByDateRange(startDate: string, endDate: string, area?: string): DailyReport[] {
    let sql = 'SELECT * FROM daily_reports WHERE date BETWEEN ? AND ?';
    const params: any[] = [startDate, endDate];
    if (area) {
      sql += ' AND area = ?';
      params.push(area);
    }
    sql += ' ORDER BY date DESC';
    const rows = db.prepare(sql).all(...params) as any[];
    return rows.map(r => ({
      id: r.id,
      date: r.date,
      area: r.area,
      turnoverRate: r.turnover_rate,
      faultRate: r.fault_rate,
      totalOverdueCharge: r.total_overdue_charge,
      totalDeliveries: r.total_deliveries,
      totalPickups: r.total_pickups,
      createdAt: r.created_at
    }));
  }
};
