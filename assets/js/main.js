/* Art by Zi: landing page, gallery, viewer and contact form.
   Content (works, statement, contact details) is read from content/site.json at page load,
   so changing it never needs a rebuild. assets/js/config.js can point contentUrl at another
   place (a CDN, her own domain); if that fails the copy in this repo is used. */
(function(){
"use strict";
var CFG=window.SITE||{};
function getJSON(u){return fetch(u,{cache:"no-cache"}).then(function(r){if(!r.ok)throw new Error(u+" "+r.status);return r.json()})}
function ok(d){var st=d&&d.statement;if(!d||!Array.isArray(d.works)||!d.works.length||(st&&st.paragraphs&&!Array.isArray(st.paragraphs)))throw new Error("site.json has the wrong shape");return d}
var base=CFG.contentUrl||"content/";if(!/\/$/.test(base))base+="/";
getJSON(base+"site.json").then(function(d){return[ok(d),base]}).catch(function(){
  base="content/";return getJSON(base+"site.json").then(function(d){return[ok(d),base]})
}).then(function(x){boot(x[0],x[1])},function(){document.documentElement.classList.add("nocontent")});

function boot(D,BASE){
var ART=D.works||[],CONTACT=D.site||{},ST=D.statement||{},CT=D.contact||{};
var FEAT=(Array.isArray(D.featured)?D.featured:[]).map(function(id){return ART.filter(function(a){return a.id===id})[0]}).filter(Boolean);
if(!FEAT.length)FEAT=ART.slice();
var $=function(s){return document.querySelector(s)};
function el(t,c,h){var e=document.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e}
function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function img(a){return BASE+"img/"+encodeURIComponent(a.id)+".jpg"+(a.v?"?v="+encodeURIComponent(a.v):"")}
function pr(a){return a.sold?"Sold":(a.price||"")}
function dims(a){return (a.size||"").replace(" by "," \u00d7 ").replace(" inches"," in")}
function join(){return [].slice.call(arguments).filter(Boolean).join(" \u00b7 ")}
function spec(a){return join(dims(a),a.medium)}
$("#yr").textContent=new Date().getFullYear();

/* ---------- stages: continuous pan and zoom with a smoothed, overlapping crossfade ---------- */
var reduce=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
var STAGES=[],last=0;
function ease(t){return .5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,t)))}
function makeStage(o){
  var st={S:[],cur:-1,nextAt:0,visible:true,W:1,H:1,o:o};
  var LIST=o.list||ART;
  LIST.forEach(function(a,i){
    var ps=el("div","ps"),im=new Image();
    im.src=img(a);im.alt="";im.width=a.w;im.height=a.h;im.decoding="async";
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
  st.go((o.start||0)%LIST.length,false);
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
var heroStage=makeStage({list:FEAT,host:$("#hbg"),pk:"bgp",period:HERO_PERIOD,life:HERO_PERIOD+4800,watch:hero,start:0,
  onBuild:function(i,s){
    var a=s.a,tx=el("div","tx");
    var chars=(a.word||"").split("").map(function(c,k){return "<span style='--i:"+k+"'>"+esc(c)+"</span>"}).join("");
    tx.innerHTML=(a.word?"<span class='word'>"+chars+"</span>":"")+(a.phrase?"<p class='phrase'>\u201c"+esc(a.phrase)+"\u201d</p>":"");
    tx.setAttribute("aria-hidden","true");words.appendChild(tx);
    var pb=el("button");pb.type="button";pb.setAttribute("aria-label","Show "+a.title);
    pb.style.backgroundImage="url('"+img(a).replace(/['"()\\]/g,function(c){return"%"+c.charCodeAt(0).toString(16)})+"')";
    pb.onclick=function(){heroStage.go(i,true)};thumbs.appendChild(pb);
    s.tx=tx;s.pb=pb;
  },
  onGo:function(i,prev,s,st){
    if(prev){prev.tx.classList.remove("on");prev.tx.classList.add("gone");prev.pb.classList.remove("on");
      (function(t){setTimeout(function(){t.classList.remove("gone")},2200)})(prev.tx)}
    s.tx.classList.remove("gone");s.tx.classList.add("on");s.pb.classList.add("on");
    hero.style.setProperty("--tint",s.a.tint||"#e8d9b5");
    $("#cap-t").textContent=s.a.title;$("#cap-m").textContent=join(dims(s.a),pr(s.a));
    st.S.forEach(function(x){x.pb.style.setProperty("--p",0)});
  },
  onFrame:function(st,now){var s=st.S[st.cur];s.pb.style.setProperty("--p",Math.min(1,(now-s.start)/HERO_PERIOD).toFixed(3))}
});
$("#cap-v").onclick=function(){openLb(ART.indexOf(FEAT[heroStage.cur]))};

/* statement: full-bleed slow art behind the glass card */
var stmt=$("#statement");
var stmtStage=makeStage({list:FEAT,host:$("#sbg"),pk:"bgp",period:16000,life:21000,watch:stmt,start:3,
  onGo:function(i,prev,s){
    stmt.style.setProperty("--tint",s.a.tint||"#e8d9b5");
  }
});
requestAnimationFrame(tick);

/* ---------- gallery ---------- */
var wall=$("#wall");
ART.forEach(function(a,i){
  var f=el("figure","piece"),b=el("button","frame");
  b.type="button";b.setAttribute("aria-label","View "+a.title+" larger");
  var im=new Image();im.src=img(a);im.alt=a.alt||a.title;im.loading="lazy";
  b.appendChild(im);b.onclick=function(){openLb(i)};
  f.appendChild(b);
  f.appendChild(el("figcaption","","<h3>"+esc(a.title)+"</h3><span class='meta'>"+esc(spec(a))+"</span><span class='price'>"+esc(pr(a))+"</span>"));
  wall.appendChild(f);
});

/* ---------- lightbox ---------- */
var lb=$("#lb"),li=-1,lastFocus=null;
function fill(i){
  li=(i+ART.length)%ART.length;var a=ART[li];
  $("#lb-img").src=img(a);$("#lb-img").alt=a.alt||a.title;
  $("#lb-title").textContent=a.title;$("#lb-meta").textContent=spec(a);$("#lb-price").textContent=pr(a);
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

/* ---------- statement and contact copy from the content file ---------- */
if(ST.heading)$("#stmt-h").textContent=ST.heading;
$("#stmt-body").innerHTML=(ST.paragraphs||[]).map(function(t){
  return "<p>"+esc(t).replace(/\{(k[123])\|([^}]+)\}/g,"<span class='k $1'>$2</span>")+"</p>";
}).join("")+(ST.closing?"<p class='close'>"+esc(ST.closing)+"</p>":"");
if(ST.signature)$("#stmt-sig").textContent=ST.signature;
if(CT.intro)$("#contact-intro").textContent=CT.intro;

/* ---------- search and sharing fields (seo in site.json) ---------- */
(function(){
  var S=D.seo||{},ttl=S.title||CONTACT.title||"Art by Zi",desc=S.description||"";
  var share=ART.filter(function(a){return a.id===S.shareImage})[0]||FEAT[0];
  var site=(S.siteUrl||"").replace(/\/$/,"");
  function abs(u){return /^https?:/.test(u)?u:(site?site+"/"+u.replace(/^\//,""):location.origin+location.pathname.replace(/[^\/]*$/,"")+u)}
  function meta(sel,attr,val){if(!val)return;var m=document.querySelector(sel);if(!m){m=document.createElement("meta");var k=sel.match(/\[(\w+:?\w*)="([^"]+)"\]/);m.setAttribute(k[1],k[2]);document.head.appendChild(m)}m.setAttribute(attr,val)}
  document.title=ttl;
  meta('meta[name="description"]',"content",desc);
  meta('meta[name="keywords"]',"content",(S.keywords||[]).join(", "));
  meta('meta[property="og:title"]',"content",S.shareTitle||ttl);
  meta('meta[property="og:description"]',"content",desc);
  meta('meta[name="twitter:card"]',"content","summary_large_image");
  if(share)meta('meta[property="og:image"]',"content",abs(img(share)));
  if(site){meta('meta[property="og:url"]',"content",site+"/");var c=document.querySelector('link[rel="canonical"]');if(!c){c=document.createElement("link");c.rel="canonical";document.head.appendChild(c)}c.href=site+"/"}
  var ld={"@context":"https://schema.org","@graph":[
    {"@type":"Person",name:S.artistName||ST.signature||"",jobTitle:"Painter",description:desc,address:CONTACT.location?{"@type":"PostalAddress",addressLocality:CONTACT.location}:undefined,sameAs:CONTACT.instagram?[CONTACT.instagram]:undefined},
    {"@type":"ImageGallery",name:ttl,description:desc,hasPart:ART.map(function(a){
      return {"@type":"VisualArtwork",name:a.title,artMedium:a.medium||undefined,artform:"Painting",image:abs(img(a)),description:a.alt||a.title,
        offers:a.price&&!a.sold?{"@type":"Offer",price:String(a.price).replace(/[^0-9.]/g,""),priceCurrency:"USD",availability:"https://schema.org/InStock"}:undefined}})}]};
  var j=document.createElement("script");j.type="application/ld+json";j.textContent=JSON.stringify(ld);document.head.appendChild(j);
})();

/* ---------- contact ---------- */
var sel=$("#f-piece");
sel.appendChild(new Option("General question",""));
ART.forEach(function(a){sel.appendChild(new Option(a.title+(pr(a)?" ("+pr(a)+")":""),a.id))});
var det=$("#details");
function row(k,v){det.appendChild(el("div","","<dt>"+k+"</dt><dd>"+esc(v)+"</dd>"))}
if(CONTACT.instagram)row("Instagram",CONTACT.instagram);
if(CONTACT.location)row("Studio",CONTACT.location);
if(!det.children.length)det.hidden=true;
var EP=/^https:\/\/[a-z0-9]+\.lambda-url\.[a-z0-9-]+\.on\.aws\/?$/.test(CONTACT.formEndpoint||"")?CONTACT.formEndpoint:"";
$("#send").textContent="Send inquiry";
$("#formnote").textContent=EP?"Your message goes straight to the artist. Your email is used only to reply.":"The inquiry form is being switched on and will be open shortly.";
if(!EP)$("#send").disabled=true;
$("#form").addEventListener("submit",function(e){
  e.preventDefault();
  var a=ART.filter(function(x){return x.id===sel.value})[0],st=$("#status");
  var name=$("#f-name").value.trim(),mail=$("#f-email").value.trim(),msg=$("#f-msg").value.trim();
  if(!EP)return;
  {
    if(!mail||!/^[^@\s]+@[^@\s]+$/.test(mail)||!msg){st.textContent="Please add your email and a message so she can reply.";return}
    var btn=$("#send");btn.disabled=true;st.textContent="Sending\u2026";
    fetch(EP,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},
      body:JSON.stringify({name:name,email:mail,painting:a?a.title:"General question",message:msg,_gotcha:$("#f-hp").value,_subject:"Art by Zi inquiry"+(a?": "+a.title:"")})})
      .then(function(r){if(!r.ok)throw 0;st.textContent="Thank you. Your message has been sent.";$("#form").reset()})
      .catch(function(){st.textContent="Sorry, that did not send. Please try again in a little while."})
      .then(function(){btn.disabled=false});
  }
});
}
})();
