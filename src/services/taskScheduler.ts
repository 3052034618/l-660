import cron from 'node-cron';
import { pickupService } from './pickupService';
import { workOrderService } from './workOrderService';
import { lockerSchedulerService } from './lockerSchedulerService';
import { reportService } from './reportService';

export class TaskScheduler {
  start() {
    cron.schedule('*/30 * * * *', () => {
      console.log('[Cron] 执行超时费计算任务...');
      try {
        const processed = pickupService.processOverduePackages();
        console.log(`[Cron] 超时费计算完成，处理了 ${processed} 个包裹`);
      } catch (e) {
        console.error('[Cron] 超时费计算出错:', e);
      }
    });

    cron.schedule('0 */6 * * *', () => {
      console.log('[Cron] 执行逾期退回任务检查...');
      try {
        const processed = pickupService.processReturnPending();
        console.log(`[Cron] 逾期退回检查完成，处理了 ${processed} 个包裹`);
      } catch (e) {
        console.error('[Cron] 逾期退回检查出错:', e);
      }
    });

    cron.schedule('*/5 * * * *', () => {
      console.log('[Cron] 执行工单升级检查...');
      try {
        const escalated = workOrderService.escalateOverdueOrders();
        if (escalated > 0) {
          console.log(`[Cron] 工单升级完成，升级了 ${escalated} 个工单`);
        }
      } catch (e) {
        console.error('[Cron] 工单升级检查出错:', e);
      }
    });

    cron.schedule('0 2 * * *', () => {
      console.log('[Cron] 执行闲置柜格调度...');
      try {
        const result = lockerSchedulerService.scheduleIdleLockers();
        console.log(`[Cron] 闲置柜格调度完成，临时存储: ${result.tempStorage}, 回收: ${result.recycled}, 工单: ${result.workOrders}`);
      } catch (e) {
        console.error('[Cron] 闲置柜格调度出错:', e);
      }
    });

    cron.schedule('0 */12 * * *', () => {
      console.log('[Cron] 执行柜格利用率重计算...');
      try {
        lockerSchedulerService.recalculateUtilizationRates();
        console.log('[Cron] 柜格利用率重计算完成');
      } catch (e) {
        console.error('[Cron] 柜格利用率重计算出错:', e);
      }
    });

    cron.schedule('0 0 * * *', () => {
      console.log('[Cron] 执行每日运营报表生成...');
      try {
        const reports = reportService.generateDailyReport();
        console.log(`[Cron] 每日运营报表生成完成，共生成 ${reports.length} 份报表`);
      } catch (e) {
        console.error('[Cron] 每日运营报表生成出错:', e);
      }
    });

    console.log('[TaskScheduler] 所有定时任务已启动');
  }
}

export const taskScheduler = new TaskScheduler();
