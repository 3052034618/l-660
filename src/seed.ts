import { UserModel, LockerGroupModel, LockerModel, PackageModel } from './models';
import { LockerSize, LockerStatus } from './types';

function seedDatabase() {
  console.log('[Seed] 开始初始化示例数据...');

  const admin = UserModel.create({
    phone: '13800000000',
    name: '系统管理员',
    role: 'admin'
  });
  console.log(`[Seed] 创建管理员: ${admin.name} (${admin.phone})`);

  const courier1 = UserModel.create({
    phone: '13800000001',
    name: '快递员张三',
    role: 'courier',
    area: '朝阳区'
  });
  const courier2 = UserModel.create({
    phone: '13800000002',
    name: '快递员李四',
    role: 'courier',
    area: '海淀区'
  });
  console.log(`[Seed] 创建快递员: ${courier1.name}, ${courier2.name}`);

  const maintenance1 = UserModel.create({
    phone: '13800000003',
    name: '运维员王五',
    role: 'maintenance',
    area: '朝阳区'
  });
  const maintenance2 = UserModel.create({
    phone: '13800000004',
    name: '运维员赵六',
    role: 'maintenance',
    area: '海淀区'
  });
  console.log(`[Seed] 创建运维员: ${maintenance1.name}, ${maintenance2.name}`);

  const supervisor = UserModel.create({
    phone: '13800000005',
    name: '区域主管钱七',
    role: 'supervisor',
    area: '北京'
  });
  console.log(`[Seed] 创建主管: ${supervisor.name}`);

  const customer1 = UserModel.create({
    phone: '13900000001',
    name: '用户小明',
    role: 'customer'
  });
  const customer2 = UserModel.create({
    phone: '13900000002',
    name: '用户小红',
    role: 'customer'
  });
  console.log(`[Seed] 创建用户: ${customer1.name}, ${customer2.name}`);

  const group1 = LockerGroupModel.create({
    name: '阳光花园A区柜群',
    location: '朝阳区阳光花园小区东门',
    area: '朝阳区',
    networkId: 'beijing-east'
  });
  const group2 = LockerGroupModel.create({
    name: '阳光花园B区柜群',
    location: '朝阳区阳光花园小区西门',
    area: '朝阳区',
    networkId: 'beijing-east'
  });
  const group3 = LockerGroupModel.create({
    name: '科技园大厦柜群',
    location: '海淀区科技园1号楼大厅',
    area: '海淀区',
    networkId: 'beijing-west'
  });
  console.log(`[Seed] 创建柜群: ${group1.name}, ${group2.name}, ${group3.name}`);

  const sizes = [LockerSize.SMALL, LockerSize.MEDIUM, LockerSize.LARGE];
  const groups = [group1, group2, group3];
  let lockerCount = 0;

  for (const group of groups) {
    for (let i = 1; i <= 6; i++) {
      const size = sizes[(i - 1) % sizes.length];
      LockerModel.create({
        groupId: group.id,
        code: `${group.name.substring(0, 2)}-${String(i).padStart(2, '0')}`,
        size,
        status: LockerStatus.IDLE,
        location: `${group.location} #${i}`,
        utilizationRate: Math.random() * 0.8
      });
      lockerCount++;
    }
  }
  console.log(`[Seed] 创建了 ${lockerCount} 个柜格`);

  console.log('[Seed] 示例数据初始化完成！');
  console.log('\n[Seed] 测试账号:');
  console.log('  管理员:   13800000000');
  console.log('  快递员:   13800000001, 13800000002');
  console.log('  运维员:   13800000003, 13800000004');
  console.log('  区域主管: 13800000005');
  console.log('  普通用户: 13900000001, 13900000002');
}

seedDatabase();
