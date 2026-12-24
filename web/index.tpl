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
.score,#clock,nav,.panel{background:#0c0f15de;box-shadow:0 2px 15px #07090d30;border:1px solid #dcecff24}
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
nav{border-radius:5px;padding:3px}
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
#intel{position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none}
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
</style>
<div><main>
<canvas id="field"></canvas><canvas id="intel" hidden></canvas>
<header>
<div class="score" id="left"><span class="club"></span><span class="info"></span><i></i></div>
<div id="clock"><time>00:00</time><small>AGENT VS AGENT</small></div>
<div class="score" id="right"><span class="club"></span><span class="info"></span><i></i></div>
</header>
<section id="eyes" aria-label="情报视角"><button data-team="0">橙方情报</button><button data-team="-1" class="on">全知</button><button data-team="1">蓝方情报</button></section>
<div id="review" hidden><button data-tick="80">08s　监听</button><button data-tick="90">09s　扫描</button><button data-tick="110">11s　目视</button></div>
<div id="brief" hidden></div>
<footer>
<div id="place"><small>REDSHIFT　/　06</small>第六泵站</div>
<nav><button id="pause" title="暂停或继续">Ⅱ</button><button id="speed">1×</button><button id="auto" class="on">自动镜头</button><button id="close" title="拉近镜头，跟随当前交火">特写</button><button id="wide">全图</button><button id="moments">关键帧</button><button id="again">回放</button><button id="full">全屏</button></nav>
<canvas id="map" width="240" height="150"></canvas>
</footer>
<div id="result" class="panel" hidden><span></span><button id="restart">重新观看</button></div>
<aside id="loading"><b>REDSHIFT</b><span>正在载入对局…</span><small>如果预览无法播放，请保存 HTML 文件，用支持 WebGL 2 的桌面浏览器打开。</small></aside>
</main></div>
<script type="application/json" id="record">null</script>
<script type="application/octet-stream" id="core">__WASM__</script>
<script>__GAME__</script></html>
