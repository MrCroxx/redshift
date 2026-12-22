# Redshift · 第六泵站

两个 Agent 控制双方，人只观战。在支持 WebGL 2 的桌面浏览器里打开 [index.html](index.html)，两套内置策略会自动开战。自动镜头先展示两方工业区，随后跟随交火位置。可切换全图、调速、暂停或重看。观众拥有全图视野，Agent 只接收本方能看见的情报。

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
- 每轮观察含 team、tick、materials、precision、own、enemies、fog、feedback。own 提供己方单位状态、生产队列、目标与冷却等。enemies 只给当前可见敌军的编号、类型、位置、耐久及失能和架设标志。feedback 按上轮指令顺序返回 ok 或错误码。
- 首轮另有 map、costs、hz、limit 和 interval。costs 按类型给出材料、精材和工期步数。地图 48 × 30，坐标原点在左上，横轴向右，纵轴向下，整数为格心。terrain 和 fog 按 y × 48 + x 排列。地形值 0 至 4 依次为平地、山崖、高地、主矿、扩张矿区。视野值 0 至 2 依次为未探明、已探索、当前可见。

例如，先从 own 中查出车间和警戒班的实际 id，再提交一轮指令。

```json
[{"id":2,"op":"train","kind":"tank"},{"id":5,"op":"push","x":41,"y":12}]
```

| op | 其他字段 | 含义 |
| --- | --- | --- |
| move / push | id, x, y | 移动或沿途交战 |
| focus / repair | id, target | 集火可见敌人或派工程车抢修失能直射车 |
| stop / mine / deploy | id | 停止、恢复采矿、切换直射车架设状态 |
| train | id, kind | 基地训练 truck，车间训练 guard、tank 或 drone |
| build | kind, x, y | 放置 factory、mine 或 turret，需要附近有已完工据点或工程车，并拥有视野 |
| rally / cancel | id，集结另需 x, y | 设置车间集结点或取消最后一项生产 |

建筑按整格占地。地面部队使用八邻域 A*、路径平滑和软避让，建筑增减后重新寻路。高地增加视野，侦察机可越岭，架设炮可以利用友军视野越障炮击并造成范围友伤。主矿最多两辆工程车并行采集，矿藏暂不枯竭。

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
