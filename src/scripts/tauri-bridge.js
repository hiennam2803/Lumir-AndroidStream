/* Cầu nối Tauri ⇄ UI. Toàn bộ UI vẫn chạy được trong trình duyệt thường (không có __TAURI__). */
(function(){
 const T=window.__TAURI__;
 if(!T||!T.window)return;
 const root=document.documentElement;
 root.classList.add("tauri");

 document.addEventListener("DOMContentLoaded",function(){
  const win=T.window.getCurrentWindow();
  const fail=function(e){console.error("[LUMIR] window api:",e);if(typeof toast==="function")toast("Window action failed")};
  const head=document.querySelector("header");
  if(!head)return;
  const skip=function(e){return e.target.closest("button,.seg,.sys,select,input")};

  /* Header tự vẽ (decorations:false): kéo bằng vùng trống, nhấp đúp để phóng to/thu lại */
  head.addEventListener("mousedown",function(e){
   if(e.button!==0||e.detail>1||skip(e))return;
   win.startDragging().catch(fail);
  });
  head.addEventListener("dblclick",function(e){
   if(skip(e))return;
   win.toggleMaximize().catch(fail);
  });

  /* Thiết kế mới không có nút cửa sổ: thêm Thu nhỏ / Phóng to / Đóng vào cuối .hr */
  const hr=head.querySelector(".hr");
  let maxBtn=null;
  if(hr){
   const mk=function(cls,title,inner,fn){
    const b=document.createElement("button");
    b.className="btn ico ghost wc "+cls;b.title=title;b.setAttribute("aria-label",title);
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+inner+'</svg>';
    b.addEventListener("click",function(){fn().catch(fail)});
    hr.appendChild(b);return b;
   };
   const sep=document.createElement("span");sep.className="wsep";hr.appendChild(sep);
   mk("wc-min","Minimize",'<path d="M5 12h14"/>',function(){return win.minimize()});
   /* hai icon: ô vuông (phóng to) và hai ô chồng nhau (thu lại); CSS ẩn/hiện theo html.max */
   maxBtn=mk("wc-max","Maximize",
    '<rect class="i-max" x="5.5" y="5.5" width="13" height="13" rx="1.5"/>'+
    '<g class="i-res"><rect x="5.5" y="9" width="9.5" height="9.5" rx="1.5"/><path d="M9 9V6.5A1.5 1.5 0 0 1 10.5 5H17.5A1.5 1.5 0 0 1 19 6.5V13.5A1.5 1.5 0 0 1 17.5 15H15"/></g>',
    function(){return win.toggleMaximize()});
   mk("wc-x","Close",'<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',function(){return win.close()});
   /* nút vừa được thêm sau khi main.js đã dịch giao diện → dịch lại tooltip/aria-label */
   if(typeof applyStatic==="function")applyStatic();
  }

  /* Khi phóng to: bỏ bo góc để không lộ góc trong suốt; đổi tooltip Maximize ⇄ Restore */
  const sync=function(){win.isMaximized().then(function(m){
   root.classList.toggle("max",m);
   if(maxBtn){
    const k=m?"Restore":"Maximize";
    maxBtn.dataset.oT=k;maxBtn.dataset.oA=k;   /* khoá gốc (tiếng Anh) để applyStatic dịch lại đúng */
    maxBtn.title=k;maxBtn.setAttribute("aria-label",k);
    if(typeof applyStatic==="function")applyStatic();
   }
  }).catch(function(){})};
  win.onResized(sync).catch(function(){});sync();

  /* Cảm giác app desktop: tắt menu chuột phải mặc định của WebView (F12 vẫn mở devtools khi dev) */
  document.addEventListener("contextmenu",function(e){e.preventDefault()});
 });
})();
