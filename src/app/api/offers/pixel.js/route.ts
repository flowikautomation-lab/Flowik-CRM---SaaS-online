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

  var visitorId=readStorage(VID_KEY);
  if(!visitorId){visitorId=genId();writeStorage(VID_KEY,visitorId);}

  function captureAttribution(){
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

  var attr=captureAttribution();
  var leadData={};

  function send(eventName,extra){
    if(!eventName)return;
    extra=extra||{};
    var curAttr=captureAttribution();
    var payload={
      key:KEY,
      visitor_id:visitorId,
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
      properties:extra.properties||extra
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

  send('page_view');

  var hbTimer=setInterval(function(){
    if(!document.visibilityState||document.visibilityState==='visible'){
      send('heartbeat');
    }
  },30000);
  function stopHb(){try{clearInterval(hbTimer);}catch(e){}}
  try{
    window.addEventListener('pagehide',stopHb);
    window.addEventListener('beforeunload',stopHb);
  }catch(e){}

  var lastUrl=window.location.href;
  function onNav(){
    if(window.location.href!==lastUrl){
      lastUrl=window.location.href;
      send('page_view');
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
