import db from '../database';
import { DailyReportModel, LockerGroupModel } from '../models';
import { DailyReport } from '../types';
import dayjs from 'dayjs';

export class ReportService {
  generateDailyReport(date?: string): DailyReport[] {
    const targetDate = date || dayjs().subtract(1, 'day').format('YYYY-MM-DD');
    const reports: DailyReport[] = [];

    const allStats = this.calculateStatsForDate(targetDate, null);
    reports.push(DailyReportModel.create(allStats));

    const groups = LockerGroupModel.findAll();
    const areas = [...new Set(groups.map(g => g.area))];

    for (const area of areas) {
      const areaStats = this.calculateStatsForDate(targetDate, area);
      reports.push(DailyReportModel.create(areaStats));
    }

    return reports;
  }

  private calculateStatsForDate(date: string, area: string | null): Omit<DailyReport, 'id' | 'createdAt'> {
    const startOfDay = `${date} 00:00:00`;
    const endOfDay = `${date} 23:59:59`;

    const dateFilter = area
      ? `AND lg.area = '${area}'`
      : '';

    const totalDeliveries = (db.prepare(`
      SELECT COUNT(*) as count FROM packages p
      JOIN locker_groups lg ON p.group_id = lg.id
      WHERE p.delivered_at BETWEEN ? AND ?
      ${dateFilter}
    `).get(startOfDay, endOfDay) as any).count;

    const totalPickups = (db.prepare(`
      SELECT COUNT(*) as count FROM packages p
      JOIN locker_groups lg ON p.group_id = lg.id
      WHERE p.picked_up_at BETWEEN ? AND ?
      ${dateFilter}
    `).get(startOfDay, endOfDay) as any).count;

    const totalOverdueCharge = (db.prepare(`
      SELECT COALESCE(SUM(p.overdue_charge), 0) as total FROM packages p
      JOIN locker_groups lg ON p.group_id = lg.id
      WHERE p.delivered_at BETWEEN ? AND ? AND p.overdue_charge > 0
      ${dateFilter}
    `).get(startOfDay, endOfDay) as any).total;

    const totalLockers = (db.prepare(`
      SELECT COUNT(*) as count FROM lockers l
      JOIN locker_groups lg ON l.group_id = lg.id
      WHERE 1=1 ${area ? `AND lg.area = '${area}'` : ''}
    `).get() as any).count;

    const totalTurnovers = totalDeliveries;
    const turnoverRate = totalLockers > 0 ? totalTurnovers / totalLockers : 0;

    const totalFaultOrders = (db.prepare(`
      SELECT COUNT(*) as count FROM work_orders w
      JOIN locker_groups lg ON w.group_id = lg.id
      WHERE w.type = 'maintenance' AND w.created_at BETWEEN ? AND ?
      ${dateFilter}
    `).get(startOfDay, endOfDay) as any).count;

    const faultRate = totalLockers > 0 ? totalFaultOrders / totalLockers : 0;

    return {
      date,
      area: area || undefined,
      turnoverRate,
      faultRate,
      totalOverdueCharge,
      totalDeliveries,
      totalPickups
    };
  }

  getReports(startDate: string, endDate: string, area?: string): DailyReport[] {
    return DailyReportModel.findByDateRange(startDate, endDate, area);
  }

  exportToCSV(reports: DailyReport[]): string {
    const headers = ['日期', '区域', '柜格周转率', '故障率', '超时收费总额', '投递总数', '取件总数'];
    const rows = reports.map(r => [
      r.date,
      r.area || '全部',
      (r.turnoverRate * 100).toFixed(2) + '%',
      (r.faultRate * 100).toFixed(2) + '%',
      r.totalOverdueCharge.toFixed(2) + '元',
      r.totalDeliveries.toString(),
      r.totalPickups.toString()
    ]);

    return [
      headers.join(','),
      ...rows.map(r => r.join(','))
    ].join('\n');
  }

  getSummaryStatistics() {
    const today = dayjs().format('YYYY-MM-DD');
    const startOfDay = `${today} 00:00:00`;
    const endOfDay = `${today} 23:59:59`;

    const todayDeliveries = (db.prepare(`
      SELECT COUNT(*) as count FROM packages WHERE delivered_at BETWEEN ? AND ?
    `).get(startOfDay, endOfDay) as any).count;

    const todayPickups = (db.prepare(`
      SELECT COUNT(*) as count FROM packages WHERE picked_up_at BETWEEN ? AND ?
    `).get(startOfDay, endOfDay) as any).count;

    const pendingPackages = (db.prepare(`
      SELECT COUNT(*) as count FROM packages WHERE status IN ('delivered', 'overdue_charged')
    `).get() as any).count;

    const activeFaults = (db.prepare(`
      SELECT COUNT(*) as count FROM work_orders 
      WHERE type = 'maintenance' AND status IN ('pending', 'assigned', 'in_progress')
    `).get() as any).count;

    const totalRevenue = (db.prepare(`
      SELECT COALESCE(SUM(overdue_charge), 0) as total FROM packages
    `).get() as any).total;

    return {
      todayDeliveries,
      todayPickups,
      pendingPackages,
      activeFaults,
      totalRevenue
    };
  }
}

export const reportService = new ReportService();
