<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>REDSHIFT · 登陆场</title>
<style>
*{box-sizing:border-box}
body{margin:0;font:13px system-ui;color:var(--foreground,CanvasText)}
main{max-width:1720px;margin:auto}
figure{position:relative;margin:0;overflow:hidden;isolation:isolate;border-radius:var(--radius,0)}
canvas{display:block;width:100%;height:clamp(360px,61vw,960px);touch-action:none;cursor:grab}
canvas:active{cursor:grabbing}
figure:after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 51% 48%,transparent 48%,#04091255),linear-gradient(0deg,#080b12b0,transparent 16%,transparent 89%,#0c121933)}
figcaption,aside{position:absolute;z-index:1;display:flex;align-items:center;color:#f1f3f4;pointer-events:none;text-shadow:1px 2px 5px #171923}
figcaption{top:4.2%;left:3.6%;font:700 11px system-ui;letter-spacing:.29em}
i{display:inline-block;width:5px;height:12px;transform:skewX(-28deg);background:#ff6027;margin-right:3px}
i+i{margin-right:10px}
aside{bottom:4%;left:3.6%;right:3.6%;justify-content:space-between;font:11px var(--font-mono,monospace);letter-spacing:.1em}
nav{display:flex;gap:5px;padding:12px 0;align-items:center;flex-wrap:wrap}
button{font:inherit;color:inherit;border:1px solid var(--border,#8885);border-radius:6px;background:transparent;padding:7px 9px;cursor:pointer}
button:hover{background:var(--secondary,#8882)}
button[aria-pressed=true]{color:var(--primary-foreground,Canvas);background:var(--primary,CanvasText);border-color:transparent}
small{margin-left:auto;color:var(--muted-foreground,GrayText);font-size:12px}
@media(max-width:825px){small{display:none}button{padding:6px 6px;font-size:12px}aside{font-size:10px}}
</style>
<main>
<figure><canvas aria-label="指挥中心、军工厂及四种兵种的 3D 展台"></canvas><figcaption><i></i><i></i>REDSHIFT</figcaption>
<aside><span id="label">01 / 登陆场</span><span id="count"></span></aside></figure>
<nav><button data-view="0" aria-pressed="true">登陆场</button><button data-view="1">指挥中心</button><button data-view="2">野牛坦克</button><button data-view="3">军工厂</button><button data-view="4">俯视</button><button data-view="5">步枪兵</button><button data-view="6">无人机</button><button data-view="7">工程车</button><button id="wire" aria-pressed="false">线框</button><button id="reset">复位</button><small>拖动旋转 · 滚轮缩放</small></nav>
</main>
<script>__GAME__</script>
</html>
