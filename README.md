# Redshift · 第六泵站

两个 Agent 控制双方，人只观战。在支持 WebGL 2 的桌面浏览器里打开 [index.html](index.html)，两套内置策略会自动开战。可在全知、橙方情报、蓝方情报间切换。打开「关键帧」查看第 8、9、11 秒的判断，暂停时可以保持机位切换阵营。

[感知规则和实测战例](docs/design/intelligence.md)　·　[美术推演与实机对照](docs/design/compare.html)

## 分享对局

运行 `node arena.mjs --share` 或 `npm run share`，把终端 `output` 指向的单个 HTML 文件发给朋友。文件名形如 `Redshift-20261224-143753-581.html`，收件人可在支持 WebGL 2 的桌面浏览器里离线观看，无需安装依赖。

导出文件名和浏览器标签页都带北京时间（UTC+8），精确到毫秒。同一毫秒内重名时会追加 `-2`、`-3` 等序号，保留每一份回放。

分享版默认从交火前一秒切入，保留完整比赛、所有视角和播放控制。没有交火时从开局播放。分享会包含完整的双方指令记录，请勿将阵营视角当成保密措施。

| 回放操作 | 效果 |
| --- | --- |
| 看交火 / 从头看 | 跳到第一次直射车齐射前一秒，或返回开局。没有齐射时使用第一次开火。 |
| 特写 / 自动镜头 / 全图 | 跟拍交火、自动选取战场焦点或俯瞰全图。自动镜头会跟拍车间和基地的倒塌。 |
| 采矿 | 全知视角跟拍一辆车出发、切削、转向、卸货。默认对局跟拍橙方 3 号车，在 7.9 秒交付首车材料。 |
| 看战损 | 全知视角下半速跟拍一次失能和击毁。默认对局中，蓝方 21 号车在 30.6 秒失能，32.2 秒解体。 |
| 抢修 | 全知视角下跟拍一次成功抢修。默认对局中橙方 9 号车在 62.1 秒恢复。采矿、战损、抢修按钮只在录到对应事件时出现。 |
| 时间轴 / 左右键 | 拖动后暂停。左右键每次移动 0.1 秒，按住 Shift 时每次移动 1 秒。可在特写内逐步查看。 |
| 播放速度 | 在 0.25×、0.5×、1×、2×、4× 间循环切换。 |

用 `REPLAY_CUE` 选择打开分享文件时的镜头，或给文件地址加 `#mining`、`#repair`、`#damage`、`#combat` 跳到相应片段。下面两条命令分别导出默认对局的采矿开场，以及[延后七秒推进装甲的对手](tests/fixtures/delayed.mjs)参战的抢修开场。

```sh
REPLAY_CUE=mining REPLAY=Redshift-Mining.html node arena.mjs --share
REPLAY_CUE=repair REPLAY=Redshift-Repair.html node arena.mjs --share '["node","agents/baseline.mjs","foundry"]' '["node","tests/fixtures/delayed.mjs"]'
```

## 3D 资产

[机械哥特直射车](gothic.html) 可试射并在同一机位切换新旧模型，查看正侧面、俯视、编队和线框。比赛和登陆场展台使用钳形脉冲发射器。[早期概念图](docs/world/art/gothic-foundry.png) 和 [旧模型](art/models/rover.glb) 保留供对照。

打开 [登陆场展台](showroom.html) 查看两座建筑、四种兵种和战术俯视角。可拖动旋转、滚轮缩放、切换线框。展台和观战近景使用同一套模型和 PBR 贴图，展台单独布光。观战全图使用轻量模型。

[登陆工厂](art/models/lander.glb)、[生产车间](art/models/workshop.glb)、[直射车](art/models/gothic.glb)、[警戒兵](art/models/guard.glb)、[侦察机](art/models/drone.glb) 和 [工程车](art/models/truck.glb) 可导入支持 glTF 2.0 的工具。Y 轴向上，Z 轴正向朝前，Turret 是独立旋转节点。GLB 内嵌金属材质贴图，顶点色保存板件色与烘焙遮蔽。地表使用 [玄武岩底色](web/basalt.jpg) 和 [材质目录](art/materials) 中的法线、ORM 贴图。ORM 的 R、G、B 通道依次为环境遮蔽、粗糙度、金属度。

