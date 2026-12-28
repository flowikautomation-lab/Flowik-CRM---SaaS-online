import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const TRACKING_KEY_REGEX = /^[a-f0-9]{24,128}$/i;

const JS_HEADERS = {
  "Content-Type": "application/javascript; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Cross-Origin-Resource-Policy": "cross-origin",
  "Cache-Control": "public, max-age=300",
};

export async function GET(request: NextRequest) {
  const key = (request.nextUrl.searchParams.get("key") || "").trim();
  if (!key || !TRACKING_KEY_REGEX.test(key)) {
    return new NextResponse("/* flowik pixel: chave invalida */\n", {
      status: 404,
      headers: JS_HEADERS,
    });
  }

  const supabase = createSupabaseAdminClient();
  if (supabase) {
    const { data: offer } = await supabase
      .from("offers")
      .select("id, ativo")
      .eq("tracking_key", key)
      .maybeSingle();

    if (!offer || !offer.ativo) {
      return new NextResponse("/* flowik pixel: oferta inativa ou nao encontrada */\n", {
        status: 404,
        headers: JS_HEADERS,
      });
    }
  }

  const endpoint = `${request.nextUrl.origin}/api/offers/events`;
  const keyLiteral = JSON.stringify(key);
  const endpointLiteral = JSON.stringify(endpoint);
  const storageSuffix = key.slice(0, 12);

  const script = `(function(){
  if(window.__fwkPixel_${storageSuffix})return;
  window.__fwkPixel_${storageSuffix}=true;

  var KEY=${keyLiteral};
  var ENDPOINT=${endpointLiteral};
  var VID_KEY='fwk_vid_${storageSuffix}';
  var ATTR_KEY='fwk_attr_${storageSuffix}';
  var PARAMS=['utm_source','utm_medium','utm_campaign','utm_content','utm_term','ad_id','adset_id','campaign_id','fbclid'];

  function genId(){
    try{
      if(window.crypto&&crypto.randomUUID)return 'v_'+crypto.randomUUID().replace(/-/g,'');
    }catch(e){}
    return 'v_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,12);
  }

  function readStorage(k){
    try{return localStorage.getItem(k);}catch(e){}
    try{
      var m=document.cookie.match(new RegExp('(?:^|; )'+k+'=([^;]*)'));
      return m?decodeURIComponent(m[1]):null;
    }catch(e){}
    return null;
  }

  function writeStorage(k,v){
    try{localStorage.setItem(k,v);}catch(e){}
    try{document.cookie=k+'='+encodeURIComponent(v)+'; path=/; max-age=15552000; SameSite=Lax';}catch(e){}
  }

  var visitorId=null;
  var attr={};
  var leadData={};
  var pageStartMs=Date.now();
  var maxScroll=0;
  var sentScroll={};
  var started=false;
  var CONSENT_KEY='flowik_cookie_consent';
  var PREFS_KEY='flowik_cookie_prefs';

  function hasCookieConsent(){
    try{
      var s=document.currentScript;
      if(s&&s.getAttribute&&s.getAttribute('data-consent')==='granted')return true;
    }catch(e){}
    try{
      var raw=localStorage.getItem(PREFS_KEY);
      if(raw){
        var p=JSON.parse(raw);
        if(p&&p.analytics===true)return true;
        if(p&&p.analytics===false)return false;
      }
    }catch(e){}
    try{
      if(localStorage.getItem(CONSENT_KEY)==='all')return true;
      if(localStorage.getItem(CONSENT_KEY)==='essential')return false;
    }catch(e){}
    try{
      var m=document.cookie.match(/(?:^|; )flowik_cookie_consent=([^;]*)/);
      if(m){
        var v=decodeURIComponent(m[1]);
        if(v==='all')return true;
        if(v==='essential')return false;
      }
    }catch(e){}
    return false;
  }

  function clearPixelStorage(){
    try{localStorage.removeItem(VID_KEY);localStorage.removeItem(ATTR_KEY);}catch(e){}
    try{
      document.cookie=VID_KEY+'=; path=/; max-age=0; SameSite=Lax';
      document.cookie=ATTR_KEY+'=; path=/; max-age=0; SameSite=Lax';
    }catch(e){}
    visitorId=null;
    attr={};
  }

  function ensureIdentity(){
    if(!consentGranted)return null;
    if(!visitorId){
      visitorId=readStorage(VID_KEY);
      if(!visitorId){visitorId=genId();writeStorage(VID_KEY,visitorId);}
    }
    return visitorId;
  }

  // Strict LGPD / ANPD default: NEVER track or write cookies/localStorage before explicit opt-in consent
  var consentGranted=hasCookieConsent();
  if(consentGranted){
    ensureIdentity();
    attr=captureAttribution();
  }

  function captureAttribution(){
    if(!consentGranted)return {};
    var saved={};
    try{saved=JSON.parse(readStorage(ATTR_KEY)||'{}')||{};}catch(e){saved={};}
    var sp;
    try{sp=new URLSearchParams(window.location.search||'');}catch(e){return saved;}
    var changed=false;
    for(var i=0;i<PARAMS.length;i++){
      var p=PARAMS[i];
      var val=sp.get(p);
      if(val&&!saved[p]){saved[p]=val;changed=true;}
    }
    if(changed){writeStorage(ATTR_KEY,JSON.stringify(saved));}
    return saved;
  }

  function currentPageMeta(){
    var path='/';
    try{path=window.location.pathname||'/';}catch(e){}
    var title='';
    try{title=String(document.title||'').slice(0,140);}catch(e){}
    return {
      page_path:path,
      page_title:title,
      max_scroll:maxScroll,
      time_on_page_sec:Math.max(0,Math.round((Date.now()-pageStartMs)/1000))
    };
  }

  function send(eventName,extra){
    if(!eventName||!consentGranted)return;
    var vid=ensureIdentity();
    if(!vid)return;
    extra=extra||{};
    var curAttr=captureAttribution();
    var meta=currentPageMeta();
    var props={};
    var src=extra.properties||extra;
    if(src&&typeof src==='object'){
      for(var k in src){
        if(Object.prototype.hasOwnProperty.call(src,k)){props[k]=src[k];}
      }
    }
    if(!props.page_path)props.page_path=meta.page_path;
    if(!props.page_title&&meta.page_title)props.page_title=meta.page_title;
    if(typeof props.max_scroll==='undefined')props.max_scroll=meta.max_scroll;
    if(typeof props.time_on_page_sec==='undefined')props.time_on_page_sec=meta.time_on_page_sec;

    var payload={
      key:KEY,
      visitor_id:vid,
      event_name:String(eventName),
      page_url:window.location.href,
      referrer:document.referrer||'',
      utm_source:curAttr.utm_source||attr.utm_source||'',
      utm_medium:curAttr.utm_medium||attr.utm_medium||'',
      utm_campaign:curAttr.utm_campaign||attr.utm_campaign||'',
      utm_content:curAttr.utm_content||attr.utm_content||'',
      utm_term:curAttr.utm_term||attr.utm_term||'',
      ad_id:curAttr.ad_id||attr.ad_id||'',
      adset_id:curAttr.adset_id||attr.adset_id||'',
      campaign_id:curAttr.campaign_id||attr.campaign_id||'',
      fbclid:curAttr.fbclid||attr.fbclid||'',
      lead_nome:extra.nome||extra.name||leadData.nome||'',
      lead_email:extra.email||leadData.email||'',
      lead_telefone:extra.telefone||extra.phone||leadData.telefone||'',
      properties:props
    };
    var body=JSON.stringify(payload);
    try{
      if(navigator.sendBeacon){
        var blob=new Blob([body],{type:'text/plain;charset=UTF-8'});
        if(navigator.sendBeacon(ENDPOINT,blob))return;
      }
    }catch(e){}
    try{
      fetch(ENDPOINT,{
        method:'POST',
        headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:body,
        keepalive:true,
        mode:'cors'
      }).catch(function(){});
    }catch(e){}
  }

  window.flowikTrack=send;
  window.flowikIdentify=function(info){
    info=info||{};
    if(info.nome||info.name)leadData.nome=String(info.nome||info.name);
    if(info.email)leadData.email=String(info.email);
    if(info.telefone||info.phone)leadData.telefone=String(info.telefone||info.phone);
    send('identify',info);
  };
  window.flowikSetConsent=function(accepted){
    consentGranted=Boolean(accepted);
    if(consentGranted){
      ensureIdentity();
      attr=captureAttribution();
      if(!started)startTracking();
    }else{
      started=false;
      try{clearInterval(hbTimer);}catch(e){}
      clearPixelStorage();
    }
  };
  window.addEventListener('flowik:cookie-consent',function(ev){
    var ok=Boolean(ev&&ev.detail&&ev.detail.accepted);
    window.flowikSetConsent(ok);
  });

  function calcScroll(){
    try{
      var doc=document.documentElement;
      var body=document.body||{};
      var scrollTop=window.scrollY||doc.scrollTop||body.scrollTop||0;
      var viewH=window.innerHeight||doc.clientHeight||0;
      var totalH=Math.max(doc.scrollHeight||0,body.scrollHeight||0);
      if(totalH<=viewH+20)return 100;
      return Math.max(0,Math.min(100,Math.round(((scrollTop+viewH)/totalH)*100)));
    }catch(e){return 0;}
  }

  var scrollTimer=null;
  function onScroll(){
    if(scrollTimer)return;
    scrollTimer=setTimeout(function(){
      scrollTimer=null;
      var pct=calcScroll();
      if(pct>maxScroll)maxScroll=pct;
      var milestones=[50,90];
      for(var i=0;i<milestones.length;i++){
        var m=milestones[i];
        if(pct>=m&&!sentScroll[m]){
          sentScroll[m]=true;
          send('scroll_depth',{properties:{scroll_pct:m,page_path:window.location.pathname||'/'}});
        }
      }
    },450);
  }
  try{window.addEventListener('scroll',onScroll,{passive:true});}catch(e){}

  // Auto-track meaningful CTA clicks (buttons and links)
  function onClick(ev){
    try{
      var el=ev.target;
      while(el&&el!==document.body){
        var tag=(el.tagName||'').toUpperCase();
        if(tag==='A'||tag==='BUTTON'||(el.getAttribute&&el.getAttribute('role')==='button')){
          var label=String(el.getAttribute('aria-label')||el.innerText||el.textContent||'').replace(/\\s+/g,' ').trim().slice(0,80);
          var href=tag==='A'?String(el.getAttribute('href')||'').slice(0,240):'';
          if(label||href){
            send('cta_click',{properties:{label:label,href:href,page_path:window.location.pathname||'/'}});
          }
          break;
        }
        el=el.parentElement;
      }
    }catch(e){}
  }
  try{document.addEventListener('click',onClick,true);}catch(e){}

  // Auto-track non-sensitive lead form submissions (never reads passwords or card numbers)
  function onSubmit(ev){
    try{
      var form=ev.target;
      if(!form||!form.querySelectorAll)return;
      var inputs=form.querySelectorAll('input,textarea');
      var info={};
      for(var i=0;i<inputs.length;i++){
        var inp=inputs[i];
        var type=String(inp.type||'text').toLowerCase();
        if(type==='password'||type==='hidden')continue;
        var hint=(String(inp.name||'')+' '+String(inp.id||'')+' '+String(inp.placeholder||'')+' '+String(inp.autocomplete||'')).toLowerCase();
        if(/card|cartao|cvv|cvc|cc-|senha|password/.test(hint))continue;
        var val=String(inp.value||'').trim();
        if(!val)continue;
        if(!info.email&&(type==='email'||/e-?mail/.test(hint)))info.email=val.slice(0,180);
        else if(!info.telefone&&(type==='tel'||/tel|phone|whats|cel|fone/.test(hint)))info.telefone=val.slice(0,40);
        else if(!info.nome&&/nome|name|fullname/.test(hint))info.nome=val.slice(0,120);
      }
      if(info.nome)leadData.nome=info.nome;
      if(info.email)leadData.email=info.email;
      if(info.telefone)leadData.telefone=info.telefone;
      send('lead_form',{
        nome:info.nome||'',
        email:info.email||'',
        telefone:info.telefone||'',
        properties:{form_id:String(form.id||form.getAttribute('name')||'').slice(0,80),page_path:window.location.pathname||'/'}
      });
    }catch(e){}
  }
  try{document.addEventListener('submit',onSubmit,true);}catch(e){}

  // Initial page_view (only starts once cookies & terms consent is granted when required)
  var hbTimer=null;
  function startTracking(){
    if(started||!consentGranted)return;
    started=true;
    pageStartMs=Date.now();
    send('page_view');
    hbTimer=setInterval(function(){
      if(consentGranted&&(!document.visibilityState||document.visibilityState==='visible')){
        send('heartbeat');
      }
    },30000);
  }
  if(consentGranted){
    startTracking();
  }
  function onLeave(){
    try{clearInterval(hbTimer);}catch(e){}
    var secs=Math.max(0,Math.round((Date.now()-pageStartMs)/1000));
    if(secs>=2){
      send('page_exit',{properties:{time_on_page_sec:secs,max_scroll:maxScroll,page_path:window.location.pathname||'/'}});
    }
  }
  try{
    window.addEventListener('pagehide',onLeave);
  }catch(e){}

  var lastUrl=window.location.href;
  function onNav(){
    if(window.location.href!==lastUrl){
      var prevSecs=Math.max(0,Math.round((Date.now()-pageStartMs)/1000));
      if(prevSecs>=2){
        send('page_exit',{properties:{time_on_page_sec:prevSecs,max_scroll:maxScroll}});
      }
      lastUrl=window.location.href;
      pageStartMs=Date.now();
      maxScroll=0;
      sentScroll={};
      setTimeout(function(){send('page_view');},120);
    }
  }
  try{
    var origPush=history.pushState;
    history.pushState=function(){origPush.apply(history,arguments);onNav();};
    var origReplace=history.replaceState;
    history.replaceState=function(){origReplace.apply(history,arguments);onNav();};
    window.addEventListener('popstate',onNav);
  }catch(e){}
})();\n`;

  return new NextResponse(script, { status: 200, headers: JS_HEADERS });
}
