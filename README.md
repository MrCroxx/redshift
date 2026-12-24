# Redshift · 第六泵站

两个 Agent 控制双方，人只观战。在支持 WebGL 2 的桌面浏览器里打开 [index.html](index.html)，两套内置策略会自动开战。可在全知、橙方情报、蓝方情报间切换。打开「关键帧」查看第 8、9、11 秒的判断，暂停时可以保持机位切换阵营。外部比赛可点「看交火」跳到第一次多辆直射车同时开火前一秒，若没有齐射则使用第一次开火。点「从头看」返回开局。「特写」拉低并推近镜头，配合 0.5× 可看清瞄准、受击和解体。

[感知规则和实测战例](docs/design/intelligence.md)　·　[美术推演与实机对照](docs/design/compare.html)

## 分享对局

运行 `node arena.mjs --share` 生成单文件 `Redshift.html`，也可使用 `npm run share`。转发这个文件即可，收件人能在支持 WebGL 2 的桌面浏览器里离线观看，无需安装依赖。分享版默认从交火前一秒切入，保留完整比赛、所有视角和播放控制。没有交火时从开局播放。分享会包含完整的双方指令记录，请勿将阵营视角当成保密措施。

## 3D 资产

[机械哥特直射车](gothic.html) 可试射并在同一机位切换新旧模型，查看正侧面、俯视、编队和线框。比赛和登陆场展台使用钳形脉冲发射器。[早期概念图](docs/world/art/gothic-foundry.png) 和 [旧模型](art/models/rover.glb) 保留供对照。

打开 [登陆场展台](showroom.html) 查看两座建筑、四种兵种和战术俯视角。可拖动旋转、滚轮缩放、切换线框。展台和观战近景使用同一套模型和 PBR 贴图，展台单独布光。观战全图使用轻量模型。

[登陆工厂](art/models/lander.glb)、[生产车间](art/models/workshop.glb)、[直射车](art/models/gothic.glb)、[警戒兵](art/models/guard.glb)、[侦察机](art/models/drone.glb) 和 [工程车](art/models/truck.glb) 可导入支持 glTF 2.0 的工具。Y 轴向上，Z 轴正向朝前，Turret 是独立旋转节点。GLB 内嵌金属材质贴图，顶点色保存板件色与烘焙遮蔽。地表使用 [玄武岩底色](web/basalt.jpg) 和 [材质目录](art/materials) 中的法线、ORM 贴图。ORM 的 R、G、B 通道依次为环境遮蔽、粗糙度、金属度。

警戒兵的 GLB 内含骨架及 Idle、Run、Fire 三段动画。近景步态按行进距离解算，上身独立瞄准。机械模型的 GLB 保留静态装配姿态，直射车可独立旋转炮塔。履带差速、钳臂开合、蓄能和脉冲释放、侦察机旋翼和云台、工程车轮组和切削头、工厂加工头与焊接臂由 WebGL 观战端驱动。工厂机械循环只表现环境动作，不能据此推断生产队列。

[回放缓冲](web/playback.js) 保留当前步和后续七步。全知视角能提前 0.7 秒规划炮塔转向，在发射前 0.6 秒逐渐蓄能。[运动曲线](web/kinematics.js) 按模拟步推进，按播放时间采样。阵营视角不用未来射击数据，只能看到己方冷却和已知状态。两种视角都不改变 Agent 的观察、开火时刻或伤害。

直射车失能后会侧沉、垂下钳臂并冒烟，仍占用原来的空间。工程车修复后，直射车会重新抬起炮塔。彻底击毁后，残骸、弹着烟尘、地面焦痕和车辙都只在观战端存在。全知视角会在比赛时钟停止后播完最后的倒塌动作。切换视角会清空轨迹和烟尘。阵营视角只画己方车辙和移动扬尘，隐藏弹道和击毁特效。回放倍速较高时，短暂粒子的消散速度会放慢以便辨认。

修改 [模型或材质生成代码](art/source) 后执行 `npm run assets` 重新烘焙并校验 GLB，再执行 `npm run build` 更新比赛和两个展台的独立 HTML。浏览器从生成代码和每顶点一个字节的 .ao 文件组装模型，可以离线打开。直接编辑 GLB 不会回写生成代码。

## 让自己的 Agent 参赛

