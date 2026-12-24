<!doctype html>
<html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>REDSHIFT · 第六泵站</title>
<style>
*{box-sizing:border-box}
body{margin:0;font:13px system-ui,sans-serif;color:#f2f4f6}
main{position:relative;height:clamp(480px,66vw,900px);overflow:hidden;isolation:isolate;user-select:none}
#field,main:after{position:absolute;inset:0;width:100%;height:100%;z-index:-1}
main:after{content:"";background:linear-gradient(#090b11aa,transparent 20%,transparent 77%,#06090df0),radial-gradient(ellipse at center,transparent 60%,#11141b42);pointer-events:none}
header,footer,nav,.score,.club{display:flex;align-items:center}
header{justify-content:center;padding:15px 8px;gap:2px;font-variant-numeric:tabular-nums}
.score,#clock,#controls,.panel{background:#0c0f15de;box-shadow:0 2px 15px #07090d30;border:1px solid #dcecff24}
.score{position:relative;width:min(31%,245px);height:48px;justify-content:space-between;padding:0 13px;gap:6px;--team:#ff693b}
#right{flex-direction:row-reverse;--team:#54c1f3}
.score i{position:absolute;bottom:0;height:3px;background:var(--team);width:100%}
#left i{left:0}#right i{right:0}
.club{gap:9px;font-weight:700;font-size:15px;letter-spacing:.03em}
.club:before{content:"";width:16px;height:14px;background:var(--team);clip-path:polygon(0 100%,36% 0,100% 0,88% 32%,52% 32%,45% 52%,80% 52%,70% 79%,33% 79%,26% 100%)}
#right .club{flex-direction:row-reverse}
#right .club:before{clip-path:polygon(0 0,31% 0,50% 52%,69% 0,100% 0,63% 100%,37% 100%)}
.info{font:12px monospace;color:#cbd1d9;white-space:nowrap}
#clock{height:48px;display:grid;place-content:center;text-align:center;width:101px;font:700 18px monospace;letter-spacing:1px}
#clock small{font:600 9px system-ui;color:#b8c7d7;letter-spacing:.13em}
footer{position:absolute;bottom:15px;left:18px;right:18px;justify-content:space-between;gap:8px}
#controls{border-radius:5px;padding:3px;min-width:0}
nav{justify-content:center;white-space:nowrap}
#timeline{display:flex;align-items:center;padding:3px 10px 0;gap:10px;color:#becad8;font:10px monospace}
#progress{height:18px;min-width:0;flex:1;background:none;cursor:pointer;appearance:none;margin:0;touch-action:none}
#progress::-webkit-slider-runnable-track{height:3px;background:linear-gradient(to right,#ecb373 var(--position),#445063 var(--position));border-radius:2px}
#progress::-moz-range-track{height:3px;background:#445063;border-radius:2px}
#progress::-moz-range-progress{height:3px;background:#ecb373}
#progress::-webkit-slider-thumb{appearance:none;background:#ffefd3;box-shadow:0 0 7px #ffb46c66;border-radius:50%;margin-top:-3px;width:9px;height:9px}
#progress::-moz-range-thumb{background:#ffefd3;border:none;width:9px;height:9px}
#mining.on{color:#b9ffef;background:#30665980}
#damage.on,#repair.on,#tactics.on{color:#ffdaae;background:#b85a263b}
#subject{position:absolute;top:116px;left:50%;transform:translateX(-50%);font:600 12px system-ui;letter-spacing:.1em;color:#ffddaa;text-shadow:0 1px 5px black;background:#0c1019c9;padding:6px 13px;border-radius:3px;white-space:nowrap}
button{background:none;color:#e2e7ec;border:0;padding:8px 11px;cursor:pointer;font:500 12px system-ui;border-radius:3px}
button:hover,button.on{background:#ffffff20;color:white}
#speed,#pause{min-width:40px;font-family:monospace}
#map{border:1px solid #cad9eb52;width:134px;height:84px;background:#070a0fb0}
#place{font-weight:600;letter-spacing:.13em;text-shadow:0 2px 5px #0a0c0f}
#place small{display:block;color:#bac2ca;font:10px monospace;letter-spacing:.15em;margin-bottom:3px}
#result{position:absolute;top:42%;left:50%;transform:translate(-50%,-50%);font-size:20px;font-weight:700;padding:18px 32px;text-align:center}
#result button{display:block;margin:10px auto 0;background:#ffffff21}
#loading{position:absolute;inset:0;z-index:2;display:grid;align-content:center;text-align:center;gap:13px;background:radial-gradient(ellipse at center,#222631,#090a0e);padding:24px;line-height:1.6}
#loading b{letter-spacing:.28em;font-size:24px}
#loading small{color:#afb6c4}
[hidden]{display:none!important}
@media(max-width:760px){.info{font-size:10px}.score{padding:0 8px;height:41px;width:36%}.club{font-size:13px;gap:5px}#clock{height:41px;font-size:16px}#map{width:95px;height:60px}button{padding:7px 8px}footer{left:10px;right:10px}}
@media(max-width:610px){#place,.info{display:none}.score{justify-content:center}.club{font-size:12px}#map{position:absolute;bottom:49px;left:0}footer{justify-content:center}#clock{width:73px}button{padding:6px 7px}}
#intel,#orders{position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none}
#eyes{display:flex;gap:2px;position:absolute;top:70px;left:50%;transform:translateX(-50%);padding:3px;white-space:nowrap;background:#0b101ae0;border:1px solid #b7cbe137;border-radius:5px}
#eyes button{font-size:12px;padding:5px 12px;color:#caced6}
#eyes button.on{color:white;background:#5562747a}
#eyes button[data-team="0"].on{background:#a04125}
#eyes button[data-team="1"].on{background:#196888}
#brief{position:absolute;bottom:74px;left:50%;transform:translateX(-50%);padding:6px 11px;color:#ffe1ac;font-size:12px;max-width:70%;text-align:center;background:#0b101cda;border:1px solid #ffdfae45;border-radius:4px}
@media(max-width:760px){#eyes{top:61px}#brief{bottom:62px;max-width:62%;width:max-content}}
@media(max-width:610px){#eyes button{padding:4px 9px}#brief{left:auto;right:9px;transform:none}#clock small{font-size:7px}}
#review{display:flex;position:absolute;top:112px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#07101be0;border:1px solid #b2d3f339;border-radius:4px}
#review button{font:500 12px system-ui;color:#efd5a7;padding:6px 11px}
#review button.on{background:#edbc7329;color:white}
@media(max-width:760px){#review{top:99px}}
@media(max-width:610px){#full{display:none}#review{top:96px}}
@media(max-width:350px){nav button{padding:7px 4px;white-space:nowrap}#speed,#pause{min-width:31px}}
@media(max-width:850px){nav button{padding:7px 6px}#subject{top:102px}}
@media(max-width:700px){#place{display:none}}
@media(max-width:610px){#map{bottom:70px}#brief{bottom:92px}nav button{padding:7px 5px;font-size:11px}#pause,#speed{min-width:31px}#subject{top:94px}}
@media(max-width:365px){nav button{padding:7px 3px}}
@media(max-width:1000px){#place{display:none}nav button{padding:7px 8px}}
@media(max-width:850px){#map{position:absolute;left:0;bottom:72px}footer{justify-content:center}}
@media(max-width:690px){nav{flex-wrap:wrap}nav button{padding:7px 5px}}
@media(max-width:570px){#map{bottom:104px}#brief{bottom:117px}#controls{max-width:100%}nav button{padding:6px}}
@media(min-width:510px) and (max-height:580px){
  header{padding-top:6px}
  #eyes{top:60px;left:auto;right:12px;transform:none}
  #subject{top:62px;left:12px;transform:none;padding:5px 9px;font-size:11px;letter-spacing:.04em}
}
#matches,#tools,#layers{position:absolute;background:#0d121bdf;border:1px solid #b0c3df36;color:#e5e7ea;border-radius:4px}
#matches{left:18px;top:22px;height:34px;padding:0 10px;font:500 12px system-ui;max-width:calc(50% - 325px);cursor:pointer}
#tools{right:18px;top:22px;padding:2px;display:flex}
#tools button{padding:6px 9px}
#layers{right:18px;top:65px;padding:4px;display:flex;flex-direction:column;min-width:134px;z-index:1}
#layers button{text-align:left}
#layers button small{float:right;color:#b6bdcb;font:10px monospace;margin:2px 0 0 12px}
#layers button.on,#tools button.on{color:#ffd297;background:#d4863738}
#layer-note{position:absolute;right:18px;bottom:115px;color:#f9e6c8;background:#0b111ad6;border-left:2px solid #f0bf78;padding:9px 13px;font-size:11px;max-width:232px;line-height:1.75}
#layer-note b{display:block;letter-spacing:.07em;color:#fff}
#analysis{position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none}
#brief{bottom:102px}
.score .club{white-space:nowrap;gap:6px}.score{width:min(32%,256px);padding:0 11px}.score .club em{font-size:10px;font-weight:500;letter-spacing:0;color:#acb4c2;font-style:normal}
@media(max-width:1110px){#matches,#tools{top:70px}#matches{max-width:calc(50% - 158px)}#layers{top:109px}#map{position:absolute;right:0;bottom:87px}footer{justify-content:center}#place{display:none}#layer-note{bottom:202px}}
@media(max-width:830px){.score .club em{display:none}}
@media(max-width:850px){#matches,#tools{top:61px}#tools{right:10px}#matches{left:10px;max-width:calc(50% - 139px)}#tools button{font-size:11px;padding:6px}#layers{top:100px;right:10px}.score .club{white-space:nowrap;gap:6px}.score{width:min(32%,256px);padding:0 11px}.score .club em{display:none}#map{right:auto;left:0;bottom:85px}#layer-note{bottom:140px;right:10px}#subject{top:104px}#brief{bottom:103px;max-width:62%}}
@media(max-width:700px){#matches{top:103px;max-width:calc(100% - 151px);height:29px}#eyes{top:63px;left:50%;right:auto;transform:translateX(-50%)}#tools{top:103px}#tools button{padding:4px 6px}#subject{top:140px;transform:translateX(-50%);left:50%;padding:5px 9px;max-width:98%;font-size:11px;letter-spacing:.01em}#layers{top:135px}#layer-note{bottom:167px;font-size:10px;width:190px}#brief{bottom:132px}#map{bottom:111px}}
@media(max-width:510px){#layer-note{bottom:182px;max-width:53%}#brief{bottom:124px;max-width:64%}#map{width:86px;height:54px}}
@media(max-height:570px) and (min-width:701px){#eyes{top:60px;left:50%;right:auto;transform:translateX(-50%)}#matches,#tools{top:59px}#subject{top:98px;left:50%;transform:translateX(-50%)}#layer-note{bottom:105px;max-width:177px}}
@media(max-width:760px){.score{width:36%;padding:0 7px}}
@media(max-width:690px){.info{display:none}.score{justify-content:center}}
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
<canvas id="field"></canvas><canvas id="intel" hidden></canvas><canvas id="analysis" hidden></canvas><canvas id="orders" hidden></canvas>
<header>
<div class="score" id="left"><span class="club"></span><span class="info"></span><i></i></div>
<div id="clock"><time>00:00</time><small>AGENT VS AGENT</small></div>
<div class="score" id="right"><span class="club"></span><span class="info"></span><i></i></div>
</header>
<section id="eyes" aria-label="情报视角"><button data-team="0">橙方情报</button><button data-team="-1" class="on">全知</button><button data-team="1">蓝方情报</button></section>
<select id="matches" aria-label="选择对阵与战场"></select>
<section id="tools" aria-label="观战工具" hidden><button id="layers-toggle" aria-expanded="false" aria-controls="layers">战场图层 ▾</button><button id="guide-open" hidden>图鉴</button></section>
<section id="layers" hidden>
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
<div id="review" hidden><button data-tick="80">08s　监听</button><button data-tick="90">09s　扫描</button><button data-tick="110">11s　目视</button></div>
<div id="brief" hidden></div>
<div id="subject" hidden></div>
<footer>
<div id="place"><small>REDSHIFT　/　06</small>第六泵站</div>
<section id="controls" aria-label="播放控制">
<div id="timeline" hidden><output id="stamp" for="progress"></output><input id="progress" type="range" min="0" step="1" value="0" aria-label="对局时间" title="拖动后暂停，左右键逐步查看"><span id="duration"></span></div>
<nav><button id="pause" title="暂停或继续（空格）" aria-label="暂停或继续">Ⅱ</button><button id="speed" title="调整播放速度">1×</button><button id="auto" class="on">自动镜头</button><button id="close" title="拉近镜头，跟随当前交火">特写</button><button id="wide">全图</button><button id="moments">关键帧</button><button id="tactics" title="半速查看受击撤退和队友让位" hidden>看配合</button><button id="mining" title="跟拍采矿车切削、装载和交付">采矿</button><button id="damage" title="慢放直射车失能和解体" hidden>看战损</button><button id="repair" title="跟拍工程车抢修" hidden>抢修</button><button id="again">回放</button><button id="full">全屏</button></nav>
</section>
<canvas id="map" width="240" height="150"></canvas>
</footer>
<div id="result" class="panel" hidden><span></span><button id="restart">重新观看</button></div>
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
