import { LockerModel, LockerGroupModel, PackageModel, PickupHistoryModel, UserModel } from '../models';
import { Locker, LockerSize, Package, LockerStatus, PackageStatus } from '../types';
import { notificationService } from './notificationService';
import { v4 as uuidv4 } from 'uuid';

interface RecommendResult {
  locker: Locker;
  groupId: string;
  isAlternative: boolean;
  alternativeGroups?: { id: string; name: string; availableCount: number }[];
}

export class LockerRecommendationService {
  private sizePriority: Record<LockerSize, LockerSize[]> = {
    [LockerSize.SMALL]: [LockerSize.SMALL, LockerSize.MEDIUM, LockerSize.LARGE, LockerSize.EXTRA_LARGE],
    [LockerSize.MEDIUM]: [LockerSize.MEDIUM, LockerSize.LARGE, LockerSize.EXTRA_LARGE],
    [LockerSize.LARGE]: [LockerSize.LARGE, LockerSize.EXTRA_LARGE],
    [LockerSize.EXTRA_LARGE]: [LockerSize.EXTRA_LARGE]
  };

  recommendLocker(
    groupId: string,
    packageSize: LockerSize,
    recipientPhone?: string
  ): RecommendResult {
    const candidateSizes = this.sizePriority[packageSize] || [packageSize];

    for (const size of candidateSizes) {
      const availableLockers = LockerModel.findAvailable(groupId, size);
      if (availableLockers.length > 0) {
        const ranked = this.rankLockers(availableLockers, recipientPhone);
        return {
          locker: ranked[0],
          groupId,
          isAlternative: false
        };
      }
    }

    const adjacentGroups = LockerGroupModel.findAdjacentGroups(groupId);
    const alternatives: { id: string; name: string; availableCount: number }[] = [];

    for (const adjGroup of adjacentGroups) {
      for (const size of candidateSizes) {
        const count = LockerModel.findAvailable(adjGroup.id, size).length;
        if (count > 0) {
          alternatives.push({ id: adjGroup.id, name: adjGroup.name, availableCount: count });
          break;
        }
      }
    }

    if (alternatives.length > 0) {
      for (const alt of alternatives) {
        for (const size of candidateSizes) {
          const available = LockerModel.findAvailable(alt.id, size);
          if (available.length > 0) {
            const ranked = this.rankLockers(available, recipientPhone);
            return {
              locker: ranked[0],
              groupId: alt.id,
              isAlternative: true,
              alternativeGroups: alternatives
            };
          }
        }
      }
    }

    throw new Error('当前区域无可用柜格，请稍后再试或选择其他柜群');
  }

  private rankLockers(lockers: Locker[], recipientPhone?: string): Locker[] {
    let userPreference: Record<string, number> = {};

    if (recipientPhone) {
      const user = UserModel.findByPhone(recipientPhone);
      if (user) {
        const histories = PickupHistoryModel.findByUser(user.id, 20);
        userPreference = this.analyzeUserPreference(histories);
      }
    }

    return lockers.map(locker => {
      let score = 0;

      const sizeBias = userPreference[locker.size] || 0;
      score += sizeBias * 10;

      score += (1 - locker.utilizationRate) * 5;

      if (locker.status === LockerStatus.IDLE) {
        score += 3;
      }

      return { locker, score };
    })
      .sort((a, b) => b.score - a.score)
      .map(item => item.locker);
  }

  private analyzeUserPreference(histories: any[]): Record<string, number> {
    const sizeCount: Record<string, number> = {};
    let total = histories.length || 1;

    for (const h of histories) {
      sizeCount[h.lockerSize] = (sizeCount[h.lockerSize] || 0) + 1;
    }

    const result: Record<string, number> = {};
    for (const [size, count] of Object.entries(sizeCount)) {
      result[size] = count / total;
    }
    return result;
  }

  lockLocker(lockerId: string): boolean {
    const locker = LockerModel.findById(lockerId);
    if (!locker || locker.status !== LockerStatus.IDLE) {
      return false;
    }
    LockerModel.updateStatus(lockerId, LockerStatus.LOCKED);
    return true;
  }

  deliverPackage(params: {
    lockerId: string;
    groupId: string;
    courierId: string;
    recipientPhone: string;
    recipientName?: string;
    size: LockerSize;
  }): Package {
    const locker = LockerModel.findById(params.lockerId);
    if (!locker) {
      throw new Error('柜格不存在');
    }
    if (locker.status !== LockerStatus.LOCKED && locker.status !== LockerStatus.IDLE) {
      throw new Error('柜格不可用');
    }

    const pickupCode = this.generatePickupCode();
    const deliveredAt = new Date().toISOString();

    const pkg = PackageModel.create({
      lockerId: params.lockerId,
      groupId: params.groupId,
      courierId: params.courierId,
      recipientPhone: params.recipientPhone,
      recipientName: params.recipientName,
      size: params.size,
      pickupCode,
      deliveredAt,
      status: PackageStatus.DELIVERED
    });

    LockerModel.updateStatus(params.lockerId, LockerStatus.OCCUPIED, {
      occupied_at: deliveredAt
    });

    const recipient = UserModel.findByPhone(params.recipientPhone);
    if (recipient) {
      notificationService.pushToUser(recipient.id, {
        type: 'info',
        title: '您有新的快递待取件',
        content: `取件码：${pickupCode}，请及时前往取件`,
        relatedId: pkg.id
      });
    }

    return pkg;
  }

  private generatePickupCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }
}

export const lockerRecommendationService = new LockerRecommendationService();
