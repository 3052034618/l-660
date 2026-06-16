import { PackageModel, LockerModel, UserModel, PickupHistoryModel, WorkOrderModel } from '../models';
import { Package, PackageStatus, LockerStatus, TaskStatus, TaskType } from '../types';
import { notificationService } from './notificationService';
import dayjs from 'dayjs';

const OVERDUE_HOURS = 24;
const RETURN_DAYS = 3;
const OVERDUE_FEE_PER_DAY = 1;
const MAX_OVERDUE_FEE = 10;

export class PickupService {
  verifyAndPickupByCode(pickupCode: string): { package: Package; lockerCode: string } {
    const pkg = PackageModel.findByPickupCode(pickupCode);
    if (!pkg) {
      throw new Error('取件码无效或包裹已取出');
    }
    return this.processPickup(pkg);
  }

  verifyAndPickupByPhone(phone: string, packageId: string): { package: Package; lockerCode: string } {
    const user = UserModel.findByPhone(phone);
    if (!user) {
      throw new Error('手机号未注册');
    }

    const pkg = PackageModel.findById(packageId);
    if (!pkg) {
      throw new Error('包裹不存在');
    }
    if (pkg.recipientPhone !== phone) {
      throw new Error('该手机号与收件人不匹配');
    }
    if (pkg.status !== PackageStatus.DELIVERED && pkg.status !== PackageStatus.OVERDUE_CHARGED) {
      throw new Error('包裹状态不允许取件');
    }

    return this.processPickup(pkg);
  }

  private processPickup(pkg: Package): { package: Package; lockerCode: string } {
    const overdueCharge = this.calculateOverdueCharge(pkg.deliveredAt);

    const pickedUpAt = new Date().toISOString();
    PackageModel.update(pkg.id, {
      status: PackageStatus.PICKED_UP,
      pickedUpAt,
      overdueCharge
    });

    LockerModel.updateStatus(pkg.lockerId, LockerStatus.IDLE);

    const locker = LockerModel.findById(pkg.lockerId);
    if (!locker) {
      throw new Error('柜格不存在');
    }

    const user = UserModel.findByPhone(pkg.recipientPhone);
    if (user) {
      PickupHistoryModel.create({
        userId: user.id,
        lockerSize: pkg.size,
        groupId: pkg.groupId,
        pickupTime: pickedUpAt
      });
    }

    const updatedPkg = PackageModel.findById(pkg.id)!;
    return { package: updatedPkg, lockerCode: locker.code };
  }

  calculateOverdueCharge(deliveredAt: string): number {
    const delivered = dayjs(deliveredAt);
    const now = dayjs();
    const hoursDiff = now.diff(delivered, 'hour');

    if (hoursDiff <= OVERDUE_HOURS) {
      return 0;
    }

    const overdueDays = Math.ceil((hoursDiff - OVERDUE_HOURS) / 24);
    return Math.min(overdueDays * OVERDUE_FEE_PER_DAY, MAX_OVERDUE_FEE);
  }

  processOverduePackages(): number {
    const overduePackages = PackageModel.findOverduePackages(OVERDUE_HOURS);
    let processed = 0;

    for (const pkg of overduePackages) {
      if (pkg.status === PackageStatus.DELIVERED) {
        const charge = this.calculateOverdueCharge(pkg.deliveredAt);
        PackageModel.update(pkg.id, {
          status: PackageStatus.OVERDUE_CHARGED,
          overdueCharge: charge
        });

        const user = UserModel.findByPhone(pkg.recipientPhone);
        if (user) {
          notificationService.pushToUser(user.id, {
            type: 'warning',
            title: '包裹超时提醒',
            content: `您的包裹已超时${OVERDUE_HOURS}小时未取，产生超时费${charge}元，请尽快取件`,
            relatedId: pkg.id
          });
        }
        processed++;
      }
    }

    return processed;
  }

  processReturnPending(): number {
    const returnThresholdHours = RETURN_DAYS * 24;
    const returnPackages = PackageModel.findOverduePackages(returnThresholdHours);
    let processed = 0;

    for (const pkg of returnPackages) {
      if (pkg.status === PackageStatus.OVERDUE_CHARGED || pkg.status === PackageStatus.DELIVERED) {
        PackageModel.update(pkg.id, { status: PackageStatus.RETURN_PENDING });

        const groupId = pkg.groupId;
        const couriers = UserModel.findByRole('courier');
        const assignedCourier = couriers[0];

        const workOrder = WorkOrderModel.create({
          type: TaskType.RETURN_PACKAGE,
          status: assignedCourier ? TaskStatus.ASSIGNED : TaskStatus.PENDING,
          lockerId: pkg.lockerId,
          groupId,
          assigneeId: assignedCourier?.id,
          assigneeRole: 'courier',
          description: `包裹${pkg.id}逾期${RETURN_DAYS}天未取，请安排退回，取件码：${pkg.pickupCode}`
        });

        if (assignedCourier) {
          notificationService.pushToUser(assignedCourier.id, {
            type: 'warning',
            title: '新的退回任务',
            content: `包裹${pkg.id}已逾期，请尽快安排退回`,
            relatedId: workOrder.id
          });
        }

        processed++;
      }
    }

    return processed;
  }

  getUserPackages(phone: string): Package[] {
    return PackageModel.findByPhoneAndStatus(phone);
  }
}

export const pickupService = new PickupService();
