<!doctype html>
<html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Redshift · 自动对战</title>
<style>
__CAST_CSS__
</style>
<div><main>
<canvas id="field"></canvas><canvas id="intel" hidden></canvas><canvas id="analysis" hidden></canvas><canvas id="orders" hidden></canvas><canvas id="marks" hidden></canvas>
<header aria-label="战场概况">
  <div class="score" id="left"></div>
  <div class="score" id="right"></div>
</header>
<div id="deck">
  <div id="map-name">
    <svg id="brand" width="25" height="30" viewBox="0 0 36 40" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true">
      <path d="M2 29 18 1l16 28M2 36 18 8l16 28M9 36l9-16 9 16M16 36l2-4 2 4"/>
    </svg>
    <div id="identity"><b>REDSHIFT</b><select id="matches" aria-label="选择对阵与战场"></select><div id="place">第六泵站</div></div>
    <div id="clock"><small>LIVE</small><time>00:00</time></div>
  </div>
  <section id="panels" aria-label="场边数据">
    <div id="boards"></div>
  </section>
  <section id="tools" aria-label="观战工具">
    <button id="guide-open" title="作战图鉴" aria-label="图鉴" hidden>图鉴</button>
    <button id="report-open" title="战报（B）" aria-label="战报">战报</button>
    <i class="divide"></i>
    <button id="layers-toggle" title="战术图层和画质" aria-label="图层" aria-expanded="false" aria-controls="layers"></button>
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
    <dt>选中后按 R</dt><dd>单体目视 · 对地与对空射程</dd>
    <dt>点击或拖动小地图</dt><dd>快速定位</dd>
    <dt>5 / 6 / 7</dt><dd>保存或返回机位</dd>
    <dt>Shift + 5 / 6 / 7</dt><dd>覆盖机位</dd>
    <dt>Esc</dt><dd>取消选择 · 回到自动</dd>
  </dl>
  <b>观战与复盘</b>
  <dl>
    <dt>1 – 4　·　B</dt><dd>切换面板 · 战报</dd>
    <dt>Z / X / C</dt><dd>橙方 · 全知 · 蓝方</dd><dt class="third-tip">G</dt><dd class="third-tip">紫方情报</dd>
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
  <div id="terrain-map">
    <section id="eyes" aria-label="情报视角">
      <button data-team="-1" class="on" title="全知视角（X）">全知</button>
      <button data-team="0" class="side-0" title="橙方情报（Z）">橙方</button>
      <button data-team="1" class="side-1" title="蓝方情报（C）">蓝方</button>
    </section>
    <div id="map-frame"><canvas id="map" width="240" height="150" title="点击或拖动定位 · 滚轮缩放" aria-label="战场小地图"></canvas></div>
  </div>
  <div id="transport">
    <section id="controls" aria-label="播放控制">
      <div id="timeline">
        <div id="scrub"><canvas id="pulse-track"></canvas><div id="peek" hidden></div>
          <input id="progress" type="range" min="0" step="1" value="0" aria-label="对局时间" title="拖动后暂停，左右键逐步查看">
          <div id="cuts" aria-label="片段标记">
            <button id="moments">关键帧</button>
            <button id="decision" hidden>出兵判断</button>
            <button id="signature" hidden>探测信号</button>
            <button id="discovery" hidden>侦察发现</button>
            <button id="response" hidden>应对命令</button>
            <button id="airbattle" hidden>空中交火</button>
            <button id="mobilize" hidden>精材赶工</button>
            <button id="incursion" hidden>基地交火</button>
            <button id="research" hidden>首项研究完成</button>
            <button id="advanced" hidden>进阶兵种首击</button>
            <button id="crossfire" hidden>三方交火</button>
            <button id="construction" hidden>驻场装配</button>
            <button id="growth" hidden>基床生长</button>
            <button id="unfold" hidden>折叠架设</button>
            <button id="dispatch" hidden>装甲出厂</button>
            <button id="brood" hidden>双腔出壳</button>
            <button id="linkup" hidden>节点接入</button>
            <button id="expansion" hidden>开分矿</button>
            <button id="rebuild" hidden>基地重建</button>
            <button id="tactics" hidden>撤退与掩护</button>
            <button id="mining">采矿</button>
            <button id="damage" hidden>战车损毁</button>
            <button id="repair" hidden>战地抢修</button>
          </div>
        </div>
      </div>
      <nav aria-label="时间与镜头">
        <button id="again" title="从头观看" aria-label="从头观看"></button>
        <button id="pause" title="暂停（空格）" aria-label="暂停">Ⅱ</button>
        <button id="speed" title="调整播放速度">1×</button>
        <div id="counter"><output id="stamp" for="progress"></output><span id="duration"></span></div>
        <div id="chapters">
          <button id="chapters-open" aria-controls="chapter-list" aria-expanded="false" title="定位片段" aria-label="定位片段"><span>片段</span></button>
          <div id="chapter-list" hidden></div>
        </div>
        <button id="backmark" hidden></button>
        <span class="space"></span>
        <button id="auto" class="on">自动<span>镜头</span></button>
        <button id="free" title="拖动平移，滚轮缩放，右键旋转">自由<span>浏览</span></button>
        <button id="close" title="拉近镜头，跟随当前交火">特写</button>
        <button id="wide">全图</button>
        <i class="divide"></i>
        <button id="full" title="全屏" aria-label="全屏"></button>
      </nav>
    </section>
  </div>
</footer>
<div id="result" role="region" aria-label="终局" hidden>
  <small>本局结束　/　<output id="elapsed"></output></small><span></span><table id="end-stats">
    <thead><tr><th scope="col">阵营</th><th scope="col">兵力</th><th scope="col">战损</th><th scope="col">入库</th></tr></thead>
    <tbody></tbody>
  </table>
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
<div id="turntable">
  <canvas id="specimen"></canvas>
  <div id="turntable-dock">
    <div id="site-study" hidden>
    <output id="site-phase" for="site-progress"></output>
    <input id="site-progress" type="range" min="0" max="1000" step="1" value="0" aria-label="建造演示进度">
    <output id="site-ratio" for="site-progress"></output>
    <button id="site-play">暂停</button>
  </div>
  <div id="turntable-bar"><span>拖动旋转 · 滚轮缩放</span>
    <button id="turntable-line" aria-pressed="false" aria-controls="site-study" hidden>出兵演示</button>
    <button id="turntable-build" aria-pressed="false" aria-controls="site-study" hidden>建造演示</button>
    <button id="turntable-reset">自动旋转</button>
    </div>
  </div>
</div>
<section id="specs"><div id="model-code"></div><h2 id="model-title"></h2><p id="model-copy"></p><div id="model-source"></div><dl id="model-stats"></dl><small>距离单位为格，移速单位为格 / 秒</small><div id="model-tech"></div></section>
</div></article></dialog>
<aside id="loading"><b>REDSHIFT</b><span>正在载入对局…</span><small>如果预览无法播放，请保存 HTML 文件，用支持 WebGL 2 的桌面浏览器打开。</small></aside>
</main></div>
<script type="application/json" id="record">null</script>
<script type="application/octet-stream" id="core">__WASM__</script>
<script>__GAME__</script></html>
