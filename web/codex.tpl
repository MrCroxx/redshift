<!doctype html>
<html lang="zh-Hans"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>REDSHIFT　/　现场图鉴</title>
<style>__CODEX_CSS__</style></head>
<body data-faction="human">
<main>
<header>
  <div class="wordmark"><svg width="31" height="34" viewBox="0 0 36 40" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true">
    <path d="M2 29 18 1l16 28M2 36 18 8l16 28M9 36l9-16 9 16M16 36l2-4 2 4"/>
  </svg><b>REDSHIFT</b><span>现场图鉴</span></div>
  <nav id="factions" aria-label="种族"></nav>
  <div id="count"></div>
</header>
<section class="library" aria-label="兵种和建筑">
  <div class="query">
   <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" aria-hidden="true"><circle cx="9" cy="9" r="6.5"/><path d="m14 14 7 7"/></svg>
   <input id="find" type="search" aria-label="搜索图鉴" placeholder="名称、职责、科技" autocomplete="off"><kbd>/</kbd>
  </div>
  <div id="categories" role="group" aria-label="筛选条目"></div>
  <div id="shelf"></div>
</section>
<section class="plate" aria-label="动态模型">
  <div class="field"><span id="class"></span><span id="code"></span></div>
  <canvas id="model" aria-label="拖拽旋转，滚轮缩放" tabindex="0"></canvas>
  <div id="tools">
    <button id="rotate" aria-label="自动旋转" title="自动旋转"><svg viewBox="0 0 24 24"><path d="M4 14c2 4 16 4 18-1 2-6-13-9-19-3m5 1-6 1 1-6"/></svg></button>
    <button id="minus" aria-label="缩小" title="缩小">−</button>
    <button id="plus" aria-label="放大" title="放大">+</button>
    <button id="reset" title="复位" aria-label="复位"><svg viewBox="0 0 24 24"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/><circle cx="12" cy="12" r="3"/></svg></button>
  </div>
  <div id="motion">
   <div class="modes" role="group" aria-label="动作">
    <button id="pause" title="暂停或播放（空格）" aria-label="暂停或播放">Ⅱ</button>
    <button data-mode="idle">待机</button>
    <button data-mode="action" aria-pressed="true">运作</button>
    <button data-mode="build">施工</button>
   </div>
   <div id="scrub" hidden><span id="phase"></span><input id="time" type="range" min="0" max="1000" value="0" aria-label="施工进度"><output id="percent"></output></div>
  </div>
</section>
<article id="detail">
 <div id="origin"></div>
 <h1 id="name"></h1>
 <p id="profile"></p>
 <div class="block"><h2>部署</h2><div id="source"></div><div id="ties"></div><p id="note"></p></div>
 <div class="block"><h2>性能 <span id="basis"></span></h2><dl id="facts"></dl></div>
 <div class="block"><h2>相关研究 <button id="all-projects">全部</button></h2><span id="lab"></span><div id="projects"></div>
 <div id="experiment"></div></div>
</article>
<footer><span id="trait"></span><span>拖动旋转　滚轮缩放　← → 切换条目</span></footer>
</main>
<script type="application/octet-stream" id="core">__WASM__</script>
<script>__GAME__</script></body></html>