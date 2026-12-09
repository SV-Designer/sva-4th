/* StreetVoice Awards — 互動 */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGsap = !!window.gsap && !!window.ScrollTrigger;
  const html = document.documentElement;
  // 12-01 改分頁式：得獎作品 award.html、評審介紹 judges.html 獨立成頁。沒有主視覺（.hero）＝子頁，跳過開場與首頁專屬動畫
  const isHome = !!$('.hero');
  // 舊網址 index.html#award／#judges 轉到新分頁
  if (isHome && /^#(award|judges)$/.test(location.hash)) { location.replace(location.hash.slice(1) + '.html'); return; }

  if (hasGsap) gsap.registerPlugin(ScrollTrigger);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  /* ---------- Smooth scroll ---------- */
  let lenis = null;
  if (hasGsap && window.Lenis && !reduce) {
    // 12-03 使用者：全站捲動再順一點 → lerp 0.11→0.075（停下來的尾巴更長更滑）。改前：分析/官網改前原版/main_全站捲動順改前_20261203.js
    lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95, touchMultiplier: 1.4 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
  }
  // 12-03 使用者錄影「第一次 loading 完下捲會卡」：逐格看到第一次下捲時主視覺先瞬間跳到快拉完、再倒退、再前進。
  // 推測是第一次造訪圖片還沒快取，整頁載完（window load）剛好落在下捲途中，ScrollTrigger 預設這時會整頁重算＝畫面被硬設一次。
  // 改成：不讓它在 load 自動重算；load 後等捲動停下來才自己重算一次。改前：分析/官網改前原版/main_首次下捲卡改前_20261203.js
  if (hasGsap) {
    ScrollTrigger.config({ ignoreMobileResize: true, autoRefreshEvents: 'visibilitychange,DOMContentLoaded,resize' });
    const safeRefresh = () => (lenis && lenis.isScrolling ? setTimeout(safeRefresh, 150) : ScrollTrigger.refresh());
    if (document.readyState !== 'complete') addEventListener('load', safeRefresh, { once: true });
  }

  // 12-03 使用者錄影：首頁滑到一半點 Logo（#top）回不到第一屏。原因：主視覺被釘住（position:fixed）時它的位置永遠是畫面頂端，
  // 拿它當目標＝原地不動；而且停點動畫被中途打斷會留下「還在跳」的狀態。改成：#top 直接回 0、被釘住的區塊改用外層 pin-spacer 算位置，並先清掉停點狀態
  let jumpReset = () => {};
  const scrollToEl = (el, immediate = false) => {
    if (!el) return;
    jumpReset();
    const target = el.id === 'top' ? 0 : el.parentElement?.classList.contains('pin-spacer') ? el.parentElement : el;
    if (lenis) lenis.scrollTo(target, { offset: 0, immediate, force: true, duration: 1.4, easing: (t) => 1 - Math.pow(1 - t, 4) });
    else el.scrollIntoView({ behavior: immediate || reduce ? 'auto' : 'smooth' });
  };

  /* ---------- Loader ---------- */
  const loader = $('.loader');
  const pctEl = $('.loader__pct');
  // 12-01 修 loading 數字「變形」：Archivo 字型還沒載到時，數字先用備用字型（細長斜體）顯示，載到後換字形狀就跳一下。
  // 第二版：數字改用網站自己放的字型檔「Archivo Loader」（assets/fonts/，index.html 有 preload），幾乎立刻就有；
  // 等它載好才淡入（最多等 1.5 秒）。第一版等 Google 字型最多 3 秒，使用者那邊整段 loading 都只看到驚訝線
  const fontsOk = () => html.classList.add('fonts-ok');
  if (document.fonts?.load) { Promise.race([document.fonts.load('italic 900 100px "Archivo Loader"'), new Promise((r) => setTimeout(r, 1500))]).then(fontsOk, fontsOk); } else fontsOk();
  const kvImgs = $$('.kv img');
  const waitImg = (img) => (img.complete && img.naturalWidth ? Promise.resolve() : new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); })).then(() => img.decode?.().catch(() => {}));
  const assets = [...kvImgs.map(waitImg), document.fonts ? document.fonts.ready : Promise.resolve()];
  let done = 0;
  const shown = { v: 0 };
  assets.forEach((p) => p.then(() => { done++; if (hasGsap && !reduce) gsap.to(shown, { v: (done / assets.length) * 100, duration: 0.5, ease: 'power2.out', onUpdate: () => { if (pctEl) pctEl.textContent = Math.round(shown.v); } }); })); // 子頁沒有 loader，pctEl 是 null
  const ready = Promise.race([Promise.all(assets), new Promise((r) => setTimeout(r, 7000))]);

  /* ---------- KV ---------- */
  const L = (n) => $(`.kv__${n}`);
  const M = (n) => $(`.kv__${n} .kv__m`);
  const layers = ['sky', 'cloud-l', 'cloud-r', 'land', 'lines', 'rock', 'logo', 'flag', 'front'];

  function intro() {
    // 12-02 絲滑：force3D 讓動畫中的物件一路留在獨立圖層（預設 auto 會在每段結束時拆圖層→重畫一次＝頓一下）；整條先暫停，等準備好再播
    const tl = gsap.timeline({ paused: true, defaults: { ease: 'expo.out', force3D: true } });
    // 11-30 碎石／衝撞線／前景拆成左右兩塊（同一張圖用兩次），所以改抓「全部」圖，兩塊一起動（原本只抓第一張）
    const imgs = (n) => $$(`.kv__${n} img`);
    // 震動動畫會先讀主視覺的置中位移；某些螢幕寬度下 GSAP 會把 -50% 讀丟，主視覺偏到右半邊。
    // 這裡直接給定置中值（跟 CSS 一致），震完 clearProps 會交還給 CSS。
    // 12-02 跳電修正：震完不再 clearProps（錄影逐格看到：清掉位移那一格，整個主視覺少了置中、偏到右下一格＝像跳電）。
    // 改成震完停在 x/y 0、scale 1，置中值一直由這裡給；視窗改變比例時重新給一次（跟 CSS 各尺寸一致）
    const centerStage = () => gsap.set('.kv__stage', { xPercent: -50, yPercent: matchMedia('(max-aspect-ratio: 1/1)').matches ? 0 : matchMedia('(min-aspect-ratio: 2/1)').matches ? -46 : -50 });
    centerStage();
    gsap.set('.kv__stage', { x: 0, y: 0 });
    addEventListener('resize', centerStage);
    // 11-27 會議回饋 #1：效果線＋碎石從 Logo 中心往外噴開、Logo 同時彈出（舊版是 Logo 先出：見 分析/官網改前原版/intro_改前_20261126.js）
    // 12-02 效能：開場會動的東西只在開場期間升成獨立圖層，播完拿掉（常駐會超過瀏覽器記憶體額度）
    const introEls = ['.kv__stage', ...['sky', 'land', 'front', 'lines', 'rock', 'logo'].flatMap(imgs), ...$$('.kv__cw'), $('.kv__flag .kv__fw'), M('flag'), ...$$('.hero__num span'), ...$$('.hero__cats li')].filter(Boolean);
    const wc = (on) => introEls.forEach((el) => { const t = typeof el === 'string' ? $(el) : el; if (t) t.style.willChange = on ? 'transform, opacity' : ''; });
    // 12-02 使用者回報「動畫跑完閃一下像閃電」：推測是播完那一刻一次拿掉十幾個圖層、整片重畫造成的 → 不再由程式加／拿圖層。
    // 開場中的物件靠 force3D 在動畫期間自己升圖層；wc 留著備用、目前沒呼叫
    const flash = document.createElement('div');
    flash.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:9999;will-change:opacity';
    document.body.appendChild(flash);
    // 用加速出場（不減速），避免 loading 底邊在畫面頂端拖成一條藍帶
    // 12-09 絲滑：原 power3.in 0.9 秒尾端每格跳 48px → power2.inOut 1 秒（每格最多約 30px）
    tl.to(loader, { yPercent: -100, duration: 1, ease: 'power2.inOut' })
      .set(loader, { display: 'none' })
      // 12-09 方案 B（使用者錄影「還是卡」）：天空／雲／山／前景縮短，撞擊時大多已停，撞擊那一刻少很多圖層同時在動（原 2.2／2／1.8／1.6 秒）
      .from(imgs('sky'), { scale: 1.25, duration: 1.4 }, '<0.15')
      .from('.kv__cloud-l .kv__cw', { xPercent: -28, scale: 1.15, duration: 1.3 }, '<0.05')
      .from('.kv__cloud-r .kv__cw', { xPercent: 28, scale: 1.15, duration: 1.3 }, '<')
      .from(imgs('land'), { yPercent: 40, duration: 1.2 }, '<0.1')
      .from(imgs('front'), { yPercent: 70, duration: 1.1 }, '<0.08')
      .from('.kv__flag .kv__fw', { yPercent: 70, duration: 1.1 }, '<')
      // ① 撞擊：效果線從中心爆開、碎石從中心往外噴，畫面閃白＋大震（11-27 使用者要「衝撞感更大」第二輪加強）
      .addLabel('hit', '<0.35')
      // 12-09 錄影：撞擊那 0.2 秒掉到每秒約 15 格。衝撞線／碎石／Logo 起始透明度原 0.001，換算只剩 0.26/255、瀏覽器（Firefox 系 WebRender）當成看不見而不畫，
      // loading 預熱時就沒先送進顯示卡，撞擊時才第一次畫＝卡。改 0.02（約 5/255，縮很小又在 loading 後面，肉眼看不到）讓預熱真的畫到它們
      // 12-02 效能（使用者同意改樣子）：原本圓形遮罩從中心展開（每格重畫兩張大圖）→ 改成從同一個中心點放大爆開＋淡入（只動圖層，不重畫）
      .fromTo(imgs('lines'), { scale: 0.35, opacity: 0.02, transformOrigin: '52% 42%' }, { scale: 1, opacity: 1, duration: 0.6, ease: 'power2.out', clearProps: 'transform,opacity' }, 'hit') // 12-09 絲滑：原 expo 0.5 秒第一格跳約 100px；彈出加快後 power2.out 0.6 秒（每格約 27px）
      .from(imgs('rock'), { scale: 0.12, rotate: -8, opacity: 0.02, duration: 1.2, ease: 'power3.out', transformOrigin: '50% 50%' }, 'hit') // 12-09 絲滑：原 expo 0.9 秒第一格跳約 80px
      // 閃白：一層全畫面白底，只動不透明度（便宜，不卡）
      .fromTo(flash, { opacity: 0 }, { opacity: 0.6, duration: 0.05, ease: 'none', yoyo: true, repeat: 1, repeatDelay: 0.03, onComplete: () => flash.remove() }, 'hit')
      // 震動寫成同一段：大震（撞擊）→ 停一下 → 小震（Logo 落定）。分兩段的話，第一段 clearProps 後第二段會重讀置中位移，可能又偏掉
      // 12-09 使用者「晃動不夠大」：錄影逐格看到撞擊那刻掉了約 0.13 秒，原本前兩下（各 0.06 秒）整個被吃掉。
      // 改成幅度約 1.6 倍、每一下 0.09～0.16 秒、sine 緩進緩出（在最遠點多停一點），掉幾格也看得到；原版見 分析/官網改前原版/main_震動加大改前_20261209.js
      .fromTo('.kv__stage', { x: 0, y: 0 }, { keyframes: [
        // 12-09 方案 C（使用者：Zen 卡、其他瀏覽器更卡）：震動不再放大縮小。整個主視覺每格改縮放＝所有圖每格重畫，是撞擊卡頓的頭號嫌疑；只位移＝只搬圖層。
        // 失去放大後邊緣可能露出 .kv 底色漸層一瞬間，y 幅度收小以減少底部露邊
        { x: -64, y: 22, duration: 0.09, ease: 'power2.out' }, { x: 54, y: -18, duration: 0.11, ease: 'sine.inOut' }, { x: -42, y: 14, duration: 0.12, ease: 'sine.inOut' },
        { x: 28, y: -9, duration: 0.13, ease: 'sine.inOut' }, { x: -16, y: 5, duration: 0.14, ease: 'sine.inOut' }, { x: 6, y: -2, duration: 0.15, ease: 'sine.inOut' }, { x: 0, y: 0, duration: 0.16, ease: 'sine.inOut' },
        { x: 0, y: 0, duration: 0.06, ease: 'sine.inOut' },
        { x: -14, y: 5, duration: 0.08, ease: 'sine.inOut' }, { x: 9, y: -3, duration: 0.09, ease: 'sine.inOut' }, { x: -4, y: 1, duration: 0.09, ease: 'sine.inOut' }, { x: 0, y: 0, duration: 0.1, ease: 'sine.inOut' },
      ], ease: 'none' }, 'hit')
      // 旗子從屋頂後面升起
      .from(M('flag'), { yPercent: 60, duration: 1.3 }, 'hit')
      // ② Logo 跟效果線同時出（使用者 11-27 要的）；彈得更快更猛
      .addLabel('logo', 'hit')
      .from(imgs('logo'), { scale: 0.15, rotate: -18, yPercent: 30, opacity: 0.02, duration: 0.6, ease: 'back.out(1.7)', transformOrigin: '50% 60%' }, 'logo') // 12-09 絲滑：原 back.out(2.6) 0.6 秒；使用者「彈出要快一點」0.8→0.6（每格約 37px）
      .from('.hero__num span', { yPercent: 110, opacity: 0, stagger: 0.07, duration: 1.1 }, 'logo+=0.2')
      .from('.hero__title', { opacity: 0, letterSpacing: '1.4em', duration: 1.4 }, '<0.15')
      .from('.hero__cats li', { y: 30, opacity: 0, stagger: 0.08, duration: 1 }, '<0.1')
      // 12-01 改 fromTo 寫死終點：用 from 時 GSAP 會讀到 CSS 過場中的位置，header 卡在畫面外 -76px
      .fromTo('.nav', { yPercent: -100, y: 0 }, { yPercent: 0, y: 0, duration: 1 }, '<')
      .from('.hero__scroll', { opacity: 0, duration: 1 }, '<0.3');
    return tl;
  }

  // 旗面飄動（11-27 改成畫布）：舊做法切 18 條 div 上下錯開，旗面上下緣會出現階梯狀鋸齒。
  // 現在用 canvas 每一像素直欄各自位移（小數位移會被瀏覽器內插），邊緣是平滑的波。
  // 旗桿在右邊：離旗桿越遠擺幅越大、波越晚到（參數沿用舊版：擺幅 0.4～3% 旗高、0.9 秒來回、延遲 0～1.1 秒）
  const cloth = $('.kv__cloth');
  // 12-02 順暢度：畫布改成「螢幕上實際顯示的像素」大小（原本照原圖 316 欄每格畫 316 次，但螢幕上只顯示約一半，多畫的會被縮掉＝白做工）
  let clothCv = null, clothImg = null, clothM = 0, clothCtx = null, clothK = 1;
  function sizeCloth() {
    if (!clothCv) return;
    const W = clothImg.naturalWidth, H = clothImg.naturalHeight;
    const shown = cloth.getBoundingClientRect().width * (window.devicePixelRatio || 1);
    clothK = shown > 0 ? Math.min(1, Math.max(0.25, shown / W)) : 1; // 顯示比原圖大就照原圖，不放大
    clothCv.width = Math.max(1, Math.round(W * clothK));
    clothCv.height = Math.max(1, Math.round((H + clothM * 2) * clothK));
  }
  function drawCloth(t) {
    if (!clothCv || !clothImg) return;
    const W = clothImg.naturalWidth, H = clothImg.naturalHeight, ctx = clothCtx, k = clothK;
    const Wd = clothCv.width, sw = W / Wd;
    ctx.imageSmoothingQuality = 'high'; // 改畫布大小會重設，所以每次畫前設
    ctx.clearRect(0, 0, clothCv.width, clothCv.height);
    for (let x = 0; x < Wd; x++) {
      const far = 1 - x / Math.max(1, Wd - 1);
      const dy = t == null ? 0 : -((0.4 + far * 2.6) / 100) * H * Math.cos((Math.PI * (t + 1.8 - far * 1.1)) / 0.9);
      ctx.drawImage(clothImg, x * sw, 0, sw, H, x, (clothM + dy) * k, 1, H * k);
    }
  }
  if (cloth) {
    clothImg = new Image();
    clothImg.onload = () => {
      const H = clothImg.naturalHeight;
      clothM = Math.ceil(H * 0.03) + 2;
      clothCv = document.createElement('canvas');
      clothCtx = clothCv.getContext('2d');
      clothCv.style.cssText = `position:absolute;left:0;width:100%;top:${(-clothM / H) * 100}%;height:${((H + clothM * 2) / H) * 100}%`;
      cloth.appendChild(clothCv);
      sizeCloth();
      drawCloth(null);
      addEventListener('resize', () => { sizeCloth(); drawCloth(null); });
    };
    clothImg.src = 'assets/img/kv/h-flag-cloth2.webp';
  }

  const loops = [];
  function flagWave() {
    if (!cloth) return;
    let on = true, t0 = performance.now();
    // 12-02 效能（使用者同意）：旗面每秒重畫 30 次就好（原本跟著螢幕每秒 60～120 次）
    let lastDraw = 0;
    const tick = () => { if (!on) return; const now = performance.now(); if (now - lastDraw < 32) return; lastDraw = now; drawCloth((now - t0) / 1000); };
    gsap.ticker.add(tick);
    // 跟其他待機動畫一樣，主視覺捲出畫面就暫停
    loops.push({ pause: () => (on = false), resume: () => (on = true) });
    // 整面再加一點慢的擺盪
    loops.push(gsap.fromTo('.kv__cloth', { skewY: -0.6, scaleX: 0.99 }, { skewY: 0.8, scaleX: 1, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
  }

  let idling = false;
  function idle() {
    if (idling) return; // 直接跳區時會被叫兩次，避免動畫疊兩層
    idling = true;
    flagWave();
    loops.push(
    gsap.to(M('rock'), { y: '-1.2%', duration: 3.2, ease: 'sine.inOut', yoyo: true, repeat: -1 }),
    // 雲和 Logo 微微漂浮（11-27 使用者要的）：上下、左右用不同週期，合起來不會走固定直線
    gsap.to(M('logo'), { y: '-2%', rotate: -0.9, duration: 3.6, ease: 'sine.inOut', yoyo: true, repeat: -1 }),
    gsap.to(M('logo'), { x: '0.5%', duration: 5.3, ease: 'sine.inOut', yoyo: true, repeat: -1 }),
    gsap.to(M('cloud-l'), { x: '-1.2%', duration: 9, ease: 'sine.inOut', yoyo: true, repeat: -1 }),
    gsap.to(M('cloud-l'), { y: '-1.4%', duration: 4.8, ease: 'sine.inOut', yoyo: true, repeat: -1 }),
    gsap.to(M('cloud-r'), { x: '1.2%', duration: 10, ease: 'sine.inOut', yoyo: true, repeat: -1 }),
    gsap.to(M('cloud-r'), { y: '-1.4%', duration: 5.6, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 1.2 }),
    // 衝撞線：沿著斜向輕微抽動
    // 12-02 使用者：晃動慢一點 → 0.9 秒→2.4 秒、每段緩進緩出、間隔 0.15→0.4 秒（幅度不變）
    gsap.to(M('lines'), { keyframes: [{ x: '0.6%', y: '-0.5%', opacity: 0.85, ease: 'sine.inOut' }, { x: '-0.3%', y: '0.25%', opacity: 1, ease: 'sine.inOut' }, { x: 0, y: 0, opacity: 0.92, ease: 'sine.inOut' }], duration: 2.4, ease: 'none', repeat: -1, repeatDelay: 0.4 }));
    // 往下捲到主視覺看不見時，待機動畫全部暫停，省 CPU／GPU
    ScrollTrigger.create({ trigger: '.hero', start: 'top bottom', end: 'bottom top', onToggle: (s) => loops.forEach((t) => (s.isActive ? t.resume() : t.pause())) });
  }

  function heroScroll() {
    const heroEl = $('.hero');
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      // 12-03 首次下捲會「跳一下」：Playwright 量到 scrub 延遲追趕時，捲約 100px 處動畫進度會一格內突然追上（0.036→0.095）；
      // 平滑已由 Lenis（lerp＋滑一下 1.4 秒緩動）負責，這裡改 scrub: true（緊跟捲動、不另外追趕），量過沒有突跳
      scrollTrigger: { trigger: '.hero', start: 'top top', end: '+=110%', scrub: true, pin: true, pinSpacing: true, anticipatePin: 1,
        // 12-02 效能：捲動拉開期間才把 9 層升成獨立圖層，回到頂端就拿掉
        onUpdate: (st) => heroEl.classList.toggle('kv-moving', st.progress > 0.001) },
    });
    tl.to(L('cloud-l'), { xPercent: -42, scale: 1.35, transformOrigin: '0% 50%' }, 0)
      .to(L('cloud-r'), { xPercent: 42, scale: 1.35, transformOrigin: '100% 50%' }, 0)
      .to(L('sky'), { yPercent: -3, scale: 1.12 }, 0)
      .to(L('land'), { yPercent: 55 }, 0)
      .to(L('front'), { yPercent: 110 }, 0)
      .to(L('flag'), { yPercent: 110 }, 0)
      .to(L('rock'), { yPercent: -28, scale: 1.4, transformOrigin: '50% 55%' }, 0)
      .to(L('lines'), { xPercent: 12, yPercent: -12, opacity: 0 }, 0)
      .to(L('logo'), { yPercent: -16, scale: 1.18, transformOrigin: '50% 60%' }, 0)
      .to(L('logo'), { opacity: 0, yPercent: -40, scale: 1.4, duration: 0.35 }, 0.65)
      .to('.hero__date', { yPercent: -60, opacity: 0, duration: 0.5 }, 0)
      .to('.hero__cats, .hero__scroll', { y: 40, opacity: 0, duration: 0.35 }, 0);
    // 主視覺整個離開畫面＝.kv-off（太陽停、圖層拿掉）；要排在釘住效果後面建，位置才會算進釘住的距離
    ScrollTrigger.create({ trigger: heroEl, start: 'top bottom', end: 'bottom top', onToggle: (st) => heroEl.classList.toggle('kv-off', !st.isActive) });
  }

  // 首頁電腦版「一下一格」停點（滑鼠／觸控板；手機維持原生捲動）。歷程：12-02 滑三下→兩下到跑馬燈；12-03 改一下到第二屏、
  // About 三下到評選方式滿版、評選橫捲兩下看完、上捲同步。改前各版在 分析/官網改前原版/main_*_2026120{2,3}.js
  // 觸控板一次手勢會連發很多事件＋慣性，只算第一個（跟上一個事件隔 160ms 以上才算新的一下）；到位後同一手勢的慣性吃掉（gestureLock，最多到滑完後 0.5 秒）
  function heroJump() {
    if (!lenis || !finePointer) return;
    const tk = $('.ticker'), navEl = $('.nav');
    if (!tk) return;
    // 停點：主視覺 0 →（一下）跑馬燈 T →（三下）評選方式 R（區塊頂端貼齊畫面頂端）→（兩下）評選橫捲結束；寬 ≤900 沒有釘住效果就只留主視覺那段
    const T = () => Math.round(tk.getBoundingClientRect().top + lenis.animatedScroll - navEl.offsetHeight - 48);
    const ruleST = () => ScrollTrigger.getAll().find((x) => x.pin && x.trigger?.classList.contains('rule'));
    const R = () => { const st = ruleST(); return st ? Math.round(st.start) : null; };
    // 12-03 使用者：獎項評選方式（橫向捲卡片）也「滑兩下就看完」→ R 之後再加 RULE_STEPS 個等距停點，最後一個＝橫捲結束
    const RULE_STEPS = 2;
    const ABOUT_STEPS = 3; // 12-03 使用者：About 兩下 → 三下
    const stopsNow = () => {
      const t = T(), r = R();
      if (!(r && r > t + 50)) return [0, t];
      const about = Array.from({ length: ABOUT_STEPS + 1 }, (_, i) => Math.round(t + ((r - t) * i) / ABOUT_STEPS));
      const re = Math.round(ruleST().end);
      const rule = re > r + 50 ? Array.from({ length: RULE_STEPS }, (_, i) => Math.round(r + ((re - r) * (i + 1)) / RULE_STEPS)) : [];
      return [0, ...about, ...rule];
    };
    // 12-03 使用者「捲的反應太慢」：① 緩動改「一開始就動」的緩出（原本緩進緩出，前 0.2 秒幾乎不動＝像沒反應）
    // ② 滑動途中再滑一下 → 立刻接著往下一格（原本動畫中的手勢全被吃掉）③ 慣性只擋到滑完後 0.15 秒（原本 0.5 秒）
    // 改前：分析/官網改前原版/main_反應快改前_20261203.js
    const DUR = (from) => (from < 2 ? 1.05 : 0.8); // 主視覺那下 1.05 秒；其他每下 0.8 秒
    const easeOut = (t) => 1 - Math.pow(1 - t, 3);
    // 12-03 使用者：主視覺↔第二屏那一下「回復上一步」＝1.05 秒緩進緩出；其他維持緩出（改前：分析/官網改前原版/main_開場回復改前_20261203.js）
    const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    let busy = false, dest = null, last = 0, lastAbs = 0, jumpAt = -1e9, gestureLock = false, lockUntil = 0;
    const jump = (go, dur, now, ease = easeOut) => {
      busy = true; dest = go; jumpAt = now; gestureLock = true; lockUntil = now + dur * 1000 + 150;
      $('.hero').classList.add('kv-moving');
      lenis.scrollTo(go, { duration: dur, easing: ease, force: true, onComplete: () => { busy = false; dest = null; } });
    };
    jumpReset = () => { busy = false; dest = null; gestureLock = false; };
    lenis.options.virtualScroll = ({ deltaY, event }) => {
      const now = performance.now(), gap = now - last, abs = Math.abs(deltaY);
      // 新的一下＝停頓 160ms 以上，或觸控板慣性正在變小時突然變大（使用者又滑了一次）
      const fresh = gap >= 160 || (abs > lastAbs * 1.6 + 4 && now - jumpAt > 180);
      last = now; lastAbs = abs;
      if (lenis.isStopped || !deltaY || event.type.includes('touch')) return true;
      if (gestureLock && !fresh && now < lockUntil) { if (event.cancelable) event.preventDefault(); return false; }
      gestureLock = false;
      // 動畫中又滑：從這次的目的地接著算下一格
      const y = busy && dest != null ? dest : lenis.animatedScroll, stops = stopsNow(), END = stops[stops.length - 1];
      const inZone = deltaY > 0 ? y < END - 2 : y > 2 && y <= END + 2;
      // 上捲同步：從評選方式以下往上捲、這一下會越過 END → 接手停在 END（改前：分析/官網改前原版/main_上捲同步改前_20261203.js）
      if (!inZone && deltaY < 0 && !busy && Math.min(lenis.targetScroll, y) + deltaY <= END + 2) {
        if (event.cancelable) event.preventDefault();
        jump(END, 0.6, now);
        return false;
      }
      if (!inZone) return true; // 評選方式以下（或沒有評選停點時跑馬燈以下）照常捲
      if (event.cancelable) event.preventDefault();
      if (!fresh) return false;
      const go = deltaY > 0 ? stops.find((v) => v > y + 2) : stops.slice().reverse().find((v) => v < y - 2);
      if (go == null) return false;
      const hero = Math.min(y, go) < 2;
      jump(go, DUR(Math.min(y, go)), now, hero ? easeInOut : easeOut);
      return false;
    };
  }

  function pointerParallax() {
    if (!finePointer) return;
    // 旗子不跟滑鼠動，固定在房子上（11-27 使用者要的）
    const depth = { sky: 0.4, 'cloud-l': 1.2, 'cloud-r': 1.2, land: 0.7, lines: 1.8, rock: 2.6, logo: 1.5, front: 2.2 };
    const movers = Object.entries(depth).map(([n, d]) => {
      const el = $(`.kv__${n} .kv__fw`) || $(`.kv__${n} .kv__cw`) || $(`.kv__${n} picture`);
      return { d, x: gsap.quickTo(el, 'x', { duration: 1.1, ease: 'power3.out' }), y: gsap.quickTo(el, 'y', { duration: 1.1, ease: 'power3.out' }) };
    });
    const hero = $('.hero');
    hero.addEventListener('pointermove', (e) => {
      const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
      movers.forEach((m) => { m.x(-nx * m.d * 14); m.y(-ny * m.d * 10); });
    });
    hero.addEventListener('pointerleave', () => movers.forEach((m) => { m.x(0); m.y(0); }));
  }

  /* ---------- Ticker ---------- */
  function ticker() {
    const track = $('.ticker__track');
    const row = $('.ticker__row');
    let x = 0, dir = 1, w = row.offsetWidth;
    addEventListener('resize', () => (w = row.offsetWidth));
    let vel = 0;
    if (lenis) lenis.on('scroll', (e) => { vel = e.velocity; if (e.direction) dir = e.direction; });
    gsap.ticker.add((t, dt) => {
      const speed = (0.06 + Math.min(Math.abs(vel) * 0.025, 0.9)) * dt;
      x -= speed * dir;
      if (x <= -w) x += w;
      if (x > 0) x -= w;
      track.style.transform = `translate3d(${x}px,0,0)`;
      vel *= 0.92;
    });
  }

  /* ---------- About ---------- */
  function about() {
    gsap.from('.about__title span', { yPercent: 40, opacity: 0, stagger: 0.12, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.about', start: 'top 70%' } });
    $$('.about__poem .ln').forEach((ln) => {
      gsap.to(ln, { opacity: 1, ease: 'none', scrollTrigger: { trigger: ln, start: 'top 82%', end: 'top 58%', scrub: true } });
    });
    gsap.to('.about__sky', { yPercent: 30, ease: 'none', scrollTrigger: { trigger: '.about', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.from('.about__mark', { rotate: -30, scale: 0.6, opacity: 0, duration: 1.4, ease: 'back.out(1.6)', scrollTrigger: { trigger: '.about__mark', start: 'top 85%' } });
    markSpin();
  }

  // About 的 Logo：滑鼠靠近就左右翻一圈（像硬幣翻面；11-27 使用者要的）。要先離開範圍再靠近才會再轉，不會一直轉
  function markSpin() {
    const mark = $('.about__mark');
    if (!mark || !finePointer) return;
    const NEAR = 140; // 游標離 Logo 中心幾 px 內算「靠近」
    let inside = false, spinning = false;
    addEventListener('pointermove', (e) => {
      const r = mark.getBoundingClientRect();
      if (!r.width) return;
      const near = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < NEAR;
      if (near && !inside && !spinning) {
        spinning = true;
        gsap.to(mark, { rotationY: '+=360', transformPerspective: 600, duration: 1, ease: 'power2.inOut', onComplete: () => { gsap.set(mark, { rotationY: 0 }); spinning = false; } });
      }
      inside = near;
    }, { passive: true });
  }

  /* ---------- Rule：桌機橫向捲動 ---------- */
  function rule() {
    const mm = gsap.matchMedia();
    mm.add('(min-width: 901px)', () => {
      const track = $('.rule__track');
      const dist = () => Math.max(0, track.scrollWidth - innerWidth);
      // 12-04 使用者：把得獎頁變體 2 的「位置條」概念加到這裡 → 橫捲時下方細條顯示看到第幾段
      const thumb = $('.rule__meter i');
      const meter = (self) => { if (!thumb) return; const w = Math.min(1, innerWidth / track.scrollWidth); thumb.style.width = (w * 100) + '%'; thumb.style.left = ((self ? self.progress : 0) * (1 - w) * 100) + '%'; };
      const tween = gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: '.rule', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: true, invalidateOnRefresh: true, anticipatePin: 1, onUpdate: meter, onRefresh: meter } }); // 12-03 scrub 1→true：滑兩下停點要精準，卡片不再慢半拍追（同主視覺）
      $$('.cat').forEach((c) => {
        gsap.from(c.querySelector('.cat__no'), { xPercent: 40, ease: 'none', scrollTrigger: { trigger: c, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true } });
      });
    });
    mm.add('(max-width: 900px)', () => {
      $$('.cat').forEach((c) => gsap.from(c, { y: 60, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: c, start: 'top 88%' } }));
    });
    gsap.from('.rule__intro > *', { y: 40, opacity: 0, stagger: 0.1, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: '.rule', start: 'top 70%' } });
  }

  /* ---------- Reveal ---------- */
  function reveals() {
    ScrollTrigger.batch('.panel:not([hidden]) .reveal, .judge.reveal', {
      start: 'top 92%',
      once: true,
      onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, stagger: 0.06, duration: 1, ease: 'expo.out', overwrite: true }),
    });
    if ($('#award')) gsap.from('#award .sec-head > *', { y: 40, opacity: 0, stagger: 0.08, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: '.award', start: 'top 72%' } });
    if ($('#judges')) gsap.from('#judges .sec-head > div > *, #judges .sec-head__note', { y: 40, opacity: 0, stagger: 0.08, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: '#judges', start: 'top 72%' } });
    // 12-01 頁尾風景只剩評審介紹頁有（首頁、得獎作品頁拿掉了）
    if ($('.footer__l1')) gsap.from('.footer__l1', { yPercent: 25, ease: 'none', scrollTrigger: { trigger: '.footer', start: 'top bottom', end: 'top 40%', scrub: true } });
    if ($('.footer__l2')) gsap.from('.footer__l2', { yPercent: 60, ease: 'none', scrollTrigger: { trigger: '.footer', start: 'top bottom', end: 'top 40%', scrub: true } });
    gsap.from('.footer__big', { y: 60, opacity: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.footer__top', start: 'top 88%' } });
  }

  /* ---------- Tabs ---------- */
  function tabs() {
    const tabs = $$('[role="tab"]');
    const ink = $('.tabs__ink');
    const placeInk = (t) => { if (!ink) return; ink.style.width = t.offsetWidth + 'px'; ink.style.transform = `translateX(${t.offsetLeft}px)`; };
    const select = (t, focus = true) => {
      tabs.forEach((x) => {
        const on = x === t;
        x.setAttribute('aria-selected', on);
        x.tabIndex = on ? 0 : -1;
        $('#' + x.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) t.focus({ preventScroll: true });
      t.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: reduce ? 'auto' : 'smooth' });
      placeInk(t);
      const panel = $('#' + t.getAttribute('aria-controls'));
      const items = $$('.reveal', panel);
      if (hasGsap && !reduce) gsap.fromTo(items, { opacity: 0, y: 40 }, { opacity: 1, y: 0, stagger: 0.04, duration: 0.9, ease: 'expo.out', overwrite: true });
      else items.forEach((i) => { i.style.opacity = 1; i.style.transform = 'none'; });
      if (hasGsap) ScrollTrigger.refresh();
      // 切換後若分頁列已捲過頭，把視窗拉回分頁起點
      const top = $('.tabs').getBoundingClientRect().top;
      if (top < 0 || panel.getBoundingClientRect().top < 0) scrollToEl($('.tabs').parentElement.querySelector('.tabs'));
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t, false));
      t.addEventListener('keydown', (e) => {
        let n = null;
        if (e.key === 'ArrowRight') n = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft') n = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === 'Home') n = tabs[0];
        if (e.key === 'End') n = tabs[tabs.length - 1];
        if (n) { e.preventDefault(); select(n); }
      });
    });
    const sync = () => placeInk(tabs.find((t) => t.getAttribute('aria-selected') === 'true'));
    addEventListener('resize', sync);
    document.fonts?.ready.then(sync);
    sync();
  }

  /* ---------- 評審團評語展開 ---------- */
  function juryMore() {
    $$('.jury').forEach((j) => {
      const btn = $('.jury__more', j), box = $('.jury__text', j), label = $('span', btn);
      // 字數少到不需展開就隱藏按鈕
      const check = () => { const need = box.scrollHeight > box.clientHeight + 4 || j.classList.contains('is-open'); btn.hidden = !need; if (!need) box.classList.add('is-short'); };
      requestAnimationFrame(check);
      btn.addEventListener('click', () => {
        const open = !j.classList.contains('is-open');
        j.classList.toggle('is-open', open);
        btn.setAttribute('aria-expanded', open);
        label.textContent = open ? '收合評語' : '閱讀評語';
        box.style.maxHeight = open ? box.scrollHeight + 'px' : '';
        if (hasGsap) setTimeout(() => ScrollTrigger.refresh(), 750);
      });
    });
  }

  /* ---------- 評審 dialog ---------- */
  function judges() {
    const dlg = $('.modal');
    if (!dlg || !window.JUDGES) return;
    const J = window.JUDGES;
    let idx = 0, opener = null;
    // 12-03 使用者選變體 1「刻度尺」：頁碼「05 / 20」像年份 → 改成 N 根細刻度＝N 位評審，這位是長藍線、數字站在上面、尾端灰字總數
    const cnt = $('.modal__count', dlg);
    cnt.setAttribute('aria-live', 'polite');
    cnt.innerHTML = `<span class="mc__num" aria-hidden="true"></span><span class="mc__rail" aria-hidden="true">${'<span></span>'.repeat(J.length)}</span><span class="mc__end" aria-hidden="true">${J.length}</span>`;
    const ticks = $$('.mc__rail span', cnt), cNum = $('.mc__num', cnt);
    const fill = (i) => {
      idx = (i + J.length) % J.length;
      const j = J[idx];
      const im = $('.modal__img img', dlg);
      im.src = j.i; im.alt = j.n;
      $('.modal__role', dlg).textContent = j.r || 'Jury';
      $('.modal__name', dlg).textContent = j.n;
      $('.modal__bio', dlg).innerHTML = j.b.split('\n').map((s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))).join('<br>');
      const n = idx + 1, t = J.length;
      ticks.forEach((s, k) => { s.className = k + 1 < n ? 'is-past' : k + 1 === n ? 'is-on' : ''; });
      cNum.textContent = n; cNum.style.left = `calc(${(n - 1) / Math.max(t - 1, 1)} * (100% - 25px) + .5px)`;
      cnt.setAttribute('aria-label', `第 ${n} 位評審，共 ${t} 位`);
    };
    $$('[data-judge]').forEach((b) => b.addEventListener('click', () => {
      opener = b; fill(+b.dataset.judge);
      dlg.showModal(); lenis?.stop();
    }));
    $$('[data-step]', dlg).forEach((b) => b.addEventListener('click', () => fill(idx + +b.dataset.step)));
    $('.modal__close', dlg).addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') fill(idx + 1); if (e.key === 'ArrowLeft') fill(idx - 1); });
    dlg.addEventListener('close', () => { lenis?.start(); opener?.focus({ preventScroll: true }); });
  }

  /* ---------- Nav ---------- */
  function nav() {
    const navEl = $('[data-nav]');
    const toggle = $('.nav__toggle');
    const menu = $('#menu');
    // 12-01 照第三屆官網：首頁一開始只有選單字，往下捲時藍底＋Logo 慢慢出現（捲到 0.6 個畫面高時全出）；子頁一直是實心
    // 舊做法（往下捲藏起、往上捲出現）見 分析/官網改前原版/main_header改前_20261201.js
    const onScroll = (y) => {
      const a = isHome ? Math.min(1, Math.max(0, y / (innerHeight * 0.6))) : 1;
      navEl.style.setProperty('--nav-a', a.toFixed(3));
      navEl.classList.toggle('is-solid', a >= 1);
      navEl.classList.toggle('is-bare', a < 0.05);
    };
    onScroll(scrollY);
    if (lenis) lenis.on('scroll', (e) => onScroll(e.scroll));
    else addEventListener('scroll', () => onScroll(scrollY), { passive: true });

    const setMenu = (open) => {
      toggle.setAttribute('aria-expanded', open);
      toggle.setAttribute('aria-label', open ? '關閉選單' : '開啟選單');
      if (open) { menu.hidden = false; requestAnimationFrame(() => menu.classList.add('is-open')); lenis?.stop(); }
      else { menu.classList.remove('is-open'); setTimeout(() => { if (!menu.classList.contains('is-open')) menu.hidden = true; }, 700); lenis?.start(); }
      navEl.classList.toggle('is-menu', open);
    };
    toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { setMenu(false); toggle.focus(); } });

    // 錨點
    $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      const el = id === '#top' ? $('#top') : $(id);
      if (!el) return;
      e.preventDefault();
      if (menu.classList.contains('is-open')) setMenu(false);
      scrollToEl(el);
      history.replaceState(null, '', id === '#top' ? location.pathname : id);
    }));

    // 目前區塊
    if (hasGsap) {
      $$('[data-link]').forEach((a) => {
        const sec = $('#' + a.dataset.link);
        ScrollTrigger.create({ trigger: sec, start: 'top 50%', end: 'bottom 50%', onToggle: (s) => a.classList.toggle('is-active', s.isActive) });
      });
    }
  }

  /* ---------- 啟動 ---------- */
  tabs();
  juryMore();
  judges();

  if (!hasGsap || reduce) {
    if (loader) loader.style.display = 'none';
    $$('.reveal, .about__poem .ln').forEach((el) => { el.style.opacity = 1; el.style.transform = 'none'; });
    nav();
    if (location.hash) scrollToEl($(location.hash), true);
    return;
  }

  nav();
  if (!isHome) {
    if (loader) loader.style.display = 'none';
    lenis?.start();
    reveals();
    if (location.hash && $(location.hash)) requestAnimationFrame(() => scrollToEl($(location.hash), true));
    return;
  }
  ticker();

  // 12-09 開場預熱（使用者選 A）：Zen 錄影裡撞擊那一刻頓約 0.3 秒＝衝撞線／碎石／Logo 大圖第一次上畫面。
  // 圖都載好後把 loading 蓋板設 99% 不透明，瀏覽器就得先把底下整個主視覺畫一次（送進顯示卡），撞擊時不再是第一次；透出 1% 肉眼看不出
  ready.then(() => { if (loader) loader.style.opacity = '0.99'; }).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))).then(() => {
    pctEl.textContent = '100';
    heroScroll();
    heroJump();
    about();
    rule();
    reveals();
    pointerParallax();
    ScrollTrigger.refresh();
    const tl = intro();
    tl.eventCallback('onComplete', () => { lenis?.start(); idle(); });
    if (!(location.hash && $(location.hash))) requestAnimationFrame(() => requestAnimationFrame(() => tl.play()));
    // 從 about.html 等舊網址轉來時，直接跳到該區
    if (location.hash && $(location.hash)) {
      tl.progress(1);
      lenis?.start();
      idle();
      requestAnimationFrame(() => {
        ScrollTrigger.refresh();
        const y = $(location.hash).getBoundingClientRect().top + scrollY;
        if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y);
      });
    }
    setTimeout(() => lenis?.start(), 2200);
  });
})();