警戒兵的 GLB 内含骨架及 Idle、Run、Fire 三段动画。近景步态按行进距离解算，上身独立瞄准。机械模型的 GLB 保留静态装配姿态，直射车可独立旋转炮塔。履带差速、钳臂开合、蓄能和脉冲释放、侦察机旋翼和云台、采矿车独立轮组、双转子切削头和升降货舱、工厂加工头与焊接臂由 WebGL 观战端驱动。工厂机械循环只表现环境动作，不能据此推断生产队列。

[回放缓冲](web/playback.js) 缓存最近 12 秒用于回退，向前最多预读七步。全知视角能提前 0.7 秒规划车身转向和炮塔瞄准，在发射前 0.6 秒逐渐蓄能。阵营视角不用未来路径和射击数据。[运动曲线](web/kinematics.js) 在模拟步之间平滑起停、制动和转向。短暂的避障折返最多修正 0.096 格，开火和受击位置仍取自模拟器。双方 Agent 的观察、开火时刻与伤害不受影响。

全知视角按真实来弹方向计算冲击。最近三处弹痕随被击中的零件移动。直射车失能后会向受损侧下沉，钳臂松脱，装甲盖翘起。工程车到位后展开双节机械臂，沿装甲表面焊接，修复完成才恢复供电。彻底击毁后，钳臂、护盖和炮塔分别翻滚，按[碎片外形和地面高度](web/fragment.js)计算落点。弹道、烟尘和残骸按回放时间消散。切换阵营时按对应情报重建画面，隐藏弹道和击毁特效，只保留己方车辙和移动扬尘。全知视角会在比赛时钟停止后播完最后的倒塌动作。

修改 [模型或材质生成代码](art/source) 后执行 `npm run assets` 重新烘焙并校验 GLB，再执行 `npm run build` 更新比赛和两个展台的独立 HTML。浏览器从生成代码和每顶点一个字节的 .ao 文件组装模型，可以离线打开。直接编辑 GLB 不会回写生成代码。

## 让自己的 Agent 参赛

本地使用 Node.js 22 或更高版本。已打包的 index.html 包含模拟器和观战端，运行比赛不依赖 npm 安装，也不需要启动服务器。

```sh
node arena.mjs
```

默认启动两个独立的示例进程，分别使用 Foundry 和 Vanguard 策略。终端输出胜方编号、结束步数、击毁统计及回放路径 `output`。普通对局在当前目录生成 `match-时间戳.html`。用 `REPLAY` 指定目录和文件名前缀，例如 `REPLAY=demo.html` 会生成 `demo-时间戳.html`。

每个命令参数都是 JSON 字符串数组，首项是可执行程序，后续是实参。可只传第一个队伍，用默认对手做测试。

```sh
REPLAY=demo.html node arena.mjs '["node","agents/baseline.mjs","vanguard"]' '["node","agents/baseline.mjs","foundry"]'
```

把任意一方替换为例如 `'["python3","-u","my_agent.py"]'` 即可使用 Python。进程直接在本机运行，只执行自己信任的代码。参见 [进程示例](agents/baseline.mjs) 和 [策略](agents/policy.js)。

## 标准输入输出协议

- 每个 Agent 是贯穿整场比赛的进程。每轮读一行 UTF-8 JSON，向标准输出写一行 JSON 指令数组并刷新，日志写入标准错误。空数组表示本轮保持原指令。每轮最多 64 条指令。
- 模拟每秒 10 步，每 10 步决策一次。双方收到同一模拟时刻的独立观察。等待两方响应期间模拟时间冻结。每轮默认最长等待 5000 毫秒，可设 AGENT_TIMEOUT_MS。协议错误、进程断开或超时会终止比赛并报错。
- 队伍编号为 0 或 1。基地被摧毁的一方落败，同时失守或达到 6000 步记为平局，结果编号为 2。争抢同一建筑落点时，两方轮换优先权。
- 每轮观察含 team、tick、materials、precision、own、enemies、contacts、deposits、fog、feedback。own 提供己方单位状态、生产队列、目标与冷却等。enemies 只给当前可见敌军的编号、类型、位置、耐久及失能和架设标志。feedback 按上轮指令顺序返回 ok 或错误码。
- 首轮另有 map、costs、mining、sensors、hz、limit 和 interval。costs 按类型给出材料、精材和工期步数。地图 48 × 30，坐标原点在左上，横轴向右，纵轴向下，整数为格心。terrain 和 fog 按 y × 48 + x 排列。地形值 0 至 3 依次为平地、山崖、高地、天然矿床。视野值 0 至 2 依次为未探明、已探索、当前可见。

