/* Art by Zi: landing page, gallery, viewer and contact form. */
(function(){
"use strict";
var ART=window.ART,CONTACT=window.CONTACT||{};
var $=function(s){return document.querySelector(s)};
function el(t,c,h){var e=document.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e}
function dims(a){return a.size.replace(" by "," \u00d7 ").replace(" inches"," in")}
function spec(a){return dims(a)+" \u00b7 "+a.medium}
$("#yr").textContent=new Date().getFullYear();

/* ---------- stages: continuous pan and zoom with a smoothed, overlapping crossfade ---------- */
var reduce=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
var STAGES=[],last=0;
function ease(t){return .5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,t)))}
function makeStage(o){
  var st={S:[],cur:-1,nextAt:0,visible:true,W:1,H:1,o:o};
  ART.forEach(function(a,i){
    var ps=el("div","ps"),im=new Image();
    im.src="img/"+a.id+".jpg";im.alt="";im.width=a.w;im.height=a.h;im.decoding="async";
    ps.appendChild(im);o.host.insertBefore(ps,o.host.firstChild);
    var s={ps:ps,im:im,a:a,path:a[o.pk],start:-1e9,tgt:0,o1:0,o:0,bd:null};
    if(o.bd){s.bd=new Image();s.bd.src=im.src;s.bd.alt="";o.bd.appendChild(s.bd)}
    st.S.push(s);if(o.onBuild)o.onBuild(i,s);
  });
  st.measure=function(){st.W=o.host.clientWidth||1;st.H=o.host.clientHeight||1};
  st.go=function(i,manual){
    var now=performance.now(),prev=st.cur>=0?st.S[st.cur]:null;
    if(prev)prev.tgt=0;
    st.cur=i;var s=st.S[i];
    if(s.o<.05)s.start=now;
    s.tgt=1;st.nextAt=now+o.period+(manual?3500:0);
    if(o.onGo)o.onGo(i,prev,s,st);
  };
  st.measure();window.addEventListener("resize",st.measure);
  if("ResizeObserver" in window)new ResizeObserver(st.measure).observe(o.host);
  if("IntersectionObserver" in window)new IntersectionObserver(function(e){st.visible=e[0].isIntersecting}).observe(o.watch);
  st.go(o.start||0,false);
  STAGES.push(st);return st;
}
function tick(now){
  requestAnimationFrame(tick);
  var dt=Math.min(100,now-(last||now));last=now;
  var k=1-Math.exp(-dt/950);
  STAGES.forEach(function(st){
    if(!st.visible&&st.S[st.cur].o>.98){st.nextAt+=dt;st.S[st.cur].start+=dt;return}
    if(now>=st.nextAt)st.go((st.cur+1)%st.S.length,false);
    for(var i=0;i<st.S.length;i++){
      var s=st.S[i];
      s.o1+=(s.tgt-s.o1)*k;s.o+=(s.o1-s.o)*k;
      if(s.o<.003&&s.tgt===0){if(s.ps.style.opacity!=="0"){s.ps.style.opacity="0";if(s.bd)s.bd.style.opacity="0"}continue}
      s.ps.style.opacity=s.o;if(s.bd)s.bd.style.opacity=s.o;
      var a=s.a,p=s.path,m=reduce?.5:ease((now-s.start)/st.o.life);
      var fx=p[0]+(p[3]-p[0])*m,fy=p[1]+(p[4]-p[1])*m,z=p[2]+(p[5]-p[2])*m;
      var sc=Math.max(st.W/a.w,st.H/a.h)*z,dw=a.w*sc,dh=a.h*sc;
      var x=Math.min(0,Math.max(st.W-dw,st.W/2-fx*dw)),y=Math.min(0,Math.max(st.H-dh,st.H/2-fy*dh));
      s.im.style.transform="translate3d("+x.toFixed(2)+"px,"+y.toFixed(2)+"px,0) scale("+sc.toFixed(4)+")";
    }
    if(st.o.onFrame)st.o.onFrame(st,now);
  });
}

