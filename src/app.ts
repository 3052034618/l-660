import express from 'express';
import { createServer } from 'http';
import router from './routes';
import { notificationService } from './services/notificationService';
import { taskScheduler } from './services/taskScheduler';

const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use('/api', router);

notificationService.init(httpServer);
taskScheduler.start();

httpServer.listen(PORT, () => {
  console.log(`========================================`);
  console.log(`  智能快递柜管理系统启动成功`);
  console.log(`  HTTP Server:  http://localhost:${PORT}`);
  console.log(`  WebSocket:    ws://localhost:${PORT}`);
  console.log(`  API Base:     http://localhost:${PORT}/api`);
  console.log(`========================================`);
  console.log(`  可用API端点：`);
  console.log(`  GET    /api/health                    - 健康检查`);
  console.log(`  POST   /api/users                     - 创建用户`);
  console.log(`  GET    /api/users/:phone              - 查询用户`);
  console.log(`  POST   /api/groups                    - 创建柜群`);
  console.log(`  GET    /api/groups                    - 获取所有柜群`);
  console.log(`  POST   /api/lockers                   - 创建柜格`);
  console.log(`  GET    /api/lockers/group/:groupId    - 获取柜群下柜格`);
  console.log(`  POST   /api/delivery/recommend        - 推荐最优柜格`);
  console.log(`  POST   /api/delivery/lock/:lockerId   - 锁定柜格`);
  console.log(`  POST   /api/delivery                  - 投递包裹`);
  console.log(`  POST   /api/pickup/code               - 取件码取件`);
  console.log(`  POST   /api/pickup/phone              - 手机号取件`);
  console.log(`  GET    /api/packages/phone/:phone     - 查询用户包裹`);
  console.log(`  POST   /api/faults                    - 上报故障`);
  console.log(`  POST   /api/orders/:id/assign         - 分配工单`);
  console.log(`  POST   /api/orders/:id/accept         - 接单`);
  console.log(`  POST   /api/orders/:id/complete       - 完工单`);
  console.log(`  GET    /api/orders/user/:userId       - 查询我的工单`);
  console.log(`  GET    /api/warnings                  - 获取柜格预警`);
  console.log(`  GET    /api/reports                   - 查询运营报表`);
  console.log(`  GET    /api/reports/export            - 导出报表CSV`);
  console.log(`  GET    /api/stats/summary             - 汇总统计`);
  console.log(`  GET    /api/notifications/:userId     - 获取通知`);
  console.log(`========================================`);
});