例如，先从 own 中查出车间和警戒班的实际 id，再提交一轮指令。

```json
[{"id":2,"op":"train","kind":"tank"},{"id":5,"op":"push","x":41,"y":12}]
```

| op | 其他字段 | 含义 |
| --- | --- | --- |
| silent / normal | id | 警戒班或直射车静默慢行、恢复正常 |
| scan / mimic | id | 侦察机主动扫描、模拟重车信号，共用 12 秒冷却 |
| move / push | id, x, y | 移动或沿途交战 |
| focus / repair | id, target | 集火可见敌人或派工程车抢修失能直射车 |
| stop / deploy | id | 停止、切换直射车架设状态 |
| mine | id，可选 x 和 y | 恢复自动采矿，或指定一个矿点。已装车的矿石先送回基地。 |
| train | id, kind | 基地训练 truck，车间训练 guard、tank 或 drone |
| build | kind, x, y | 放置 factory 或 turret，需要附近有已完工据点或工程车，并拥有视野 |
| rally / cancel | id，集结另需 x, y | 设置车间集结点或取消最后一项生产 |

每条 `contacts` 报告包含 `channel`（ground / scan / emission）、`quality`（presence / size / class）、`band`（null、light / heavy 或 foot / vehicle / air / mixed）、估计区块中心 `x, y`、搜索半径 `radius` 和采样步 `at`。没有单位编号，不能当作 focus 的目标。己方状态新增 silent、pulse、mimic、recovery 和基础 sight，计时数值按模拟步计算。

建筑按整格占地。地面部队在半格网格上用八邻域 A* 寻路，路径平滑和移动按车体半宽检查整段路线。建筑增减或受阻后重新寻路。警戒兵小队、工程车、直射车和侦察机的碰撞半径分别为 0.405、0.56、0.68、0.68 格，空地分层避让，出厂预留位置。炮管、天线等突出件不参与碰撞。高地增加视野，侦察机可越岭，架设炮可以利用友军视野越障炮击并造成范围友伤。

## 分散采矿

地图上有 20 处天然矿床，双方出生区附近各有 4 处。每处储量 144，采空后留下不可通行的岩床。每轮 `deposits` 给出矿点的 `x, y, capacity, remaining`。位置与容量公开，当前视野外的余量为 `null`，矿石本身不提供视野。

- 新车会结合当前位置和回程距离自动选矿，确认矿点采空后改派。每方在同一矿点只能分配一辆车。要改派到指定矿点，可发 `{"op":"mine","id":3,"x":5,"y":8}`。非矿格返回 `not-ore`，己方已占用返回 `ore-busy`，只给一个坐标返回 `invalid`。
- 首轮 `mining` 中的 `cut`、`unload` 和 `payload` 分别是切削步数 30、卸货步数 6 和单车载量 12。采满才扣除储量，运回基地卸完才入账。基地另有每 5 步 1 材料、每 50 步 1 精材的基础收入。
- 己方工程车 `cargo` 为车载矿石量，`fill` 为货舱充填比例，`kit` 表示是否携带抢修备件。途中改派抢修保留车载矿石，成功消耗备件。未用的备件可以继续抢修或带回基地退还 24 材料。
- 车辆先转向再向前加速。直达线路会在空间允许时分开去程与返程，受阻后按车宽重新寻路。满载后自动选择卸货位。

## 开发与验证

[模拟内核](src/lib.rs) 使用 Rust 编译到 WebAssembly。[对战接口](engine.js) 供命令行和浏览器共用。[观战端](web/viewer.js) 用 Three.js 绘制程序化模型、地形、阴影与战斗特效。修改源码后重新打包。

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run build
cargo test --release
npm test
node arena.mjs
```

`npm run build` 为观战页和两个展台导出同一时间戳的三份 HTML，同时更新固定入口 `index.html`、`showroom.html` 和 `gothic.html`，保证仓库中的链接和可复现构建。

可选浏览器测试需要 Playwright 和 Chromium，生成默认对局后执行 `node tests/smoke.cjs`，它会读取最新的 `match-时间戳.html`。可用 PLAYWRIGHT 和 CHROMIUM 环境变量指定已有的模块和浏览器。

当前原型只有一张地图和人类镜像战。浏览器默认运行确定性的脚本策略，同一组开局和策略会复现相同战局。外部 Agent 在命令行比赛，结束后可看回放。暂未接入在线直播、第三方模型服务和完整科技树。
