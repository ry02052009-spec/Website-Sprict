<!DOCTYPE html>
<html lang="vi"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lấy nội dung</title>
<style>
:root{--bg:#0f1117;--card:#181b24;--text:#e8eaf0;--muted:#8b90a0;--accent:#6c7bff;--ok:#2ecc71}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--bg);color:var(--text);font-family:system-ui,sans-serif;padding:16px}
.card{width:100%;max-width:480px;background:var(--card);border-radius:16px;padding:28px;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.4)}
h2{margin:0 0 6px}.muted{color:var(--muted);font-size:14px;white-space:pre-line}
.steps{display:flex;gap:6px;margin:20px 0}
.dot{flex:1;height:6px;border-radius:3px;background:#2a2e3b}.dot.on{background:var(--accent)}.dot.done{background:var(--ok)}
.bar{height:8px;background:#2a2e3b;border-radius:4px;overflow:hidden;margin:12px 0;display:none}
.bar i{display:block;height:100%;width:0;background:var(--accent);transition:width 1s linear}
button{width:100%;padding:14px;border:0;border-radius:10px;background:var(--accent);color:#fff;font-size:16px;font-weight:600;cursor:pointer;margin-top:10px}
button:disabled{background:#2a2e3b;color:var(--muted);cursor:not-allowed}
button.g{background:#2a2e3b}
input,textarea{width:100%;margin-top:12px;background:#0f1117;color:var(--text);border:1px solid #2a2e3b;border-radius:10px;padding:10px;font-family:monospace}
textarea{height:170px}
.err{color:#ff6b6b;margin-top:12px;font-size:14px}
#cnt{font-size:34px;font-weight:700;margin:8px 0;display:none}
</style></head><body>
<div class="card">
  <h2 id="title">Lấy nội dung</h2>
  <div class="muted" id="desc"></div>
  <div class="steps" id="steps"></div>
  <div id="cnt"></div>
  <div class="bar" id="bar"><i id="fill"></i></div>
  <div class="muted" id="msg">Bấm nút bên dưới để bắt đầu.</div>
  <input id="pw" type="password" placeholder="Mật khẩu nội dung" hidden>
  <button id="btn">Bắt đầu</button>
  <textarea id="out" hidden readonly></textarea>
  <button class="g" id="copy" hidden>Copy nội dung</button>
  <div class="err" id="err"></div>
</div>
<script>
const $=(i)=>document.getElementById(i);
const m=location.pathname.match(/^\/s\/([^/]+)/);
const id=m?decodeURIComponent(m[1]):(new URLSearchParams(location.search).get("id")||"");
let token=null,steps=[],total=1,cur=0,pauseHidden=false,btnText="";

function draw(){$("steps").innerHTML=Array.from({length:total},(_,i)=>`<div class="dot ${i<cur?"done":i===cur?"on":""}"></div>`).join("");}
async function call(b){
  const r=await fetch("/api/step",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,...b})});
  const d=await r.json();if(!r.ok)throw new Error(d.error||"Có lỗi");return d;
}
function countdown(sec){
  return new Promise((ok)=>{
    let t=sec;$("cnt").style.display="block";$("bar").style.display="block";
    const upd=()=>{$("cnt").textContent=t+"s";$("fill").style.width=((sec-t)/sec*100)+"%";};
    upd();
    const x=setInterval(()=>{
      if(pauseHidden&&document.hidden){$("msg").textContent="Hãy quay lại tab này để tiếp tục đếm.";return;}
      $("msg").textContent="Bước "+(cur+1)+"/"+total+": vui lòng đợi...";
      t--;upd();
      if(t<=0){clearInterval(x);$("cnt").style.display="none";$("bar").style.display="none";ok();}
    },1000);
  });
}
function label(){
  const s=steps[cur];
  return (s&&s.label)||(s&&s.type==="link"?"Mở link & bắt đầu đếm":"Bắt đầu đếm");
}
$("btn").onclick=async()=>{
  $("err").textContent="";$("btn").disabled=true;
  try{
    if(!token){
      const d=await call({});
      token=d.token;steps=d.steps;total=d.total;pauseHidden=d.pauseHidden;btnText=d.btnText;
      $("title").textContent=d.title;$("desc").textContent=d.desc||"";
      document.documentElement.style.setProperty("--accent",d.color||"#6c7bff");
      if(d.needsPassword)$("pw").hidden=false;
      draw();
    }
    const s=steps[cur];
    if(s.type==="link"&&s.url)window.open(s.url,"_blank","noopener");
    await countdown(s.wait);
    const d=await call({token,password:$("pw").value});
    cur++;draw();
    if(d.done){
      $("pw").hidden=true;
      if(d.type==="redirect"){
        $("msg").textContent="Hoàn tất! Đang chuyển hướng...";
        $("btn").textContent=btnText||"Mở link ngay";$("btn").disabled=false;
        $("btn").onclick=()=>{location.href=d.content;};
        setTimeout(()=>{location.href=d.content;},1500);
      }else{
        $("btn").hidden=true;
        $("msg").textContent="Hoàn tất! Nội dung của bạn:";
        $("out").hidden=false;$("out").value=d.content;$("copy").hidden=false;
        $("copy").onclick=()=>{navigator.clipboard.writeText(d.content);$("copy").textContent="Đã copy!";};
      }
    }else{
      token=d.token;$("msg").textContent="Xong bước "+cur+"/"+total+".";
      $("btn").textContent=(btnText&&cur===total-1)?btnText:label();$("btn").disabled=false;
    }
  }catch(e){$("err").textContent=e.message;$("btn").disabled=false;}
};
if(!id){$("err").textContent="Thiếu mã link.";$("btn").disabled=true;}
</script></body></html>
