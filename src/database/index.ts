import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dbDir = path.resolve(__dirname, '../../data');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.join(dbDir, 'locker.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      phone TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      area TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS locker_groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      location TEXT NOT NULL,
      area TEXT NOT NULL,
      network_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lockers (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      code TEXT NOT NULL,
      size TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle',
      location TEXT NOT NULL,
      last_maintenance_at TEXT,
      occupied_at TEXT,
      utilization_rate REAL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (group_id) REFERENCES locker_groups(id)
    );

    CREATE TABLE IF NOT EXISTS packages (
      id TEXT PRIMARY KEY,
      locker_id TEXT NOT NULL,
      group_id TEXT NOT NULL,
      courier_id TEXT NOT NULL,
      recipient_phone TEXT NOT NULL,
      recipient_name TEXT,
      size TEXT NOT NULL,
      pickup_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'delivered',
      delivered_at TEXT NOT NULL,
      picked_up_at TEXT,
      overdue_charge REAL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (locker_id) REFERENCES lockers(id),
      FOREIGN KEY (group_id) REFERENCES locker_groups(id),
      FOREIGN KEY (courier_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS pickup_histories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      locker_size TEXT NOT NULL,
      group_id TEXT NOT NULL,
      pickup_time TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS work_orders (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      locker_id TEXT,
      group_id TEXT NOT NULL,
      assignee_id TEXT,
      assignee_role TEXT NOT NULL,
      fault_type TEXT,
      description TEXT,
      escalated_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (locker_id) REFERENCES lockers(id),
      FOREIGN KEY (group_id) REFERENCES locker_groups(id),
      FOREIGN KEY (assignee_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      read INTEGER DEFAULT 0,
      related_id TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS daily_reports (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      area TEXT,
      turnover_rate REAL DEFAULT 0,
      fault_rate REAL DEFAULT 0,
      total_overdue_charge REAL DEFAULT 0,
      total_deliveries INTEGER DEFAULT 0,
      total_pickups INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_lockers_group_size_status ON lockers(group_id, size, status);
    CREATE INDEX IF NOT EXISTS idx_packages_status ON packages(status);
    CREATE INDEX IF NOT EXISTS idx_work_orders_status ON work_orders(status);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);
  `);
}

initSchema();

export default db;
