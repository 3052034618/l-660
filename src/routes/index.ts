import { Router, Request, Response } from 'express';
import { lockerRecommendationService } from '../services/lockerRecommendationService';
import { pickupService } from '../services/pickupService';
import { workOrderService } from '../services/workOrderService';
import { reportService } from '../services/reportService';
import { lockerSchedulerService } from '../services/lockerSchedulerService';
import {
  UserModel, LockerGroupModel, LockerModel, NotificationModel, PackageModel
} from '../models';
import { LockerSize, FaultType } from '../types';

const router = Router();

router.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

router.post('/users', (req: Request, res: Response) => {
  try {
    const user = UserModel.create(req.body);
    res.json(user);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/users/:phone', (req: Request, res: Response) => {
  const user = UserModel.findByPhone(req.params.phone);
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }
  res.json(user);
});

router.post('/groups', (req: Request, res: Response) => {
  try {
    const group = LockerGroupModel.create(req.body);
    res.json(group);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/groups', (req: Request, res: Response) => {
  res.json(LockerGroupModel.findAll());
});

router.post('/lockers', (req: Request, res: Response) => {
  try {
    const locker = LockerModel.create(req.body);
    res.json(locker);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/lockers/group/:groupId', (req: Request, res: Response) => {
  res.json(LockerModel.findByGroup(req.params.groupId));
});

router.post('/delivery/recommend', (req: Request, res: Response) => {
  try {
    const { groupId, packageSize, recipientPhone } = req.body;
    const result = lockerRecommendationService.recommendLocker(
      groupId,
      packageSize as LockerSize,
      recipientPhone
    );
    res.json(result);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/delivery/lock/:lockerId', (req: Request, res: Response) => {
  const success = lockerRecommendationService.lockLocker(req.params.lockerId);
  if (!success) {
    return res.status(400).json({ error: '锁定失败，柜格不可用' });
  }
  res.json({ success: true });
});

router.post('/delivery', (req: Request, res: Response) => {
  try {
    const pkg = lockerRecommendationService.deliverPackage(req.body);
    res.json(pkg);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/pickup/code', (req: Request, res: Response) => {
  try {
    const result = pickupService.verifyAndPickupByCode(req.body.pickupCode);
    res.json(result);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/pickup/phone', (req: Request, res: Response) => {
  try {
    const result = pickupService.verifyAndPickupByPhone(req.body.phone, req.body.packageId);
    res.json(result);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/packages/phone/:phone', (req: Request, res: Response) => {
  res.json(pickupService.getUserPackages(req.params.phone));
});

router.get('/packages/:id', (req: Request, res: Response) => {
  const pkg = PackageModel.findById(req.params.id);
  if (!pkg) {
    return res.status(404).json({ error: '包裹不存在' });
  }
  res.json(pkg);
});

router.post('/faults', (req: Request, res: Response) => {
  try {
    const order = workOrderService.createFaultOrder({
      lockerId: req.body.lockerId,
      groupId: req.body.groupId,
      faultType: req.body.faultType as FaultType,
      description: req.body.description
    });
    res.json(order);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/orders/:id/assign', (req: Request, res: Response) => {
  try {
    const order = workOrderService.assignOrder(req.params.id, req.body.assigneeId);
    res.json(order);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/orders/:id/accept', (req: Request, res: Response) => {
  try {
    const order = workOrderService.acceptOrder(req.params.id, req.body.assigneeId);
    res.json(order);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/orders/:id/complete', (req: Request, res: Response) => {
  try {
    const order = workOrderService.completeOrder(req.params.id);
    res.json(order);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/orders/user/:userId', (req: Request, res: Response) => {
  res.json(workOrderService.getMyOrders(req.params.userId));
});

router.get('/warnings', (req: Request, res: Response) => {
  res.json(lockerSchedulerService.getLockerWarnings());
});

router.get('/reports', (req: Request, res: Response) => {
  const { startDate, endDate, area } = req.query;
  if (!startDate || !endDate) {
    return res.status(400).json({ error: '请提供开始日期和结束日期' });
  }
  const reports = reportService.getReports(
    startDate as string,
    endDate as string,
    area as string | undefined
  );
  res.json(reports);
});

router.get('/reports/export', (req: Request, res: Response) => {
  const { startDate, endDate, area } = req.query;
  if (!startDate || !endDate) {
    return res.status(400).json({ error: '请提供开始日期和结束日期' });
  }
  const reports = reportService.getReports(
    startDate as string,
    endDate as string,
    area as string | undefined
  );
  const csv = reportService.exportToCSV(reports);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="report_${startDate}_${endDate}.csv"`);
  res.send('\uFEFF' + csv);
});

router.post('/reports/generate', (req: Request, res: Response) => {
  const reports = reportService.generateDailyReport(req.body.date);
  res.json(reports);
});

router.get('/stats/summary', (req: Request, res: Response) => {
  res.json(reportService.getSummaryStatistics());
});

router.get('/notifications/:userId', (req: Request, res: Response) => {
  const unreadOnly = req.query.unread === 'true';
  res.json(NotificationModel.findByUser(req.params.userId, unreadOnly));
});

router.post('/notifications/:id/read', (req: Request, res: Response) => {
  NotificationModel.markRead(req.params.id);
  res.json({ success: true });
});

router.post('/notifications/user/:userId/read-all', (req: Request, res: Response) => {
  NotificationModel.markAllRead(req.params.userId);
  res.json({ success: true });
});

router.post('/admin/trigger-overdue', (req: Request, res: Response) => {
  const count = pickupService.processOverduePackages();
  res.json({ processed: count });
});

router.post('/admin/trigger-return', (req: Request, res: Response) => {
  const count = pickupService.processReturnPending();
  res.json({ processed: count });
});

router.post('/admin/trigger-schedule', (req: Request, res: Response) => {
  const result = lockerSchedulerService.scheduleIdleLockers();
  res.json(result);
});

router.post('/admin/trigger-escalation', (req: Request, res: Response) => {
  const count = workOrderService.escalateOverdueOrders();
  res.json({ escalated: count });
});

export default router;
