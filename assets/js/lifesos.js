/* =========================================================
   AI 人生解答所 V2.4.4：分析 Cookie 同意 + Google Analytics 4
   ---------------------------------------------------------
   這個檔案負責三件事：
   1. 顯示「分析 Cookie 同意」提示，記住訪客的選擇。
   2. 只有在訪客按「同意分析」之後，才用 Google 官方 gtag.js 啟動 GA4。
   3. 提供 LifeSOSAnalytics.track()，讓各頁回報「按了哪個按鈕」。

   隱私原則（請不要改掉）：
   - 只會傳送「固定的事件名稱」與「固定的功能代號」（白名單）。
   - 絕不傳送使用者輸入的文字、表單內容、產生的 AI 指令。
   - 網址只傳「網域＋路徑」，所有網址參數（包含 utm_）與 # 後面的內容全部去掉。
   - 來源網址只傳「網域」（例如 https://www.instagram.com/）。
   - 不開啟 Google 信號、廣告個人化、廣告 Cookie。
   - 這個檔案被封鎖或出錯時，網站功能完全不受影響。
   ========================================================= */
(function(){
  "use strict";
  if (window.LifeSOSAnalytics) return; /* 防止同一頁載入兩次 */

  var GA_ID = "G-WHVZME7DSW";
  var STORE_KEY = "lifesos_analytics_consent";
  var STORE_VER = 1;
  var MAX_AGE = 365*24*60*60*1000; /* 選擇保留一年，之後再問一次 */

  /* ---------- 白名單：只有這些事件、參數、數值可以送出 ---------- */
  var TOOLS = ["reply","refusal","workplace","relationship","decision","writing"];
  var EVENTS = ["tool_select","tool_start","prompt_generate","prompt_copy","chatgpt_open","example_fill","tool_reset","shop_click"];
  var PARAMS = {
    tool_name: TOOLS,
    link_location: ["home_card","related","header","footer"],
    example_type: ["full","scenario"],
    copy_source: ["copy_button","open_chatgpt"]
  };
  var NEED_TOOL = { tool_select:1, tool_start:1, prompt_generate:1, prompt_copy:1, chatgpt_open:1, example_fill:1, tool_reset:1 };

  var me = document.currentScript;
  var gaEnabledOnPage = !(me && me.getAttribute("data-ga") === "off"); /* 隱私權頁只放同意設定，不裝 GA */

  var consent = null;  /* "granted" | "denied" | null（還沒選） */
  var gaLoaded = false;
  var started = {};    /* tool_start 每頁每個工具只送一次 */
  var lastSent = {};   /* 防止同一動作 1 秒內重複送出 */

  function has(arr,v){ return arr.indexOf(v) > -1; }

  /* ---------- 讀取／儲存選擇（瀏覽器不允許儲存時也不會出錯） ---------- */
  function readConsent(){
    try{
      var raw = window.localStorage.getItem(STORE_KEY); if(!raw) return null;
      var v = JSON.parse(raw);
      if(!v || v.v !== STORE_VER || (v.c !== "granted" && v.c !== "denied")) return null;
      if(!v.t || Date.now() - v.t > MAX_AGE) return null;
      return v.c;
    }catch(_){ return null; }
  }
  function saveConsent(c){
    try{ window.localStorage.setItem(STORE_KEY, JSON.stringify({ v:STORE_VER, c:c, t:Date.now() })); }catch(_){}
  }

  /* ---------- 網址清理 ----------
     V2.4.4 部署前檢查：utm 參數也可能被別人塞進姓名、Email，無法保證安全，
     所以「所有」網址參數和 # 後面的內容都不送；來源網址只送網域。 */
  function cleanUrl(href){
    try{ var u = new URL(href, window.location.href); return u.origin + u.pathname; }
    catch(_){ return window.location.origin + window.location.pathname; }
  }
  function cleanReferrer(){
    try{ if(!document.referrer) return ""; return new URL(document.referrer).origin + "/"; }catch(_){ return ""; }
  }
  /* 同意後、載入 GA 之前，把瀏覽器網址列上的參數和 # 也拿掉（不重新整理頁面）。
     這樣 GA 自動收集的事件（例如外連點擊、捲動）就算自己去讀網址，也只會讀到乾淨網址。
     例外：# 後面如果是本頁自己的區塊名稱（例如 #shop、#faq、#tool-reply），
     那是網站固定的錨點、不含個資，而且頁面要靠它捲動或轉址，所以保留。 */
  function cleanAddressBar(){
    try{
      var l = window.location, keepHash = "";
      if(l.hash){
        var id = ""; try{ id = decodeURIComponent(l.hash.slice(1)); }catch(_){}
        if(/^[a-z][a-z0-9-]{0,30}$/.test(id) && document.getElementById(id)) keepHash = "#" + id;
      }
      if(!l.search && l.hash === keepHash) return;
      if(window.history && window.history.replaceState) window.history.replaceState(window.history.state, "", l.pathname + keepHash);
    }catch(_){}
  }

  /* ---------- 啟動 GA4（Google 官方 gtag.js 安裝方式，只在同意後執行一次） ---------- */
  function loadGA(){
    if(gaLoaded || !gaEnabledOnPage) return;
    gaLoaded = true;
    try{
      cleanAddressBar();
      window["ga-disable-"+GA_ID] = false;
      window.dataLayer = window.dataLayer || [];
      if(typeof window.gtag !== "function"){ window.gtag = function(){ window.dataLayer.push(arguments); }; }
      var gtag = window.gtag;
      /* 廣告相關一律拒絕，只允許分析 */
      gtag("consent","default",{ ad_storage:"denied", ad_user_data:"denied", ad_personalization:"denied", analytics_storage:"granted" });
      gtag("set",{ page_location: cleanUrl(window.location.href), page_referrer: cleanReferrer(), page_title: document.title, allow_google_signals:false, allow_ad_personalization_signals:false });
      gtag("js", new Date());
      gtag("config", GA_ID, {
        page_location: cleanUrl(window.location.href),
        page_referrer: cleanReferrer(),
        page_title: document.title,
        allow_google_signals: false,
        allow_ad_personalization_signals: false
      });
      var s = document.createElement("script");
      s.async = true;
      s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
      s.onerror = function(){ /* 被廣告阻擋器擋住：什麼都不做，網站照常運作 */ };
      document.head.appendChild(s);
    }catch(_){}
  }

  /* ---------- 關閉 GA4 並清掉 GA 的 Cookie ---------- */
  function stopGA(){
    try{
      window["ga-disable-"+GA_ID] = true;
      if(gaLoaded && typeof window.gtag === "function") window.gtag("consent","update",{ analytics_storage:"denied" });
    }catch(_){}
    try{
      var host = window.location.hostname, parts = host.split("."), domains = ["", host, "."+host];
      for(var i=1;i<parts.length-1;i++) domains.push("."+parts.slice(i).join("."));
      document.cookie.split(";").forEach(function(c){
        var name = c.split("=")[0].trim();
        if(/^(_ga|_gid|_gat)/.test(name)){
          domains.forEach(function(d){
            document.cookie = name+"=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/"+(d ? "; domain="+d : "");
          });
        }
      });
    }catch(_){}
  }

  /* ---------- 送出匿名事件（白名單檢查） ---------- */
  function track(name, params){
    try{
      if(consent !== "granted" || !gaLoaded || typeof window.gtag !== "function") return false;
      if(window["ga-disable-"+GA_ID]) return false;
      if(!has(EVENTS,name)) return false;
      var p = {}, src = params || {};
      for(var k in src){
        if(Object.prototype.hasOwnProperty.call(src,k) && PARAMS[k] && has(PARAMS[k], src[k])) p[k] = src[k];
      }
      if(NEED_TOOL[name] && !p.tool_name) return false;
      if(name === "tool_start"){ if(started[p.tool_name]) return false; }
      var sig = name + "|" + JSON.stringify(p), now = Date.now();
      if(lastSent[sig] && now - lastSent[sig] < 1000) return false;
      lastSent[sig] = now;
      if(name === "tool_start") started[p.tool_name] = 1;
      window.gtag("event", name, p);
      return true;
    }catch(_){ return false; }
  }

  /* ---------- 同意提示 UI ---------- */
  var CSS = ''
  + '.lsos-consent{position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9999;max-width:760px;margin:0 auto;background:#FFF9ED;color:#202020;border:3px solid #202020;border-radius:18px;box-shadow:6px 6px 0 #202020;padding:16px 18px;display:flex;gap:14px;align-items:center;font-size:14px;line-height:1.65;animation:lsosUp .35s ease-out}'
  + '.lsos-consent[hidden]{display:none}'
  + '@keyframes lsosUp{from{transform:translateY(24px);opacity:0}to{transform:none;opacity:1}}'
  + '@media (prefers-reduced-motion:reduce){.lsos-consent{animation:none}}'
  + '.lsos-emoji{flex:none;width:44px;height:44px;border:2.5px solid #202020;border-radius:12px;background:#FFD84D;display:grid;place-items:center;font-size:22px;transform:rotate(-6deg)}'
  + '.lsos-text{flex:1;min-width:0}'
  + '.lsos-text strong{display:block;font-size:16px;font-weight:900;margin-bottom:2px}'
  + '.lsos-text p{margin:0}'
  + '.lsos-text a{color:#202020;font-weight:700;text-decoration:underline;text-underline-offset:3px}'
  + '.lsos-status{display:block;margin-top:4px;font-weight:700;font-size:13px}'
  + '.lsos-btns{flex:none;display:flex;flex-direction:column;gap:8px}'
  + '.lsos-btn{font:inherit;font-weight:900;font-size:15px;cursor:pointer;border:2.5px solid #202020;border-radius:999px;padding:9px 18px;min-height:44px;white-space:nowrap;color:#202020;box-shadow:3px 3px 0 #202020;transition:transform .12s,box-shadow .12s}'
  + '.lsos-btn:hover{transform:translate(-1px,-1px);box-shadow:4px 4px 0 #202020}'
  + '.lsos-btn:active{transform:translate(2px,2px);box-shadow:1px 1px 0 #202020}'
  + '.lsos-btn:focus-visible{outline:3px solid #202020;outline-offset:3px}'
  + '.lsos-yes{background:#FFD84D}.lsos-no{background:#fff}'
  + '@media (max-width:640px){.lsos-consent{flex-wrap:wrap;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));padding:14px;gap:10px 12px;box-shadow:4px 4px 0 #202020}.lsos-emoji{display:none}.lsos-text{flex:1 1 100%;font-size:13.5px;line-height:1.6}.lsos-text strong{font-size:15px}.lsos-btns{flex:1 1 100%;flex-direction:row}.lsos-btn{flex:1;padding:8px 10px}}';

  var bar = null;
  function statusText(){
    if(consent === "granted") return "目前設定：已同意分析 Cookie";
    if(consent === "denied") return "目前設定：不同意分析 Cookie";
    return "";
  }
  function refreshStatus(){
    var t = statusText();
    try{
      if(bar){ var st = bar.querySelector(".lsos-status"); st.textContent = t; st.hidden = !t; }
      var els = document.querySelectorAll("[data-consent-status]");
      for(var i=0;i<els.length;i++) els[i].textContent = t || "目前設定：尚未選擇";
    }catch(_){}
  }
  function buildBar(){
    if(bar) return bar;
    var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    bar = document.createElement("div");
    bar.className = "lsos-consent";
    bar.id = "lsosConsent";
    bar.setAttribute("role","region");
    bar.setAttribute("aria-label","分析 Cookie 同意設定");
    bar.hidden = true;
    bar.innerHTML = ''
      + '<span class="lsos-emoji" aria-hidden="true">🍪</span>'
      + '<div class="lsos-text"><strong>可以讓我們匿名數一下按鈕被按幾次嗎？</strong>'
      + '<p>同意後才會啟用 Google Analytics 分析 Cookie，匿名統計看了哪一頁、按了哪個按鈕等使用狀況。<b>你輸入的文字和 AI 指令永遠不會被傳送</b>；不同意也能照常使用。<a href="/privacy/">隱私權說明</a></p>'
      + '<span class="lsos-status" hidden></span></div>'
      + '<div class="lsos-btns"><button type="button" class="lsos-btn lsos-yes" data-consent="granted">同意分析</button>'
      + '<button type="button" class="lsos-btn lsos-no" data-consent="denied">不同意</button></div>';
    document.body.appendChild(bar);
    return bar;
  }
  function showBar(){ try{ buildBar(); refreshStatus(); bar.hidden = false; }catch(_){} }
  function hideBar(){ try{ if(bar) bar.hidden = true; }catch(_){} }

  function setConsent(c){
    consent = c;
    saveConsent(c);
    if(c === "granted") loadGA(); else stopGA();
    refreshStatus();
  }

  /* 點「同意／不同意」與「分析 Cookie 設定」（用事件委派，按鈕在哪裡都有效） */
  document.addEventListener("click", function(e){
    try{
      var t = e.target && e.target.closest ? e.target : null; if(!t) return;
      var b = t.closest("[data-consent]");
      if(b){
        var c = b.getAttribute("data-consent");
        if(c === "granted" || c === "denied"){ setConsent(c); hideBar(); }
        return;
      }
      var o = t.closest("[data-consent-open]");
      if(o){ e.preventDefault(); showBar(); try{ bar.querySelector(".lsos-yes").focus({preventScroll:true}); }catch(_){} }
    }catch(_){}
  });

  /* ---------- 開始 ---------- */
  consent = readConsent();
  if(consent === "granted") loadGA();
  function init(){
    refreshStatus();
    if(consent === null){
      /* 瀏覽器開啟「全球隱私控制（GPC）」的人，視為不同意，不打擾 */
      if(navigator.globalPrivacyControl === true){ consent = "denied"; refreshStatus(); return; }
      showBar();
    }
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

  window.LifeSOSAnalytics = {
    track: track,
    openSettings: showBar,
    getConsent: function(){ return consent; },
    measurementId: GA_ID
  };
})();