本地使用 Node.js 22 或更高版本。已打包的 index.html 包含模拟器和观战端，运行比赛不依赖 npm 安装，也不需要启动服务器。

```sh
node arena.mjs
```

默认启动两个独立的示例进程，分别使用 Foundry 和 Vanguard 策略。终端输出胜方编号、结束步数、击毁统计，当前目录生成可离线观看的 match.html。重复运行会覆盖上次回放。用 REPLAY 指定其他输出文件。

每个命令参数都是 JSON 字符串数组，首项是可执行程序，后续是实参。可只传第一个队伍，用默认对手做测试。

```sh
REPLAY=demo.html node arena.mjs '["node","agents/baseline.mjs","vanguard"]' '["node","agents/baseline.mjs","foundry"]'
```

把任意一方替换为例如 `'["python3","-u","my_agent.py"]'` 即可使用 Python。进程直接在本机运行，只执行自己信任的代码。参见 [进程示例](agents/baseline.mjs) 和 [策略](agents/policy.js)。

## 标准输入输出协议

- 每个 Agent 是贯穿整场比赛的进程。每轮读一行 UTF-8 JSON，向标准输出写一行 JSON 指令数组并刷新，日志写入标准错误。空数组表示本轮保持原指令。每轮最多 64 条指令。
- 模拟每秒 10 步，每 10 步决策一次。双方收到同一模拟时刻的独立观察。等待两方响应期间模拟时间冻结。每轮默认最长等待 5000 毫秒，可设 AGENT_TIMEOUT_MS。协议错误、进程断开或超时会终止比赛并报错。
- 队伍编号为 0 或 1。基地被摧毁的一方落败，同时失守或达到 6000 步记为平局，结果编号为 2。争抢同一建筑落点时，两方轮换优先权。
- 每轮观察含 team、tick、materials、precision、own、enemies、contacts、fog、feedback。own 提供己方单位状态、生产队列、目标与冷却等。enemies 只给当前可见敌军的编号、类型、位置、耐久及失能和架设标志。feedback 按上轮指令顺序返回 ok 或错误码。
- 首轮另有 map、costs、sensors、hz、limit 和 interval。costs 按类型给出材料、精材和工期步数。地图 48 × 30，坐标原点在左上，横轴向右，纵轴向下，整数为格心。terrain 和 fog 按 y × 48 + x 排列。地形值 0 至 4 依次为平地、山崖、高地、主矿、扩张矿区。视野值 0 至 2 依次为未探明、已探索、当前可见。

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
| stop / mine / deploy | id | 停止、恢复采矿、切换直射车架设状态 |
| train | id, kind | 基地训练 truck，车间训练 guard、tank 或 drone |
| build | kind, x, y | 放置 factory、mine 或 turret，需要附近有已完工据点或工程车，并拥有视野 |
| rally / cancel | id，集结另需 x, y | 设置车间集结点或取消最后一项生产 |

每条 `contacts` 报告包含 `channel`（ground / scan / emission）、`quality`（presence / size / class）、`band`（null、light / heavy 或 foot / vehicle / air / mixed）、估计区块中心 `x, y`、搜索半径 `radius` 和采样步 `at`。没有单位编号，不能当作 focus 的目标。己方状态新增 silent、pulse、mimic、recovery 和基础 sight，计时数值按模拟步计算。

建筑按整格占地。地面部队在半格网格上用八邻域 A* 寻路，路径平滑和移动按车体半宽检查整段路线。建筑增减或受阻后重新寻路。警戒兵小队、工程车、直射车和侦察机的碰撞半径分别为 0.405、0.56、0.68、0.68 格，空地分层避让，出厂预留位置。炮管、天线等突出件不参与碰撞。高地增加视野，侦察机可越岭，架设炮可以利用友军视野越障炮击并造成范围友伤。主矿最多两辆工程车并行采集，矿藏暂不枯竭。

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

可选浏览器测试需要 Playwright 和 Chromium，在生成默认 match.html 后执行 `node tests/smoke.cjs`。可用 PLAYWRIGHT 和 CHROMIUM 环境变量指定已有的模块和浏览器。

当前原型只有一张地图和人类镜像战。浏览器默认运行确定性的脚本策略，同一组开局和策略会复现相同战局。外部 Agent 在命令行比赛，结束后可看回放。暂未接入在线直播、第三方模型服务和完整科技树。
