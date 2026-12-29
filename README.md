# Redshift · Agent 即时战略

打开 [三族混战](index.html#match=19) 观看三名 Agent 在三峰环谷交战。左上角可切换战场和对阵，右上角有图鉴、战报和战术图层。使用支持 WebGL 2 的浏览器即可离线运行。所有观战操作只改变镜头、播放进度和显示的信息。

[侦察与反制](docs/design/scouting.md)　·　[快攻与发展对照](docs/design/openings.md)　·　[独立模型图鉴](codex.html)　·　[三族玩法与情报规则](docs/design/expedition.md)　·　[经典人类镜像战](index.html#classic)　·　[早期美术推演](docs/design/compare.html)

![三族航空兵实机模型，每排按侦察、截击、对地打击排列](docs/design/art/aircraft.png)

## 侦察能改变什么

```sh
REPLAY_CUE=response npm run recon
```

打开导出的 `Redshift-Scouting-时间戳.html`。第一局里，人类发现阵列的起降平台，随后派出工程车布设高射炮台。点「回看发现」查看下令前看到了什么，再回到命令发生的时刻。第二局地图、种族、座次和对手相同，侦察单位只在近处巡逻。两局都可以按 X 切到全知视角，检查空袭何时到达。

- **人类**的夜枭预警机能截收生产信号。空置的机库不会发出生产信号。
- **寄居种**的翼鳐追踪飞行尾流，听地虫能分辨地下传来的采掘与施工振动。
- **阵列**用两个不同角度的观测点和一次主动扫描来推断建筑用途，发射信号也会暴露扫描源。

[阅读侦察实验](docs/design/scouting.md)了解哪些情报能支持转产、哪些只值得派兵再看。运行 `npm run scouting -- --all` 比较同一开局面对空军、攻坚、快攻和扩张的表现。

## 快攻、固守与抢矿

```sh
REPLAY_CUE=incursion npm run compare
```

打开导出的 `Redshift-Openings-时间戳.html`。左上角可在同一张地图、相同种族与出生位的四局实战间切换。四局都在玄武岩盆地，双方都用寄居种。橙方前两局赶工突击，后两局优先抢矿。蓝方分别尝试抢矿、固守、固守、抢矿。选「片段 → 首项研究完成」可暂停比较各方的开矿与投入。

- 运行 `node arena.mjs --share rush hold` 自选开局，或用 `FACTIONS=shell,human BATTLEFIELD=basin npm run compare` 更换对阵。三种开局也能用于混战。
- 运行 `npm run openings` 重跑 180 局对照，详见[数值、进阶路线与实测结果](docs/design/openings.md)。

## 观战与复盘

每方从一座基地、三个采集单位、215 材料和 30 精材起步。采集单位需要到场施工，截击施工队能延缓对方投产。基地可以多造，资源可以分区采运。三族在实验室研究基础项目，在各自的专属设施研究进阶项目。每族有 16 项研究，单项用时 42 至 70 秒。

| 阵营 | 出兵与战场取舍 | 回放片段 |
| --- | --- | --- |
| 人类 | 装甲沿车间坡道驶出。重车瘫痪后，可以停一条矿线去救车，也能留下回收车捡残骸。 | 装甲出厂、战地抢修 |
| 寄居种 | 两个壳腔交替出兵。早付下一单可以同时育壳，受伤的乘员也能转移。 | 双腔出壳、离壳接管 |
| 阵列 | 采集机可停靠装配厂加速生产，也可在前线展开。把两个观察点分开，远程武器就有机会获得额外射程。 | 节点接入、交叉观测 |

顶栏优先显示阵营、可战兵力和材料，宽屏补充采集、战损及精材。点阵营名可轮巡基地与车间，点击兵力或采集数查看明细。开局收起统计与事件流。桌面自动跟拍时，闲置约 4 秒会淡出操作栏，移动指针或使用键盘即可恢复。

| 操作 | 用途 |
| --- | --- |
| `1` 生产 | 查看排队顺序、剩余工期、施工与研究，也能跟进抢修、改装和乘员转移。点订单定位生产者。三方模式下在列表顶部切换阵营。 |
| `2` 编成 | 查看出兵依据、局部战力与守备分配，点击目标和侦察坐标移动镜头。按类型轮巡机动单位和建筑。人口占用包含现存单位、已排队的订单和离壳预留。失能、空壳、改装中和正在离壳的单位不计入可战兵力。 |
| `3` 战损 | 分开统计被摧毁的单位和建筑。点击某一类回看最近一次损失。材料和精材按标准造价估算，含初始部队。护卫螺包含工螺底盘，失能与接管不算摧毁。 |
| `4` 经济 | 比较基地、研究、赶工开销、富矿精材和近 30 秒入库量。累计交付只计入矿石和回收材料。点场上矿脉查看余量。 |
| `B` 战报 | 暂停并比较八项历史曲线。点曲线定位时刻，点事件回看现场，再点「返回」恢复进度和机位。时间轴上的阵营色刻度标记损失，菱形标记可直接跳转的片段。 |
| `Z` / `X` / `C` / `G` | 橙方、全知、蓝方、紫方。阵营视角按本方最近一次决策展示可见情报。视野外的矿量未知，隐藏全局事件、对手经济曲线和全知片段。 |

**自由浏览**　拖动画面、按 WASD 或拖动小地图移动镜头，按住 Shift 加速。滚轮在指针处缩放，右键拖动调整方向和俯仰，Q / E 旋转，N 朝北。触屏可拖动、双指捏合和旋转。暂停时也能移动。按 5、6、7 在当前视角保存或调回机位，Shift 加对应数字覆盖。机位仅在本局页面中保留。

**跟随和目视**　点一个单位看装甲、穿甲、射程、视野、开火冷却、生产或采集进度等，展开「能力详情」查看特殊规则。双击或按 F 跟随，按 R 查看单体目视，点「对地」看直射遮挡与曲射盲区，点「对空」检查防空覆盖。看得到射程的地方仍需本方目视才能开火。阵营视角只显示敌军公开参数和目视状态，目标离开视野就解除跟随。点缩略图可在三族图鉴中旋转模型。Esc 先取消选择，再恢复自动镜头。

**血条**　按 V 在自动、全显、隐藏间循环。自动模式突出受伤、失能、空壳、施工和选中目标。浅色段显示刚损失的耐久，金色细线为施工进度，绿点表示黏液减速。H 切换纯净画面，空格暂停。

回放可拖动到任意时刻，实时观战可回看已经播放的部分。统计和曲线只展示到当前时刻。产线预计时间按当前接入节点数计算，寄居种的第二腔只在下一单已付款时积累进度。出口堵住时会显示「等待出厂」。

## 三方混战

```sh
npm run ffa
FACTIONS=array,human,shell REPLAY_CUE=dispatch node arena.mjs --ffa airwing survey vanguard
FACTIONS=array,human,shell REPLAY_CUE=decision node arena.mjs --ffa airwing survey vanguard
FACTIONS=human,shell,array REPLAY_CUE=rebuild node arena.mjs --ffa airwing foundry rush
FACTIONS=array,human,shell REPLAY_CUE=airbattle node arena.mjs --ffa airwing survey vanguard
```

每次对局输出一份 `Redshift-Caldera-时间戳.html`。默认由 Foundry、Vanguard 和 Parallax 分别指挥人类、寄居种和阵列。`--ffa` 在三峰环谷使用三个不同种族，可以按队伍编号传入最多三个进程命令。

- 第二条命令从「装甲出厂」切入。用「片段」切到「双腔出壳」「节点接入」，再看这三支部队的抢修、换壳和交叉观测。
- 第三条命令停在「出兵判断」，切换到下令方，打开该方的「编成」。
- 「人类装配」「寄居种育壳」「阵列架设」跟拍工人驶近、停稳接驳到建筑投产。拖动时间轴可逐帧查看，图鉴中的施工滑杆也使用同一模型。
- 「开分矿」跟随第一座分基地施工。「基地重建」只在一方进入重建倒计时、随后成功建成基地时出现。第四条命令可复现一次重建。
- 第五条从「空中交火」切入。九种新飞行器在这局比赛里都曾出场。回到开局能看见起降平台、机库和翼巢各自的投产顺序。
- 「三方交火」要求 3 秒内三支军队在同一区域实际开火，优先选三方都有持续火力的片段。
- 在底部打开「片段」，或在文件地址后加 `#expansion`、`#rebuild`、`#crossfire`。回放从事件前切入。按 Esc 或点「自动镜头」结束特写。

## 六局巡回赛

```sh
npm run series
```

终端输出 `Redshift-Fronts-时间戳.html` 的路径。一个文件包含六场完整比赛。第一轮依次为人类对寄居种、阵列对寄居种、阵列对人类。第二轮沿用每组地图，交换橙蓝方的种族。左上角切换对局，橙方始终由第一个进程控制。

| 单局命令 | 对局 |
| --- | --- |
| `node arena.mjs` | 人类对寄居种，从头看 |
| `FACTIONS=shell,array BATTLEFIELD=rift node arena.mjs --share` | 寄居种对阵列，双脊裂谷 |
| `FACTIONS=array,array BATTLEFIELD=basin node arena.mjs --share` | 阵列镜像，玄武岩盆地 |
| `FACTIONS=classic node arena.mjs --share` | 兼容早期人类对局和旧 Agent |

三族代码为 `human`、`shell`、`array`。左上角共 20 项选择，包含双人地图上的 18 种种族组合、三方混战和经典人类对局。经典对局在实际发现时标记[首次动静、扫描和目视](docs/design/intelligence.md)。

## 分享对局

运行 `node arena.mjs --share` 或 `npm run share`，把终端 `output` 指向的单个 HTML 文件发给朋友。文件名形如 `Redshift-20261224-143753-581.html`，收件人可在支持 WebGL 2 的桌面浏览器里离线观看，无需安装依赖。

导出文件名和浏览器标签页都带北京时间（UTC+8），精确到毫秒。同一毫秒内重名时会追加 `-2`、`-3` 等序号，保留每一份回放。

单局分享默认从交火前一秒切入。三方混战与六局合集默认从开局播放。可以在文件地址末尾加 `#match=1&cue=combat`。没有对应片段时从开局或可用的默认片段播放。分享文件包含所有参赛方的完整指令记录。阵营视角只限制屏幕上的信息。

| 回放操作 | 效果 |
| --- | --- |
| 初次交火 / 从头观看 | 跳到首次主要交战前一秒，经典对局优先选择齐射。没有合适片段时使用第一次开火。回转箭头返回开局。 |
| 撤退与掩护 | 半速看一次受击后撤和友军让路。虚线箭头指向下令时的目标，圆环跟随实际位置。 |
| 特写 / 自动镜头 / 全图 | 跟拍交火、自动选取战场焦点或俯瞰全图。自动镜头会跟拍车间和基地的倒塌。 |
| 采矿 | 跟拍一辆车出发、切削、转向、卸货。 |
| 战车损毁 | 全知视角下半速跟拍一次失能和击毁。 |
| 战地抢修 / 离壳接管 | 查看人类前线抢修，或寄居种撤离、空壳修补与重新接管。只提供录到的事件。 |
| 听音追踪 / 地振追踪 | 切换到收到这份报告的一方，方框标出原始报告区。下方展示同区后续线索。 |
| 交叉观测 | 全知视角下，查看两条观测线、通信链路、射击距离与常规射程。 |
| 探测信号 / 侦察发现 | 切到发现方，区分匿名线索、推测与目视记录。 |
| 应对命令 | 暂停在下令时刻。检查目标、依据、工地进度和实际接受的指令。 |
| 空中交火 | 全知视角下查看空中交战或对地打击。 |
| 地形助攻 | 全知视角下，核对高地目视、增援观察点和越岭炮击。青线指向可见格，红虚线标出受阻的直射路线。 |
| 探测覆盖 / 高地与岩壁 | 选一个假设信号源，点地面查传播路径与接收上限。高地图层可点地面查目视条件。 |
| 时间轴 / 左右键 | 拖动后暂停。左右键每次移动 0.1 秒，按住 Shift 时每次移动 1 秒。可在特写内逐步查看。 |
| 播放速度 | 在 0.25×、0.5×、1×、2×、4× 间循环切换。 |

用 `REPLAY_CUE` 指定打开分享文件时的镜头。可用值包括 `opening`、`construction`、`growth`、`unfold`、`dispatch`、`brood`、`linkup`、`decision`、`mobilize`、`incursion`、`research`、`advanced`、`signature`、`discovery`、`response`、`airbattle`、`expansion`、`rebuild`、`crossfire`、`combat`、`mining`、`repair`、`damage`、`tactics`、`sound`、`tremor`、`cross`、`transfer`、`ridge`。文件地址加 `#cross` 会选第一局包含交叉观测的回放。也可指定 `#match=2&cue=cross` 或 `#match=4&cue=start`。抢修示例使用[矿区侦察对手](tests/fixtures/ore-scout.mjs)。

```sh
REPLAY_CUE=tactics REPLAY=Redshift-Tactics.html node arena.mjs --share
REPLAY_CUE=mining REPLAY=Redshift-Mining.html node arena.mjs --share
FACTIONS=classic REPLAY_CUE=repair REPLAY=Redshift-Repair.html node arena.mjs --share '["node","agents/baseline.mjs","foundry"]' '["node","tests/fixtures/ore-scout.mjs"]'
```

## 3D 资产

在[出兵演示](codex.html#human/factory)里可切换三族，用同一机位对照人类的坡道、寄居种的左右壳腔和阵列的接入台。拖动滑杆可随时回看过程。演示把工序压缩到六秒，停在交付画面，实际工期以名册为准。

[独立图鉴](codex.html) 按种族计有 53 个移动单位（含 14 个空中单位）与 39 座建筑。搜「野牛」「电磁坦克」都能找到同一辆车，搜「阵列 截击机」可直接找到剃刀翼。点研究项目能看解锁关系或对比升级前后的参数。观战中打开「图鉴」会暂停比赛，点建筑的「建造演示」可以倒拖和暂停，关闭后回到原来的对战时刻。两处图鉴和对战共用 [Three.js 模型、材质与关节](web/expedition) 和 [Rust 名册](src/roster.rs)。远景使用轻量模型。

[机械哥特野牛坦克](gothic.html) 可试射并在同一机位切换新旧模型，查看正侧面、俯视、编队和线框。比赛和登陆场展台使用钳形脉冲发射器。[早期概念图](docs/world/art/gothic-foundry.png) 和 [旧模型](art/models/rover.glb) 保留供对照。

打开 [登陆场展台](showroom.html) 查看两座建筑、四种兵种和战术俯视角。可拖动旋转、滚轮缩放、切换线框。展台和观战近景使用同一套模型和 PBR 贴图，展台单独布光。观战全图使用轻量模型。

[登陆工厂](art/models/lander.glb)、[生产车间](art/models/workshop.glb)、[野牛坦克](art/models/gothic.glb)、[步枪兵](art/models/guard.glb)、[无人机](art/models/drone.glb) 和 [工程车](art/models/truck.glb) 可导入支持 glTF 2.0 的工具。Y 轴向上，Z 轴正向朝前，Turret 是独立旋转节点。GLB 内嵌金属材质贴图，顶点色保存板件色与烘焙遮蔽。地表使用 [玄武岩底色](web/basalt.jpg) 和 [材质目录](art/materials) 中的法线、ORM 贴图。ORM 的 R、G、B 通道依次为环境遮蔽、粗糙度、金属度。

步枪兵的 GLB 内含骨架及 Idle、Run、Fire 三段动画。近景步态按行进距离解算，上身独立瞄准。机械模型的 GLB 保留静态装配姿态，野牛坦克可独立旋转炮塔。履带差速、钳臂开合、蓄能和脉冲释放、无人机旋翼和云台、工程车独立轮组、双转子切削头和升降货舱、工厂加工头与焊接臂由 WebGL 观战端驱动。工厂机械循环只表现环境动作，不能据此推断生产队列。

[回放缓冲](web/playback.js) 按模拟步归档紧凑的状态，复用最近的 96 个已解码快照。离线回放在浏览器空闲时预读指令，拖动时间轴时只重建邻近的运动和特效。全知视角提前最多 7 步规划炮塔转向，另取最多 4 步安排弹体飞行。阵营视角不用未来路径和射击数据。[运动曲线](web/kinematics.js) 平滑起停、制动和转向，按移动半径校正插值时的重叠。

全知视角按真实来弹方向计算冲击。最近三处弹痕随被击中的零件移动。野牛坦克失能后会向受损侧下沉，钳臂松脱，装甲盖翘起。工程车到位后展开双节机械臂，沿装甲表面焊接，修复完成才恢复供电。彻底击毁后，钳臂、护盖和炮塔分别翻滚，按[碎片外形和地面高度](web/fragment.js)计算落点。弹道、烟尘和残骸按回放时间消散。切换阵营时按对应情报重建画面，隐藏弹道和击毁特效，只保留己方车辙和移动扬尘。全知视角会在比赛时钟停止后播完最后的倒塌动作。

修改 [模型或材质生成代码](art/source) 后执行 `npm run assets` 重新烘焙并校验 GLB，再执行 `npm run build` 更新比赛和两个展台的独立 HTML。浏览器从生成代码与离线烘焙的顶点遮蔽数据组装模型。基础模型每顶点一个字节，三族扩展模型每顶点四位，近远景分别烘焙。执行 `npm run portraits` 后再构建可同步刷新图鉴和观战头像。直接编辑 GLB 不会回写生成代码。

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

## Agent 图鉴

```sh
npm run --silent catalog
```

三族规则首包提供与该命令一致的 `roster`。用 `roster.human.breaker.production` 可以查到破障炮的生产者、指令和实验室前置条件。每轮 `strength` 分列己方与目视敌军的机动兵力和固定防御。接入方法见 [字段表和局部战力估算示例](docs/design/agent-observations.md)。

## 内置 Agent 如何决策

内置策略使用确定性规则。每场比赛、每支队伍各有一个 `createPolicy(style)` 实例。每秒接收一次本方观察，保存首轮地图和己方上轮状态。两次决策间，模拟器执行 10 步，负责寻路、避障、自动射击和伤害结算。两次观察间被击毁的单位来不及接到撤退指令。

- [探路](agents/scouting.js)根据公开出生点、已知矿带、上次访问时刻和目视火力选择路线。`survey` 派侦察单位绕过正面查产线，`patrol` 作为对照沿用相同生产计划，只关闭这项远距离任务。
- [生产与研究](agents/branches.js)在分矿、防空和新产线之间分配同一份资源。`airwing` 尽早投资空军，`siege` 优先研究远程火力。研究完成后，若局势允许，为第一台新装备留下最多 25 秒的攒料时间。
- [开局判断](agents/openings.js) 根据行军时间、目视敌军、最近的动静与己方损失调整投入。`rush` 优先赶工出击，受挫会尝试补矿。`hold` 优先守住生产区。`expand` 优先争夺富矿。所有策略使用同一套规则、造价与可见信息。
- [战线判断](agents/expedition.js) 把能及时赶到的火力和眼前的敌军作比较。兵力不足时集结或重整，出现局部优势就迎战。远处的动静先派轻型单位查证，确认矿区遇袭后按位置分兵拦截。
- [编队与补兵](agents/manoeuvre.js) 根据已见重甲、密集编队、防御工事和飞行器调整生产，选择侦察、掩护或突袭。[扩张与研究](agents/campaign.js) 安排工地、分矿、研究和紧急重建。[寄居种调度](agents/crews.js) 管理离壳、接管与野外监听。
- [战术决策](agents/tactics.js) 结合掉血、可见威胁、武器冷却和友军位置决定反击或后撤。友军侧移让出退路，残血单位复查落点。后排卡住时，优先保留即将开火的炮位，让后排绕行。集火会估算已分配的伤害，架设火炮会考虑友伤范围。
- [局部路线检查](agents/field.js) 排除会擦墙、撞矿床、穿过残骸或抢占已选落点的短距离移动。战术层只用本方观察，模糊信号可引导侦察，集火需要目视目标。

内置 Agent 在部分命令上附加可选的 `intent`，让位时用 `assist` 标明受益单位。模拟器忽略这两个字段。[回放书签](tactics-replay.mjs) 会核对实际掉血、当时的阻挡、双方获准的移动指令和后续位移，再选取配合片段。自定义 Agent 无需发送这些字段。

## 标准输入输出协议

- 每个 Agent 是贯穿整场比赛的进程。每轮读一行 UTF-8 JSON，向标准输出写一行 JSON 指令数组并刷新，日志写入标准错误。空数组表示本轮保持原指令。每轮最多 64 条指令。
- 模拟每秒 10 步，每 10 步决策一次。仍在场的 Agent 收到同一模拟时刻的独立观察。等待所有响应期间模拟时间冻结。每轮默认最长等待 5000 毫秒，可设置 `AGENT_TIMEOUT_MS`。协议错误、进程断开或超时会终止比赛并报错。
- 队伍从 0 开始编号。基地或车间能维持生产，全部失去后有条件的队伍最多有 20 秒重新落地，详见[重建与淘汰](docs/design/expedition.md#重建与淘汰)。只剩一队时该队获胜，同时全灭或达到 7200 步（12 分钟）记为平局。`result` 对战中为 -1，胜方为其队伍编号，平局为参赛方数量。三方混战中 2 代表紫方获胜，3 才代表平局。每轮轮换指令处理的先手方。
- 每轮观察含 team、faction、tick、materials、precision、own、enemies、contacts、deposits、fog、feedback。own 提供己方状态、队列、冷却和协作信息。enemies 只提供当前目视到的敌军。三族规则下的敌方 id 在首次目视时分配，仅在本方这场对局内有效。feedback 按上轮指令顺序返回 ok 或错误码。三族规则还提供本方研究 `tech` 和重建剩余步数 `rescue`，三方混战另有各方存续状态 `active` 及目视目标所属队伍 `enemies[].team`。
- 首轮另有 map、costs、mining、sensors、hz、limit 和 interval。三族规则还提供 setup、roster、rules、projects 和 sensors.acoustics，详见[单位与指令](docs/design/expedition.md)。costs 按类型给出材料、精材和工期步数。地图 96 × 70，坐标原点在左上，横轴向右，纵轴向下，整数为格心。terrain 和 fog 按 `y * map.width + x` 排列。地形值 0 至 3 依次为平地、山崖、高地、天然矿床。视野值 0 至 2 依次为未探明、已探索、当前可见。

例如，三峰环谷默认人类开局可以派 4 号工程车去建第一座车间，同时让基地增产一辆车。其他阵容用 `own` 查编号，按本方视野和建筑占地选择坐标。

```json
[{"id":4,"op":"build","kind":"factory","x":20,"y":60},{"id":1,"op":"train","kind":"truck"}]
```

| op | 其他字段 | 含义 |
| --- | --- | --- |
| silent / normal | id | guard、tank、listener、augur、lance、skitter 静默慢行或恢复正常 |
| scan / mimic | id | 无人机扫描与模拟重车共用冷却。猎犬侦察车、夜枭预警机、展开的折叠雷达、扫描塔、虹膜探机和干涉仪也能扫描。可用指令与参数见 `roster` |
| move / push | id, x, y | 移动或沿途交战 |
| focus / repair | id, target | 集火可见敌人或派工程车抢修失能的野牛坦克、弹幕防空车、破障炮、公羊突击车或长弓导弹车 |
| stop / deploy | id | 停止、切换人类或寄居种 tank 架设状态。阵列的 fan 和空载 truck 可展开 / 收拢 |
| mine | id，可选 x 和 y | 恢复自动采矿，或指定一个矿点。已装车的矿石先送回基地。 |
| train | id, kind | 用 `roster[faction][kind].production.by` 查生产者。基地、地面车间和空军设施分别排队。空军设施有独立的五个订单槽 |
| build | id, kind, x, y | 指定采集单位出发施工，可建 `hq`、`factory`、`lab`、`turret` 和本族专属建筑。通常需空载，落点须在己方视野与施工范围内 |
| resume | id, target | 派采集单位接替停工项目，target 为己方工地编号，不再次收费 |
| salvage | id | 人类工程车驻留战场回收残骸，运回后入账 |
| root | id | 寄居种空载工螺花费 105 材料，原地扎根为母巢 |
| expedite | id | 花 6 精材赶工当前车间订单，仅限一次，不退赶工费 |
| research | id, tech | 由 `projects[tech].byFaction[faction]` 指定建筑。`requiresAny` 中的前置研究需完成至少一项，整支队伍同时只能研究一项 |
| refit | id | 寄居种空载工螺与护卫螺互换 |
| leave / board | id，接管另需 target | 寄居种主动离壳，或让寄居虫接管己方空壳 |
| link | id, target | 阵列空载采集机停靠装配厂的侧面或背面供能 |
| rally / cancel | id，集结另需 x, y | 设置地面车间或空军设施的集结点，或取消最后一项生产 |

`contacts` 是匿名信号，含 `channel`、`quality`、`band`、区块中心 `x, y`、当前搜索半径 `radius` 和采样步 `at`。`ground / sound / tremor / scan / emission` 用于移动、声振、扫描与辐射。`spectrum / work / wake / echo` 分别报告生产信号、地面作业、飞行尾流与建筑轮廓。见[各类信号能透露什么](docs/design/agent-observations.md#判断对手在做什么)。这些信号没有单位编号，不能用于 `focus`。`outlook` 是根据本方当前与历史观察推断的战术意图。己方状态新增 silent、pulse、mimic、recovery 和基础 sight，计时数值按模拟步计算。

建筑按整格占地。地面部队在半格网格上用八邻域 A* 寻路，按车体半径检查整段路线。建筑增减或受阻后重新寻路。步枪兵、工程车、野牛坦克和无人机的碰撞半径分别为 0.33、0.51、0.55、0.55 格。空地分层避让，出厂和接管要有足够空位。高地增加视野，无人机可越岭，架设炮可以利用友军视野越障炮击并造成范围友伤。具体武器、伤害和弹道见[交战规则](docs/design/combat.md)。

基地和车间打下地基时就确定出口朝向 `face`。把集结点放在门外并留出通道。堵住出口的单位会使生产者进入 `blocked` 状态，工厂内的在制品不占用战场位置，也不能被独立选中或开火。详见[队列与出口](docs/design/agent-observations.md#队列与出口)。

## 分散采矿

两张双人地图各有 48 处矿脉，其中 16 处富矿。三峰环谷有 54 处，其中 18 处富矿。三族地图上每个出生点旁的三条近矿各有 200，其余普通矿 240，每次采 20。富矿储量 480，每次采 30。采空后留下不可通行的岩床。每轮 `deposits` 给出 `x, y, capacity, remaining`。位置与容量公开，视野外余量为 `null`。矿脉本身不提供视野。

- 新车会结合当前位置和回程距离自动选矿，确认矿点采空后改派。每方在同一矿点只能分配一辆车。要改派到指定矿点，可发 `{"op":"mine","id":5,"x":4,"y":10}`。非矿格返回 `not-ore`，己方已占用返回 `ore-busy`，只给一个坐标返回 `invalid`。
- `mining.cut` 为 30 步，完成高效采掘后采用 `sortedCut` 的 20 步。卸货仍需 6 步。采足 30 份富矿时标记 `concentrate` 与 `cutSite`。交付后额外获得 1 精材，在距开采点 9 格内的可用卸货点交付再得 1。残骸与未满载矿石不提供精材。
- 采满才扣储量，卸完才入账。有完工基地时，每队每 5 步获得 1 材料，三族规则每 150 步获得 1 精材。多基地缩短运输路线，配给每队只算一份。经典规则每 50 步获得 1 精材，普通矿储量均为 240。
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
npm run scouting -- --all
npm run recon
npm run fronts
npm run trials
npm run ffa
npm run series
```

`npm run build` 为观战页、图鉴与两个展台导出同一时间戳的四份 HTML，同时更新固定入口 `index.html`、`codex.html`、`showroom.html` 和 `gothic.html`，保证仓库中的链接和可复现构建。

`npm run sheets` 使用图鉴里的模型、名称和职责重绘说明页中的航空兵与进阶兵种图片。与 `npm run portraits` 一样，需要下文的 Playwright 与 Chromium。

`npm run fronts` 跑 36 组对照，覆盖 9 种有序种族组合、两张地图和两种 Agent 换边顺序。`npm run trials` 另加三族的 6 种座次，共 42 局。`node tests/fronts.mjs --rotations --json` 再轮换三方控制器，共 54 局，输出首次信号、目视和交火时间，逐局记录出兵模式、拒绝指令、探测与交叉观测等统计。

用 `npm run test:browser` 生成临时回放，在离线 Chromium 检查两档模型的占地、炮口朝向和自身遮挡，逐发核对六局开火和近战接触，并检查三方混战、片段跳转、图鉴施工动画、六局切换、战争迷雾、战报、机位、时间轴、窄屏触控及两个展台。浏览器测试需要 Playwright 和 Chromium，可用 PLAYWRIGHT 与 CHROMIUM 指向已有安装。

在同一台机器上用 `START=720 SPEED=4 SLOW=4 node tests/frame-times.cjs 你的回放.html` 测量自动、全图、特写镜头的帧时间和六次跳转。该命令让 Chromium 的 CPU 限速到四分之一，回放开 4 倍速。在 macOS 上可设置 `CHROMIUM_ANGLE=metal`。要覆盖首辆车出厂和第一轮交火，可用 `START=3 SPEED=4 SLOW=4 MODES=auto WARM=100 MS=17900 node tests/frame-times.cjs 你的回放.html`。

[观战统计](web/cast/records.js) 按模拟器的逐步结算记录计数。最近的回放帧保留独立的历史位置，向前缓冲镜头不会提前显示战损。观战数据独立于 Agent 观察接口。更换模型或调整图鉴顺序后，在同一浏览器环境执行 `npm run portraits` 更新三套队色的实机缩略图，再运行 `npm run build`。

### 经典规则的策略对照测试

[对照脚本](tests/scrimmage.mjs) 使用同一个 Wasm 内核。第一组只关闭对手的战术决策，保留相同的生产、侦察、分兵和进攻目标选择。第二组载入改动前的策略。只加载可信的本地模块。

```sh
node tests/scrimmage.mjs --macro-only
reference_dir=$(mktemp -d)
git show 789bff1:agents/policy.js > "$reference_dir/previous.mjs"
node tests/scrimmage.mjs "$reference_dir/previous.mjs"
```

每组交叉匹配两种风格并换边，从双方各自首次尝试发出进攻指令起，同样暂停提交 `push` 指令 0 至 8 秒，共 72 局。第 0 组保留原始开局。所有对局使用同一张地图，结果用于回归检查，不能推算其他地图或对手上的胜率。

- `critical` 每个步枪兵或野牛坦克只记首次在决策时受损且剩余耐久不高于三分之一的情况。`survived` 统计 3 秒后仍存活且未失能的单位。缺少完整后续观察的样本不计入。
- `moving` 按秒统计持有移动、推进或集火命令的作战单位。`stalled` 估算其中前方有近距离友军、距目标超过 1.2 格、移动不足半格且未开火的样本，排除冷却、架设和失能状态。`longest` 是连续符合条件的最长秒数。地形也可能造成这样的停顿。

当前版本包括三种文明、两张双人地图、一张三人地图、分散采矿和每方 16 项单级研究。浏览器运行确定性的内置策略，外部 Agent 通过命令行参赛。联网直播和第三方模型服务尚未接入。