/* hero: full-bleed painting, one statement word, thumbnails to jump */
var hero=$("#home"),words=$("#words"),thumbs=$("#thumbs");
var sr=el("h1","","Art by Zi. Multi-media acrylic collage paintings.");
sr.style.cssText="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap";
words.parentNode.insertBefore(sr,words);
var HERO_PERIOD=13000;
var heroStage=makeStage({host:$("#hbg"),pk:"bgp",period:HERO_PERIOD,life:HERO_PERIOD+4800,watch:hero,start:0,
  onBuild:function(i,s){
    var a=s.a,tx=el("div","tx");
    var chars=a.word.split("").map(function(c,k){return "<span style='--i:"+k+"'>"+c+"</span>"}).join("");
    tx.innerHTML="<span class='word'>"+chars+"</span><p class='phrase'>\u201c"+a.phrase+"\u201d</p>";
    tx.setAttribute("aria-hidden","true");words.appendChild(tx);
    var pb=el("button");pb.type="button";pb.setAttribute("aria-label","Show "+a.title);
    pb.style.backgroundImage="url(img/"+a.id+".jpg)";
    pb.onclick=function(){heroStage.go(i,true)};thumbs.appendChild(pb);
    s.tx=tx;s.pb=pb;
  },
  onGo:function(i,prev,s,st){
    if(prev){prev.tx.classList.remove("on");prev.tx.classList.add("gone");prev.pb.classList.remove("on");
      (function(t){setTimeout(function(){t.classList.remove("gone")},2200)})(prev.tx)}
    s.tx.classList.remove("gone");s.tx.classList.add("on");s.pb.classList.add("on");
    hero.style.setProperty("--tint",s.a.tint);
    $("#cap-t").textContent=s.a.title;$("#cap-m").textContent=dims(s.a)+" \u00b7 "+s.a.price;
    st.S.forEach(function(x){x.pb.style.setProperty("--p",0)});
  },
  onFrame:function(st,now){var s=st.S[st.cur];s.pb.style.setProperty("--p",Math.min(1,(now-s.start)/HERO_PERIOD).toFixed(3))}
});
$("#cap-v").onclick=function(){openLb(heroStage.cur)};

/* statement: full-bleed slow art behind the glass card */
var stmt=$("#statement");
var stmtStage=makeStage({host:$("#sbg"),pk:"bgp",period:16000,life:21000,watch:stmt,start:3,
  onGo:function(i,prev,s){
    stmt.style.setProperty("--tint",s.a.tint);
  }
});
requestAnimationFrame(tick);

/* ---------- gallery ---------- */
var wall=$("#wall");
ART.forEach(function(a,i){
  var f=el("figure","piece"),b=el("button","frame");
  b.type="button";b.setAttribute("aria-label","View "+a.title+" larger");
  var im=new Image();im.src="img/"+a.id+".jpg";im.alt=a.alt;im.loading="lazy";
  b.appendChild(im);b.onclick=function(){openLb(i)};
  f.appendChild(b);
  f.appendChild(el("figcaption","","<h3>"+a.title+"</h3><span class='meta'>"+spec(a)+"</span><span class='price'>"+a.price+"</span>"));
  wall.appendChild(f);
});

/* ---------- lightbox ---------- */
var lb=$("#lb"),li=-1,lastFocus=null;
function fill(i){
  li=(i+ART.length)%ART.length;var a=ART[li];
  $("#lb-img").src="img/"+a.id+".jpg";$("#lb-img").alt=a.alt;
  $("#lb-title").textContent=a.title;$("#lb-meta").textContent=spec(a);$("#lb-price").textContent=a.price;
}
function openLb(i){lastFocus=document.activeElement;fill(i);lb.classList.add("open");document.documentElement.style.overflow="hidden";$("#lb-x").focus()}
function closeLb(){lb.classList.remove("open");document.documentElement.style.overflow="";if(lastFocus)lastFocus.focus()}
$("#lb-x").onclick=closeLb;
$("#lb-prev").onclick=function(){fill(li-1)};
$("#lb-next").onclick=function(){fill(li+1)};
lb.addEventListener("click",function(e){if(e.target===lb||e.target.classList.contains("stage"))closeLb()});
$("#lb-ask").onclick=function(){var id=ART[li].id;closeLb();$("#f-piece").value=id;location.hash="contact";setTimeout(function(){$("#f-msg").focus({preventScroll:true})},500)};
document.addEventListener("keydown",function(e){
  if(!lb.classList.contains("open"))return;
  if(e.key==="Escape")closeLb();
  if(e.key==="ArrowLeft")fill(li-1);
  if(e.key==="ArrowRight")fill(li+1);
});

/* ---------- contact ---------- */
var sel=$("#f-piece");
sel.appendChild(new Option("General question",""));
ART.forEach(function(a){sel.appendChild(new Option(a.title+" ("+a.price+")",a.id))});
var det=$("#details");
function row(k,v){det.appendChild(el("div","","<dt>"+k+"</dt><dd>"+v+"</dd>"))}
if(CONTACT.email)row("Email",CONTACT.email);
if(CONTACT.instagram)row("Instagram",CONTACT.instagram);
if(CONTACT.location)row("Studio",CONTACT.location);
if(!det.children.length)det.hidden=true;
$("#formnote").textContent=CONTACT.email?"Copy your inquiry, then paste it into an email to "+CONTACT.email+".":"Copy your inquiry and send it to the artist by email. Her address will be listed here soon.";
$("#form").addEventListener("submit",function(e){
  e.preventDefault();
  var a=ART.filter(function(x){return x.id===sel.value})[0];
  var txt="Inquiry for Art by Zi\n"+(a?"Painting: "+a.title+" ("+a.price+")\n":"")+"From: "+($("#f-name").value||"(name)")+" <"+($("#f-email").value||"email")+">\n\n"+($("#f-msg").value||"");
  var st=$("#status");
  function ok(){st.textContent="Copied. Paste it into an email to send."}
  function no(){var t=$("#f-msg");t.value=txt;t.select();st.textContent="Select and copy the text above to send."}
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(ok,no)}else no();
});
})();
