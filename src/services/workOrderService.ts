import { WorkOrderModel, UserModel, LockerModel, LockerGroupModel } from '../models';
import { WorkOrder, TaskStatus, TaskType, FaultType } from '../types';
import { notificationService } from './notificationService';

const ESCALATION_MINUTES = 30;

export class WorkOrderService {
  createFaultOrder(params: {
    lockerId: string;
    groupId: string;
    faultType: FaultType;
    description?: string;
  }): WorkOrder {
    const locker = LockerModel.findById(params.lockerId);
    if (!locker) {
      throw new Error('柜格不存在');
    }

    const group = LockerGroupModel.findById(params.groupId);
    if (!group) {
      throw new Error('柜群不存在');
    }

    const assignee = this.findNearestMaintenance(group.area, params.faultType);

    const workOrder = WorkOrderModel.create({
      type: TaskType.MAINTENANCE,
      status: assignee ? TaskStatus.ASSIGNED : TaskStatus.PENDING,
      lockerId: params.lockerId,
      groupId: params.groupId,
      assigneeId: assignee?.id,
      assigneeRole: 'maintenance',
      faultType: params.faultType,
      description: params.description
    });

    if (assignee) {
      notificationService.pushToUser(assignee.id, {
        type: 'error',
        title: '新的故障维修工单',
        content: `柜格${locker.code}（${locker.location}）发生${params.faultType}故障，请及时处理`,
        relatedId: workOrder.id
      });
    }

    const admins = UserModel.findByRole('admin');
    for (const admin of admins) {
      notificationService.pushToUser(admin.id, {
        type: 'error',
        title: '柜格故障告警',
        content: `柜格${locker.code}发生${params.faultType}故障，已生成维修工单`,
        relatedId: workOrder.id
      });
    }

    notificationService.broadcast('fault_alert', {
      lockerId: params.lockerId,
      faultType: params.faultType,
      workOrderId: workOrder.id
    });

    return workOrder;
  }

  private findNearestMaintenance(area: string, faultType: FaultType): ReturnType<typeof UserModel.findByRole>[0] | null {
    let candidates = UserModel.findByRole('maintenance', area);

    if (candidates.length === 0) {
      candidates = UserModel.findByRole('maintenance');
    }

    if (candidates.length === 0) return null;

    const workloadMap = new Map<string, number>();
    for (const staff of candidates) {
      const orders = WorkOrderModel.findByAssignee(staff.id);
      workloadMap.set(staff.id, orders.length);
    }

    candidates.sort((a, b) => {
      const loadA = workloadMap.get(a.id) || 0;
      const loadB = workloadMap.get(b.id) || 0;
      return loadA - loadB;
    });

    return candidates[0];
  }

  assignOrder(orderId: string, assigneeId: string): WorkOrder {
    const order = WorkOrderModel.findById(orderId);
    if (!order) {
      throw new Error('工单不存在');
    }

    const assignee = UserModel.findById(assigneeId);
    if (!assignee) {
      throw new Error('分配人员不存在');
    }

    WorkOrderModel.update(orderId, {
      assigneeId,
      status: TaskStatus.ASSIGNED
    });

    notificationService.pushToUser(assigneeId, {
      type: 'info',
      title: '新工单分配',
      content: `您被分配了新的工单，请及时处理`,
      relatedId: orderId
    });

    return WorkOrderModel.findById(orderId)!;
  }

  acceptOrder(orderId: string, assigneeId: string): WorkOrder {
    const order = WorkOrderModel.findById(orderId);
    if (!order) {
      throw new Error('工单不存在');
    }
    if (order.assigneeId && order.assigneeId !== assigneeId) {
      throw new Error('该工单已分配给其他人');
    }

    WorkOrderModel.update(orderId, {
      assigneeId,
      status: TaskStatus.IN_PROGRESS
    });

    return WorkOrderModel.findById(orderId)!;
  }

  completeOrder(orderId: string): WorkOrder {
    const order = WorkOrderModel.findById(orderId);
    if (!order) {
      throw new Error('工单不存在');
    }

    const completedAt = new Date().toISOString();
    WorkOrderModel.update(orderId, {
      status: TaskStatus.COMPLETED,
      completedAt
    });

    if (order.lockerId) {
      LockerModel.updateStatus(order.lockerId, 'idle');
    }

    notificationService.broadcast('order_completed', {
      orderId,
      completedAt
    });

    return WorkOrderModel.findById(orderId)!;
  }

  escalateOverdueOrders(): number {
    const overdueOrders = WorkOrderModel.findUnassignedPending(ESCALATION_MINUTES);
    let escalated = 0;

    for (const order of overdueOrders) {
      const supervisors = UserModel.findByRole('supervisor');
      const supervisor = supervisors[0];

      if (supervisor) {
        WorkOrderModel.update(order.id, {
          assigneeId: supervisor.id,
          status: TaskStatus.ESCALATED,
          escalatedAt: new Date().toISOString()
        });

        notificationService.pushToUser(supervisor.id, {
          type: 'error',
          title: '工单升级通知',
          content: `工单${order.id}超时${ESCALATION_MINUTES}分钟未接单，已升级至您处理`,
          relatedId: order.id
        });
        escalated++;
      }
    }

    return escalated;
  }

  getMyOrders(userId: string): WorkOrder[] {
    return WorkOrderModel.findByAssignee(userId);
  }
}

export const workOrderService = new WorkOrderService();
