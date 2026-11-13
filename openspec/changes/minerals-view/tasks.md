# minerals-view 实现任务

按任务推进实施。每项行为任务必须在同一轮实现并运行所属聚焦 Unit（位于 `tests/unit/**`）；不得另设 Unit 实施阶段。E2E 由独立工作流管理，不在此安排。

## 1. 蓝图领域状态与 V6 迁移

- [x] 1.1 定义六种稳定矿物 ID，以 `missingMinerals` 替换蓝图 `minerals`；新站点默认空缺失列表，修改更新集合及 `lastUpdated`，移除矿物修改的 `syncPlanStationDerivedSnapshot()`。清理旧契约和实况旧内存赋值，不改实况持久化白名单。随任务覆盖新建、取消/恢复、多站点隔离、时间更新及不触发生产重算的轻量 Unit。
- [x] 1.2 蓝图版本从 5 升为 6，`toStationPlan()` 统一保留合法 `missingMinerals`、去重过滤，缺失或无效则为空，忽略旧字段；不按旧版本强制清空，不新增高版本导入限制。随任务覆盖历史入口、有值/缺字段/非数组、幂等及其他业务字段不变 Unit。
- [x] 1.3 贯通保存、导入导出、复制和 dirty 基线，沿用初始化及导入的存储写回，不给 `loadData()` 添加副作用。随任务覆盖旧数据落盘为 V6、刷新往返、导出再导入、复制、dirty 及旧字段消失 Unit；旧版处理后新字段丢失时默认全选，不实现旧版字段保留。

## 2. 实况矿物来源

- [x] 2.1 在原始所属星区资源记录处区分未知和已知空集合，统一派生领域 `stationState.missingMinerals`；响应站点/星区及加载变化，不使用旧矿物或蓝图选择，不新增实况持久化字段。随任务覆盖已知部分资源、未知、空集合、切站及延迟加载 Unit。

## 3. 依赖提醒与 presenter

- [x] 3.1 从当前 `productionFlows` 有效 module 贡献构建依赖，覆盖自动模块及实况模块范围，排除零运行、workforce、外站和未采用配方；实际 `lockedWares` 中间品自身参与标红但截断向下游传播，工人补给仅实际自产时检查，净缺口不等于不自产。随任务覆盖多级链、多种缺失、替代配方、恢复、循环、lock 截断、工人自产/外购及自产净缺口 Unit，不修改 `isWareLocked()`。
- [x] 3.2 工具栏 presenter 用 `computed` 读取本地化资源组装选项、勾选与数量；蓝图修改经 presenter 触发，实况无手动覆盖。随任务覆盖默认六选、全取消、恢复、中文/英文切换及稳定 ID Unit。
- [x] 3.3 资源 presenter 接入共用名称提醒，普通行和 `StationAllocationView → StationAllocationRow` 仓储路径均传递；排除纯货仓和跨站/星区缺口行标红。随任务覆盖四视图、上下文刷新和名称样式 Unit，数值颜色与模块明细不变。
- [x] 3.4 presenter 按六种矿物 ID 输出操作显示字段，四视图隐藏矿物 fav/lock 并保留等宽空位；重点移除仓储矿物可点击 fav，不留下焦点、点击或 tooltip，纯货仓矿物若有按钮同样隐藏。随任务覆盖普通/仓储行占位、无操作事件、非矿物及实况不可操作产品按钮保持 Unit，不以 `!isWareOperable()` 扩大隐藏范围、不清除已有设置。

## 4. 构建与交付核对

- [x] 4.1 运行 `npm run build`，编译错误修复后重跑至通过或记录明确阻塞；不运行 `build-rust`。
- [x] 4.2 对照 request/spec 核对已实现范围、聚焦 Unit 与构建证据，更新任务完成状态和 BP-02 实际验证记录；没有用户确认前不宣称用户验收完成、不提交。

## 当前运行证据（2026-11-13）

- 实施完成：10/10；按 `store → presenter → vue` 实现。生产计算、`isWareLocked()`、实况持久化白名单保持原逻辑。
- 新增聚焦 Unit：`tests/unit/minerals-view/` 下 6 个文件，29 项测试；同轮执行历史迁移、导入导出、蓝图保存和资源 presenter 的 4 个相关文件，共 10 文件、50 测试通过。
- 执行命令：`NODE_OPTIONS=--no-experimental-webstorage npm run test:unit --` 后显式列出上述 10 个文件。环境参数仅关闭 Node 的实验性 Web Storage，避免与 jsdom 冲突。
- `npm run build`：通过（vue-tsc 与 Vite）；仅有产物 chunk 大小提示。`git diff --check` 通过。
- 未运行 Rust 构建、全量 Unit 或 E2E；未提交。BP-02 已有当前运行 Unit 证据，完整验证交由 `/x4:verify minerals-view`，用户验收仍待确认。

### 后续调整：lock 中间产物自身提醒

- 根据用户补充要求，lock 中间产物自身仍按当前有效自产配方检查矿物缺失，只截断向下游传播；相关 request/spec/design 已同步。
- 修改前聚焦 Unit 复现 3 项失败，修改后 `mineral-dependencies.spec.ts` 与 `blueprint-minerals.spec.ts` 共 9 测试通过，覆盖 lock 自身、下游截断、其他缺失路径、资源恢复及自产补给。
- 本轮 `npm run build` 与 `git diff --check` 通过，未提交；完整验证与用户验收仍待执行。

### MV-02 修正：真实 lock 移除自动模块

- 补充以 `wareRuleActions.toggleWareLock()` 触发重算的回归测试，确认自动石墨烯模块移除后其名称提醒遗漏；修复前该场景失败。
- 仅为仍有有效 module 消耗的锁定中间品检查自身配方，复用自动补齐的 `findBestProducer()`，已有实际配方优先，保持下游及其他 lock 边界。不恢复生产模块，不将例外应用到全部外购补给。
- 当前运行：`blueprint-minerals.spec.ts`、`mineral-dependencies.spec.ts`、`live-minerals.spec.ts`、`mineral-views.spec.ts` 共 4 文件、18 测试通过。request/spec/design 已同步。
- 本轮生产构建及 `git diff --check` 通过；未运行全量 Unit、E2E 或 Rust 构建，未提交。截图对应的用户验收仍待确认。
