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
</style>
<div><main>
<canvas id="field"></canvas><canvas id="intel" hidden></canvas><canvas id="orders" hidden></canvas>
<header>
<div class="score" id="left"><span class="club"></span><span class="info"></span><i></i></div>
<div id="clock"><time>00:00</time><small>AGENT VS AGENT</small></div>
<div class="score" id="right"><span class="club"></span><span class="info"></span><i></i></div>
</header>
<section id="eyes" aria-label="情报视角"><button data-team="0">橙方情报</button><button data-team="-1" class="on">全知</button><button data-team="1">蓝方情报</button></section>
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
<aside id="loading"><b>REDSHIFT</b><span>正在载入对局…</span><small>如果预览无法播放，请保存 HTML 文件，用支持 WebGL 2 的桌面浏览器打开。</small></aside>
</main></div>
<script type="application/json" id="record">null</script>
<script type="application/octet-stream" id="core">__WASM__</script>
<script>__GAME__</script></html>
