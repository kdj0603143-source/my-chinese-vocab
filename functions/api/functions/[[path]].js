const COOKIE = "vocab_session";
const SESSION_SECONDS = 60 * 60 * 24 * 14;

function json(data, status=200, headers={}) {
  return new Response(JSON.stringify(data), {status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...headers}});
}
function cookieValue(request,name) {
  const raw=request.headers.get("Cookie")||"";
  const item=raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="));
  return item ? item.slice(name.length+1) : "";
}
function b64url(bytes) {
  let s=""; for(const b of new Uint8Array(bytes)) s+=String.fromCharCode(b);
  return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function fromB64url(s) {
  s=s.replace(/-/g,"+").replace(/_/g,"/");
  while(s.length%4)s+="=";
  return Uint8Array.from(atob(s),c=>c.charCodeAt(0));
}
async function sign(value, secret) {
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return b64url(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value)));
}
async function makeSession(secret) {
  const payload=b64url(new TextEncoder().encode(JSON.stringify({exp:Math.floor(Date.now()/1000)+SESSION_SECONDS,nonce:crypto.randomUUID()})));
  return payload+"."+await sign(payload,secret);
}
async function validSession(request,secret) {
  const token=cookieValue(request,COOKIE);
  const [payload,sig]=token.split(".");
  if(!payload||!sig)return false;
  const expected=await sign(payload,secret);
  if(sig.length!==expected.length)return false;
  let diff=0;for(let i=0;i<sig.length;i++)diff|=sig.charCodeAt(i)^expected.charCodeAt(i);
  if(diff!==0)return false;
  try {return JSON.parse(new TextDecoder().decode(fromB64url(payload))).exp>Math.floor(Date.now()/1000);}catch{return false;}
}
function cookie(token,maxAge=SESSION_SECONDS) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
async function body(request) {try{return await request.json();}catch{return {};}}
function safeWord(row) {
  return {id:row.id,hanzi:row.hanzi,pinyin:row.pinyin,meaning:row.meaning,learned:!!row.learned,favorite:!!row.favorite,createdAt:row.created_at,updatedAt:row.updated_at};
}
export async function onRequest(context) {
  const {request,env}=context;
  const url=new URL(request.url);
  const path=url.pathname.replace(/^\/api\/?/,"").split("/").filter(Boolean);
  const method=request.method.toUpperCase();
  if(!env.DB || !env.APP_PASSWORD || !env.SESSION_SECRET) return json({error:"서버 설정이 완료되지 않았습니다. 관리자 설정을 확인해 주세요."},503);
  if(path[0]==="login" && method==="POST") {
    const data=await body(request);
    const supplied=String(data.password||"");
    // D1 기반 간단한 로그인 시도 제한: IP별 8회 / 15분
    const ip=request.headers.get("CF-Connecting-IP")||"unknown";
    const ipHash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ip));
    const ipKey=b64url(ipHash);
    const now=Date.now();
    const attempts=await env.DB.prepare("SELECT attempts, window_start FROM auth_attempts WHERE ip_hash=?").bind(ipKey).first();
    if(attempts && now-Number(attempts.window_start)<900000 && Number(attempts.attempts)>=8) {
      return json({error:"로그인 시도가 너무 많습니다. 15분 후 다시 시도해 주세요."},429);
    }
    const [a,b]=await Promise.all([
      crypto.subtle.digest("SHA-256",new TextEncoder().encode(supplied)),
      crypto.subtle.digest("SHA-256",new TextEncoder().encode(env.APP_PASSWORD))
    ]);
    const aa=new Uint8Array(a),bb=new Uint8Array(b);let diff=aa.length^bb.length;
    for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];
    if(diff!==0) {
      if(attempts && now-Number(attempts.window_start)<900000) {
        await env.DB.prepare("UPDATE auth_attempts SET attempts=attempts+1 WHERE ip_hash=?").bind(ipKey).run();
      } else {
        await env.DB.prepare("INSERT INTO auth_attempts (ip_hash,attempts,window_start) VALUES (?,1,?) ON CONFLICT(ip_hash) DO UPDATE SET attempts=1,window_start=excluded.window_start").bind(ipKey,now).run();
      }
      return json({error:"비밀번호가 올바르지 않습니다."},401);
    }
    await env.DB.prepare("DELETE FROM auth_attempts WHERE ip_hash=?").bind(ipKey).run();
    const token=await makeSession(env.SESSION_SECRET);
    return json({ok:true},200,{"Set-Cookie":cookie(token)});
  }
  if(path[0]==="logout" && method==="POST") return json({ok:true},200,{"Set-Cookie":cookie("",0)});
  if(!await validSession(request,env.SESSION_SECRET)) return json({error:"로그인이 필요합니다."},401);
  if(path[0]==="me" && method==="GET") return json({ok:true});
  if(path[0]==="words" && path.length===1 && method==="GET") {
    const {results=[]}=await env.DB.prepare("SELECT * FROM words ORDER BY created_at DESC").all();
    return json({words:results.map(safeWord)});
  }
  if(path[0]==="words" && path.length===1 && method==="POST") {
    const data=await body(request);
    const hanzi=String(data.hanzi||"").trim(),pinyin=String(data.pinyin||"").trim(),meaning=String(data.meaning||"").trim();
    if(!hanzi||!pinyin||!meaning)return json({error:"한자, 병음, 뜻을 모두 입력해 주세요."},400);
    if(hanzi.length>80||pinyin.length>120||meaning.length>160)return json({error:"입력 글자 수가 너무 깁니다."},400);
    const id=crypto.randomUUID(),now=new Date().toISOString();
    await env.DB.prepare("INSERT INTO words (id,hanzi,pinyin,meaning,learned,favorite,created_at,updated_at) VALUES (?,?,?,?,0,0,?,?)").bind(id,hanzi,pinyin,meaning,now,now).run();
    return json({ok:true,id},201);
  }
  if(path[0]==="words" && path.length===2) {
    const id=path[1];
    const existing=await env.DB.prepare("SELECT * FROM words WHERE id=?").bind(id).first();
    if(!existing)return json({error:"단어를 찾을 수 없습니다."},404);
    if(method==="DELETE") {
      await env.DB.prepare("DELETE FROM words WHERE id=?").bind(id).run();
      return json({ok:true});
    }
    if(method==="PUT") {
      const data=await body(request);
      const hanzi=String(data.hanzi||"").trim(),pinyin=String(data.pinyin||"").trim(),meaning=String(data.meaning||"").trim();
      if(!hanzi||!pinyin||!meaning)return json({error:"한자, 병음, 뜻을 모두 입력해 주세요."},400);
      if(hanzi.length>80||pinyin.length>120||meaning.length>160)return json({error:"입력 글자 수가 너무 깁니다."},400);
      await env.DB.prepare("UPDATE words SET hanzi=?,pinyin=?,meaning=?,updated_at=? WHERE id=?").bind(hanzi,pinyin,meaning,new Date().toISOString(),id).run();
      return json({ok:true});
    }
    if(method==="PATCH") {
      const data=await body(request);
      const learned=Object.hasOwn(data,"learned")?Number(!!data.learned):existing.learned;
      const favorite=Object.hasOwn(data,"favorite")?Number(!!data.favorite):existing.favorite;
      await env.DB.prepare("UPDATE words SET learned=?,favorite=?,updated_at=? WHERE id=?").bind(learned,favorite,new Date().toISOString(),id).run();
      return json({ok:true});
    }
  }
  return json({error:"요청한 주소를 찾을 수 없습니다."},404);
}