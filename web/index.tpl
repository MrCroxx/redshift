<!doctype html>
<html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>REDSHIFT · 第六泵站</title>
<style>
__CAST_CSS__
#guide{width:min(1050px,96vw);height:min(664px,93dvh);padding:0;max-width:none;max-height:none;color:#e5e6e8;border:1px solid #939ca44f;border-radius:7px;background:#14181e;box-shadow:0 35px 120px #000a}
#guide::backdrop{background:#03060bb8;backdrop-filter:blur(6px)}
#guide article{display:flex;flex-direction:column;height:100%}
#guide-top{display:flex;justify-content:space-between;align-items:center;padding:12px 17px;border-bottom:1px solid #858e9b34}
#guide-top strong{font-size:14px;letter-spacing:.13em}
#guide-top button,#catalog button{letter-spacing:.04em}
#guide [aria-pressed=true]{background:#ca935325;color:#ffd598}
#guide-exit{font:23px/1 monospace;color:#c5c9d2}
#guide-grid{flex:1;min-height:0;display:grid;grid-template-columns:130px 1fr 274px}
#catalog{display:flex;flex-direction:column;gap:3px;padding:14px 11px;overflow:auto;background:#0e1117}
#catalog button{padding:11px 12px;text-align:left;white-space:nowrap}
#turntable{min-height:0;min-width:0;position:relative;background:radial-gradient(ellipse at 45% 37%,#474649,#282932 54%,#16171c)}
#turntable:before{content:"";position:absolute;inset:0;opacity:.12;background-image:linear-gradient(#a2acbd4d 1px,transparent 1px),linear-gradient(90deg,#a2acbd4d 1px,transparent 1px);background-size:44px 44px;pointer-events:none}
#specimen{display:block;width:100%;height:100%;position:relative;cursor:grab;touch-action:none}
#specimen:active{cursor:grabbing}
#turntable>span{position:absolute;bottom:18px;left:18px;font-size:11px;color:#c0c3c9}
#turntable-reset{position:absolute;right:12px;bottom:10px;font-size:11px}
#specs{padding:25px 20px;min-height:0;overflow:auto;color:#ced0d2}
#model-code{font:12px monospace;letter-spacing:.12em;color:#b4a895}
#model-title{font-size:29px;font-weight:650;letter-spacing:.04em;color:#f9f3ea;margin:12px 0}
#model-copy{line-height:1.85;font-size:13px;margin:16px 0}
#model-source{padding:10px 0;font:11.5px/1.7 system-ui;border-block:1px solid #858e9b43;color:#eec893}
#model-stats{display:grid;grid-template-columns:repeat(2,1fr);gap:13px}
#model-stats dt{font-size:11px;color:#959eae}
#model-stats dd{margin:4px 0 0;font:17px monospace;color:#f0eff2}
#specs small{font-size:11px;color:#959eae}
@media(max-width:860px){
 #guide-grid{grid-template-columns:1fr 213px;grid-template-rows:auto 1fr}
 #catalog{grid-column:1/-1;flex-direction:row;padding:6px}
 #catalog button{padding:7px 9px}
 #specs{padding:14px}
 #model-title{font-size:23px}
 #model-copy{font-size:12px}
}
@media(max-width:625px) and (orientation:portrait){
 #guide-grid{grid-template-columns:1fr;grid-template-rows:auto 46% 1fr}
 #guide-top{padding:7px}
 #guide-top strong{font-size:12px}
 #specs{padding:12px 17px}
 #model-title{font-size:20px;margin:3px 0}
 #model-copy{margin:5px 0 9px}
 #model-stats{grid-template-columns:repeat(4,1fr)}
 #model-code{float:right;margin-top:6px}
}
@media(max-height:510px){#guide-top{padding:3px 8px}#catalog{padding:2px}#catalog button{padding:6px}#turntable span{display:none}}
.inspectable,.inspectable #field{cursor:crosshair}
#layer-note small{display:block;margin-top:4px;color:#b8c8e4;font-size:10px}
#signal-sample{display:block;color:#ffe0aa;background:#253143;border:1px solid #62748a75;cursor:pointer;border-radius:4px;font:600 11px system-ui;width:100%;padding:4px 7px;margin:5px 0 8px}
</style>
<div><main>
<canvas id="field"></canvas><canvas id="intel" hidden></canvas><canvas id="analysis" hidden></canvas><canvas id="orders" hidden></canvas><canvas id="marks" hidden></canvas>
<header>
  <div class="score" id="left"></div>
  <div id="clock"><small>AGENT LIVE</small><time>00:00</time></div>
  <div class="score" id="right"></div>
</header>
<div id="deck">
  <div id="map-name"><select id="matches" aria-label="选择对阵与战场"></select><div id="place"><small>REDSHIFT　/　06</small>第六泵站</div></div>
  <section id="eyes" aria-label="情报视角">
    <button data-team="0" title="橙方情报（Z）">橙方<span>情报</span></button>
    <button data-team="-1" class="on" title="全知视角（X）">全知</button>
    <button data-team="1" title="蓝方情报（C）">蓝方<span>情报</span></button>
  </section>
  <section id="panels" aria-label="双方对比">
    <div id="boards"></div>
    <button id="report-open" title="查看战报（B）">战报</button>
  </section>
  <section id="tools" aria-label="观战工具">
    <button id="layers-toggle" aria-expanded="false" aria-controls="layers">图层 ▾</button><button id="guide-open" hidden>图鉴</button>
    <button id="bars" title="切换血条（V）" aria-label="血条"></button>
    <button id="cinema" title="纯净画面（H）" aria-label="纯净画面"></button>
    <button id="help-open" title="操作帮助（?）" aria-label="操作帮助">?</button>
  </section>
</div>
<section id="rails" aria-label="场边信息"><div id="rail-switch"></div><div id="rail0" class="rail side-0"></div><div id="rail1" class="rail side-1"></div></section>
<div id="feed" aria-label="近期动态"></div>
<div id="choice" hidden></div>
<div id="camera-mode" hidden><span></span><button id="north" title="复位朝向（N）"><i>↑</i> 北</button><div id="pins" aria-label="保存机位"></div><button id="return-auto">自动跟拍</button></div>
<button id="show-ui" hidden>显示界面 · H</button>
<div id="toast" role="status" hidden></div>
<section id="help" hidden aria-label="操作帮助">
  <b>自由浏览</b>
  <dl>
    <dt>拖动画面 / WASD</dt><dd>移动 · Shift 加速</dd>
    <dt>滚轮 / 双指捏合</dt><dd>以指针为中心缩放</dd>
    <dt>右键拖动 / 双指旋转</dt><dd>环绕 · 俯仰</dd>
    <dt>Q / E　·　N</dt><dd>旋转 · 朝向复位</dd>
    <dt>点选 / 双击 / F</dt><dd>查单位和矿脉 · 跟随</dd>
    <dt>选中后按 R</dt><dd>单体目视 · 点射程看对地火力</dd>
    <dt>点击或拖动小地图</dt><dd>快速定位</dd>
    <dt>5 / 6 / 7</dt><dd>保存或返回机位</dd>
    <dt>Shift + 5 / 6 / 7</dt><dd>覆盖机位</dd>
    <dt>Esc</dt><dd>取消选择 · 回到自动</dd>
  </dl>
  <b>观战与复盘</b>
  <dl>
    <dt>1 – 4　·　B</dt><dd>切换面板 · 战报</dd>
    <dt>Z / X / C</dt><dd>橙方 · 全知 · 蓝方</dd>
    <dt>空格　·　← / →</dt><dd>暂停 · 逐帧</dd>
    <dt>Shift + ← / →</dt><dd>前后 1 秒</dd>
    <dt>V　·　H</dt><dd>血条 · 纯净画面</dd>
  </dl>
</section>
<section id="layers" hidden>
<label id="render-menu">画质<select id="quality" aria-label="回放画质">
  <option value="auto">自适应</option><option value="smooth">流畅</option><option value="high">高清</option>
</select></label>
<button id="plain">原始画面</button>
<button id="relief">高地与岩壁</button>
<button id="reception">探测覆盖</button>
<button id="links">观测与生产连线</button>
<button id="sound" hidden>听音追踪</button>
<button id="tremor" hidden>地振追踪</button>
<button id="ridge" hidden>地形助攻</button>
<button id="cross" hidden>交叉观测</button>
<button id="transfer" hidden>离壳接管</button>
</section>
<div id="layer-note" hidden></div>
<div id="review" hidden><button data-report="trace" data-label="侦获"></button><button data-report="scan" data-label="扫描"></button><button data-report="sight" data-label="目视"></button></div>
<div id="brief" hidden></div>
<div id="subject" hidden></div>
<footer>
  <div id="terrain-map"><canvas id="map" width="240" height="150" title="点击或拖动定位 · 滚轮缩放" aria-label="战场小地图"></canvas></div>
  <div id="transport">
    <div id="cuts">
      <button id="backmark" hidden></button>
      <button id="moments">关键帧</button><button id="crossfire" hidden>三方交火</button><button id="expansion" hidden>开分矿</button>
      <button id="tactics" title="半速查看受击撤退和队友让位" hidden>看配合</button>
      <button id="mining" title="跟拍采矿车切削、装载和交付">采矿</button>
      <button id="damage" title="慢放直射车失能和解体" hidden>看战损</button>
      <button id="repair" title="跟拍工程车抢修" hidden>抢修</button>
    </div>
    <section id="controls" aria-label="播放控制">
      <div id="timeline">
        <output id="stamp" for="progress"></output>
        <div id="scrub"><canvas id="pulse-track"></canvas><div id="peek" hidden></div>
          <input id="progress" type="range" min="0" step="1" value="0" aria-label="对局时间" title="拖动后暂停，左右键逐步查看">
        </div><span id="duration"></span>
      </div>
      <nav>
        <button id="again" title="从头观看">回放</button>
        <button id="pause" title="暂停或继续（空格）" aria-label="暂停或继续">Ⅱ</button>
        <button id="speed" title="调整播放速度">1×</button>
        <span class="divide"></span>
        <button id="auto" class="on">自动<span>镜头</span></button>
        <button id="free" title="拖动平移，滚轮缩放，右键旋转">自由<span>浏览</span></button>
        <button id="close" title="拉近镜头，跟随当前交火">特写</button>
        <button id="wide">全图</button>
        <span class="divide"></span>
        <button id="full">全屏</button>
      </nav>
    </section>
  </div>
</footer>
<div id="result" hidden>
  <small>本局结束</small><span></span><div id="end-stats"></div>
  <button id="result-report">本局战报</button><button id="restart">重新观看</button>
  <button id="dismiss-result" aria-label="浏览终局">×</button>
</div>
<dialog id="report" aria-label="对局战报">
  <article>
    <div class="report-top"><strong>对局战报</strong><small id="report-state"></small><button id="report-close" title="返回观战（Esc）" aria-label="返回观战">×</button></div>
    <div id="summary"></div>
    <div id="report-body">
      <section id="trends">
        <div id="graph-tabs"></div>
        <div id="graph-note"></div>
        <div id="readout"></div>
        <canvas id="curve" title="移动查看数值，点击回到现场"></canvas>
        <div id="graph-tools">
          <input id="graph-range" type="range" min="0" value="0" step="1" aria-label="选择战报时刻">
          <button id="graph-seek"></button>
        </div>
      </section>
      <section id="incidents">
        <div id="event-tabs"></div><div id="chronicle"></div>
      </section>
    </div>
  </article>
</dialog>
<dialog id="guide" aria-label="三族作战图鉴"><article>
<div id="guide-top"><strong>作战图鉴</strong><div id="races"></div><button id="guide-exit" aria-label="返回观战">×</button></div>
<div id="guide-grid">
<div id="catalog"></div>
<div id="turntable"><canvas id="specimen"></canvas><span>拖动旋转 · 滚轮缩放</span><button id="turntable-reset">自动旋转</button></div>
<section id="specs"><div id="model-code"></div><h2 id="model-title"></h2><p id="model-copy"></p><div id="model-source"></div><dl id="model-stats"></dl><small>距离单位为格，移速单位为格 / 秒</small></section>
</div></article></dialog>
<aside id="loading"><b>REDSHIFT</b><span>正在载入对局…</span><small>如果预览无法播放，请保存 HTML 文件，用支持 WebGL 2 的桌面浏览器打开。</small></aside>
</main></div>
<script type="application/json" id="record">null</script>
<script type="application/octet-stream" id="core">__WASM__</script>
<script>__GAME__</script></html>
