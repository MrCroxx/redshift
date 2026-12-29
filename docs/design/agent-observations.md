# Agent 图鉴与战力估算

运行 `npm run --silent catalog` 或 `node arena.mjs --catalog` 可获得一行 JSON，无需启动对局。要替换内置控制器，见 [JSONL 协议](../../README.md#标准输入输出协议)。

## 开局资金和科技

`rules.version` 为 4。下面的字段同时用于首轮观察和离线图鉴。

- `roster[faction][kind]` 提供名称 `name`、简短职责 `role`、说明 `description`、机器可读的 `roles` 与 `commands`。控制器用 `kind` 和 `faction` 识别型号。显示名会调整，指令仍用原来的标识。
- `rules.branches[faction]` 给出本族的侦察机 `eye`、截击机 `interceptor`、对地重型机 `bomber`、空军生产设施 `airfield`、区域防空 `battery`、侦察设施 `survey`、后勤设施 `support` 和重装备设施 `arsenal`。各族的训练建筑、指令与前置条件都可从 `production` 查到。
- `projects[tech].byFaction[faction]` 指向研究建筑，`notesByFaction[faction]` 提供名称和效果。若有 `requiresAny`，需先完成其中至少一项。`rules.research.serial` 表示同一方的研究互斥。两条训练队列和一项研究可以同步推进。
- 用 `rules.industry[faction]` 查专属设施 `site`、先解锁的 `line` 与最终型号 `apex`。单位 `production.requires` 和 `production.requiresTech` 分别表示下单时需要的完工建筑和已完成研究。研究建筑列出 `projects`，价格与时长见顶层同名表。研究期间观察己方 `project` 与 `study`。
- `mining` 提供基础精材间隔 `passivePrecisionInterval`、富矿交付奖励 `precisionPerRichLoad`、近距奖励 `localPrecisionBonus`、半径 `localRadius` 与分选后的开采时长 `sortedCut`。己方满载富矿的工人会携带 `cutSite`，改变目的地不会改变矿石来源。
- 用 `{"op":"expedite","id":9}` 让己方完工车间的第一单赶工。实际编号查 `own`。可与 `train` 同轮按顺序发出。代价见 `rules.expedite.precision`，每步额外工作量见 `extraWork`，`left` 仍按工作量计。只能用于剩余工期至少两步且未堵门的队首订单。成功后该订单带 `expedited` 标记，交付或取消后清除。取消不退赶工费。

## 判断对手在做什么

`contacts` 是区域报告。同一时间、渠道和区块的多个目标可能只产生一条记录。`quality` 表示能辨别什么，`band` 是辨别结果。先按渠道理解含义，再看类别。比如 `wake` 的 `air` 只说明有飞行器经过，不能区分诱饵与截击机。

| `quality` | `band` | 含义 |
| --- | --- | --- |
| `presence` | `null` | 有动静，或类别受干扰 |
| `size` | `light / heavy` | 信号轻重，不能换算成数量 |
| `layer` | `ground / air / mixed` | 过滤干扰后仅能区分空地 |
| `class` | `foot / vehicle / air / mixed` | 主动扫描给出的粗分类 |
| `signature` | `flight / assembly / base / research / structure` | `spectrum` 识别空军或地面生产，`echo` 识别建筑用途 |
| `signature` | `mining / foundation / air` | `work` 观察采矿或施工，`wake` 观察飞行轨迹 |

同一区块的作业或建筑类别不一致时可能合并为 `mixed`。精确类别的扫描使用 2 × 2 格，其他信号使用 4 × 4 格。旧信号的搜索半径随时间增大。目视可见的对象走 `enemies`，不会额外产生一条当前匿名信号。

每次决策用 `outlook` 读取[当前战术情报](scouting.md)。这是用本方观察与历史构造的判断，可能过期或落空。`side === null` 表示归属未知。`level` 由低到高为 `clue`、`likely`、`observed`。`since` 是连续观察的起点，`at` 是最近一次取样，`until` 是过期步数。失去目视后，旧位置仅供搜索。集火始终需要 `enemies` 中的有效目标。

```js
// 用首包保存的 roster 与 rules 读当前观察。施工点仍须由自己的选址策略决定。
function airCover(view, roster, rules) {
  const report = view.outlook.find(r =>
    r.type === 'flight' && r.side != null && r.level !== 'clue' && r.until > view.tick
  );
  if (!report) return;
  const kind = rules.branches[view.faction].battery;
  const { price, rare, production } = roster[view.faction][kind];
  return { kind, production, report, affordable: view.materials >= price && view.precision >= rare };
}
```

## 读懂一场交战

三族规则的第 0 步提供 `roster`、`rules`、`projects`、`mining` 和 `sensors`，内容和离线图鉴相同。缓存首包，之后按 `roster[u.faction][u.kind]` 查询。同一个 `kind` 在不同阵营可能有不同的武器。每秒 10 步，每 10 步提交指令。时间用步，距离用格，移速用格每秒。

| 要判断的问题 | 读取字段 |
| --- | --- |
| 能否增援 | `speed`、`radius`、`layer`、`mobileFire`、`range` 和可选的 `minRange`，再看己方 `cd`、`deploy`、`silent` 和实际位置 |
| 能打谁 | `targets`、`damage`、`cycle`、`pen`、`armour`。弹幕防空车另有 `antiAir`，人类和寄居种的重火力另有 `siegeWeapon` |
| 特化伤害 | `vsBuilding`、`vsSupport` 与 `bonusTargets`，或 `secondary` 中的 `mode`、`range`、`damage` |
| 能发现什么 | `sight` 是目视。条目中的 `sensors` 列出移动回波、听音、地振、主动扫描、干扰或方位观测能力。全局 `sensors.acoustics` 描述传播与声纹 |
| 能否生产 | `production.by` 给出执行单位，`production.op` 给出指令，`production.requires` 是前置建筑。`price`、`rare`、`time` 分别是材料、精材和工期 |
| 能下什么命令 | `commands` 列出支持的动作。实际可用性取决于形态、施工进度、冷却、资源和视野。拒绝原因见下一轮 `feedback` |

## 队列与出口

- `rules.flightDeck` 描述独立空军队列。`exit.direction === 'vertical'` 表示从设施上方升空。只剩空军设施时不能阻止重建倒计时。地面车间仍负责部分早期飞行器，请按 `production.by` 下单。
- 己方基地和车间的 `face` 是固定出口方向，以弧度表示。方向向量为 `(cos(face), sin(face))`。首包名册的 `exit.offsets` 沿垂直方向 `(sin(face), -cos(face))` 给出门的位置。保持门前畅通，出口被堵时先移走友军或清除封锁。
- 观察 `queue`、`left`、`progress` 和 `blocked` 可区分生产中、已完成但堵门及已交付。用 `own` 中新增的单位确认出厂。敌方的队列和生产进度不公开。
- 人类的 `recovery` 给出可抢修车辆的代价、距离与恢复比例。寄居种的 `incubation` 给出第二腔的速率和上限，实况 `brood.right` 表示当前出壳口，`brood.work` 和 `brood.progress` 是下一单已完成的步数和比例。阵列装配厂的 `couplers` 给出停靠规则。采集机的 `link` 是申请目标，`sources[0]` 与其相同才代表已接入。
- `coating` 说明黏液能让地面机动单位减速，并暂停其为队友提供的测距方位。被命中的观察点仍有目视。不要把黏液当作致盲效果。

## 只比较已知兵力

每轮 `strength.own` 提供己方统计。`strength.visible` 只列出本轮有目视目标的敌方队伍，按 `team` 区分。双方都分机动火力 `army` 和固定防御 `defence`。每组给出可战数量 `units`、剩余耐久合计 `hp`、对装甲 2 地面目标的参考秒伤 `groundDps`、对无甲空中目标的参考秒伤 `airDps` 和对装甲 3 建筑的参考秒伤 `buildingDps`。参考装甲在 `rules.reference` 中公开。

- 三种秒伤共用射击机会，不能相加。参考值按单目标计算，排除跳弧、溅射和友伤。己方按当前科技和形态计算，敌方只用公开基础参数。
- 例如人类步枪兵对地面参考目标每秒约 11.67 点，对基地每秒只有 5 点。可用目标建筑的剩余耐久除以能及时到场的对建筑秒伤，估计理想拆除时间。实际还要留出走位、重新瞄准和守方拦截时间。
- 己方空壳、失能、施工、改装和静默等无法开火的单位不计入火力。敌方只按目视公开的状态计算。未看到敌军时，敌军总兵力未知。
- 矿车和辅助单位也会出现在 `enemies`，所以目视目标数和目视战斗单位数可能不同。`contacts` 中没有可集火的 ID，不能用回波数计算兵力。

## JavaScript 示例

[估算器](../../agents/assessment.js) 与内置 AI 共用，只需要本方协议数据。每支队伍每场比赛创建一个实例，按时间顺序每轮传入一份观察，再查询任意多个地点。在仓库根目录的控制器中可以这样比较各个据点。

```js
import { createAssessment } from './agents/assessment.js';

let assess;
function compareApproaches(packet) {
  assess ??= createAssessment(packet);
  const field = assess(packet);
  return field.sites.map((site) => ({
    id: site.id,
    soon: field.estimate(site, { within: 3 }),
    reinforced: field.estimate(site, { within: 9 }),
    lastSeen: field.checkedAt(site),
    reports: field.reports.filter((r) => r.asset.id === site.id),
  }));
}
```

`estimate(point)` 默认看 7 秒。传入 `{ against: 2 }` 可单独估算 2 号队伍，传入 `{ units: field.view.own.filter(...) }` 可以只评估一支分队。`ready` 表示能及时参战的己方数量，`seen` 表示当前目视且能参战的敌人数。`ours` 与 `theirs` 是相对战力，按射程、穿透、对手组合、耐久、冷却、遮挡、预计到达时间及高地修正。绕行时间是近似值，分数不能解读为胜率。三方混战默认合计所有已知敌手的威胁。

- 如果 3 秒内处于劣势、9 秒内占优，可以先撤矿车，让友军在路口会合。
- `known` 保存目视记录。移动目标最多记忆 12 秒，建筑 90 秒，旧记录降低权重。重新看到空格就清除，淘汰的队伍也会被移除。
- `checkedAt(p)` 返回最近目视该格的步数，未侦察过返回 -1。`reports` 按区块合并新信号，保留附近据点和疑似诱饵提示。可让轻型侦察单位前去核实。
- 估算器不会下令。其他语言的控制器可以直接读取首包图鉴和每轮的 `strength`。内置 AI 的实现见 [战线选择](../../agents/expedition.js) 和 [编队及生产](../../agents/manoeuvre.js)。

## 在回放里验证

`createPolicy(style, { onDecision })` 可接收每轮规划结果。策略改变或距上次记录达 10 秒时，内置 Agent 尝试在一条普通命令上附加 `decision`。说明可省略，模拟器只执行原命令。观战端从获准的命令中读取[有限的字段](../../decisions.js)，只接受约定的模式、理由、合法坐标和数值。

「编成」显示下令时刻、集结目标、局部战力、守备人数和优先补充的兵种。点击战线或侦察坐标可移镜头。记录超过 15 秒便隐藏。单方视角看不到对手的估算和计划。「出兵判断」片段优先选择实际目视敌军的迎战或重整时刻，自动切到当事方并暂停。离线文件仍含完整指令记录，不能用作对战中的保密通道。
