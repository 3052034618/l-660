import { LockerModel, WorkOrderModel, UserModel, LockerGroupModel } from '../models';
import { LockerStatus, TaskStatus, TaskType, Locker } from '../types';
import { notificationService } from './notificationService';

const IDLE_DAYS_THRESHOLD = 7;
const LOW_UTILIZATION_THRESHOLD = 0.1;

export class LockerSchedulerService {
  scheduleIdleLockers(): { tempStorage: number; recycled: number; workOrders: number } {
    const idleLockers = LockerModel.findIdleLockers(IDLE_DAYS_THRESHOLD);
    let tempStorageCount = 0;
    let recycledCount = 0;
    let workOrderCount = 0;

    for (const locker of idleLockers) {
      if (locker.utilizationRate < LOW_UTILIZATION_THRESHOLD) {
        LockerModel.updateStatus(locker.id, LockerStatus.RECYCLED);
        recycledCount++;

        const workOrder = this.createMaintenanceTask(locker, TaskType.RECYCLE, '柜格长期闲置，执行回收标记');
        if (workOrder) workOrderCount++;
      } else {
        LockerModel.updateStatus(locker.id, LockerStatus.TEMP_STORAGE);
        tempStorageCount++;
      }
    }

    return { tempStorage: tempStorageCount, recycled: recycledCount, workOrders: workOrderCount };
  }

  recalculateUtilizationRates() {
    const allLockers = LockerModel.findByGroup(''); 
    const groups = LockerGroupModel.findAll();

    for (const group of groups) {
      const lockers = LockerModel.findByGroup(group.id);
      for (const locker of lockers) {
        const rate = this.calculateSingleUtilization(locker);
        LockerModel.updateUtilizationRate(locker.id, rate);
      }
    }
  }

  private calculateSingleUtilization(locker: Locker): number {
    if (!locker.occupiedAt) {
      return 0;
    }
    const now = Date.now();
    const occupiedTime = new Date(locker.occupiedAt).getTime();
    const daysOccupied = (now - occupiedTime) / (1000 * 60 * 60 * 24);
    return Math.min(daysOccupied / 30, 1);
  }

  private createMaintenanceTask(locker: Locker, type: TaskType, description: string) {
    const group = LockerGroupModel.findById(locker.groupId);
    if (!group) return null;

    const maintenanceStaff = UserModel.findByRole('maintenance', group.area);
    const assignee = maintenanceStaff[0];

    const workOrder = WorkOrderModel.create({
      type,
      status: assignee ? TaskStatus.ASSIGNED : TaskStatus.PENDING,
      lockerId: locker.id,
      groupId: locker.groupId,
      assigneeId: assignee?.id,
      assigneeRole: 'maintenance',
      description
    });

    if (assignee) {
      notificationService.pushToUser(assignee.id, {
        type: 'info',
        title: '新的运维任务',
        content: `柜格${locker.code}需要${type === TaskType.RECYCLE ? '回收处理' : '维护'}：${description}`,
        relatedId: workOrder.id
      });
    }

    const admins = UserModel.findByRole('admin');
    for (const admin of admins) {
      notificationService.pushToUser(admin.id, {
        type: 'warning',
        title: '柜格预警',
        content: `柜格${locker.code}（位置：${locker.location}）长期闲置，已生成运维工单`,
        relatedId: workOrder.id
      });
    }

    return workOrder;
  }

  getLockerWarnings(): { lockerId: string; code: string; location: string; issue: string }[] {
    const warnings: { lockerId: string; code: string; location: string; issue: string }[] = [];
    const idleLockers = LockerModel.findIdleLockers(IDLE_DAYS_THRESHOLD);

    for (const locker of idleLockers) {
      warnings.push({
        lockerId: locker.id,
        code: locker.code,
        location: locker.location,
        issue: locker.utilizationRate < LOW_UTILIZATION_THRESHOLD ? '利用率过低，建议回收' : '长期闲置，建议转临时存储'
      });
    }

    return warnings;
  }
}

export const lockerSchedulerService = new LockerSchedulerService();
