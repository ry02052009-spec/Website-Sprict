<!DOCTYPE html>
<html lang="vi"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Studio</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#0f1117;color:#e8eaf0;font-family:system-ui,sans-serif;padding:20px}
.wrap{max-width:860px;margin:auto}
.box{background:#181b24;border-radius:14px;padding:18px;margin-bottom:16px}
input,textarea,select{width:100%;background:#0f1117;color:#e8eaf0;border:1px solid #2a2e3b;border-radius:8px;padding:10px;margin:4px 0 12px;font-family:inherit}
input[type=checkbox]{width:auto;margin:0 8px 0 0}input[type=color]{padding:2px;height:40px}
textarea{min-height:90px}
label{font-size:13px;color:#8b90a0}
.cb{display:flex;align-items:center;margin:6px 0;color:#e8eaf0;font-size:14px}
button{padding:9px 14px;border:0;border-radius:8px;background:#6c7bff;color:#fff;font-weight:600;cursor:pointer}
button.g{background:#2a2e3b}button.r{background:#c0392b}button.s{padding:6px 10px;font-size:12px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
@media(max-width:640px){.grid{grid-template-columns:1fr}}
.step{background:#0f1117;border:1px solid #2a2e3b;border-radius:10px;padding:10px;margin-bottom:10px}
.step .r1{display:grid;grid-template-columns:130px 90px 1fr;gap:8px}
.step .r1 *{margin:0}
.step .r2{display:flex;gap:6px;margin-top:8px;justify-content:space-between;align-items:center;flex-wrap:wrap}
.row{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:12px 0;border-top:1px solid #2a2e3b;flex-wrap:wrap}
.row small{color:#8b90a0;display:block;margin-top:2px}
.tag{font-size:11px;padding:2px 7px;border-radius:10px;background:#2a2e3b;margin-left:6px}
.tag.on{background:#1e6b3a}.tag.off{background:#7a2a2a}
.err{color:#ff6b6b}h3{margin:0 0 12px}
.btns{display:flex;gap:6px;flex-wrap:wrap}
</style></head><body><div class="wrap">
<h2>Studio</h2>

<div class="box" id="login">
  <label>Mật khẩu quản trị</label>
  <input id="pw" type="password" onkeydown="if(event.key==='Enter')login()">
  <button onclick="login()">Đăng nhập</button>
  <div class="err" id="lerr"></div>
</div>

<div id="app" hidden>
<div class="box">
  <h3 id="ft">Đăng mới</h3>
  <div class="grid">
    <div><label>Mã cuối link (trống = tự tạo)</label><input id="slug" placeholder="vd: tool-a"></div>
    <div><label>Tiêu đề</label><input id="title"></div>
  </div>
  <label>Mô tả ngắn (hiện dưới tiêu đề)</label>
  <input id="desc">

  <h3>Các bước vượt link</h3>
  <div id="steps"></div>
  <div class="btns">
    <button class="g s" onclick="addStep('link')">+ Bước mở link</button>
    <button class="g s" onclick="addStep('wait')">+ Bước chỉ đợi</button>
  </div>
  <small style="color:#8b90a0;display:block;margin:8px 0 16px">Không thêm bước nào = 1 bước đợi 10 giây.</small>

  <h3>Nội dung nhận được ở cuối</h3>
  <div class="grid">
    <div><label>Kiểu nội dung</label>
      <select id="ctype"><option value="text">Văn bản / script / key</option><option value="redirect">Chuyển hướng tới link</option></select></div>
    <div><label>Chữ trên nút cuối (tuỳ chọn)</label><input id="btnText" placeholder="vd: Nhận ngay"></div>
  </div>
  <label>Nội dung (hoặc link nếu chọn chuyển hướng)</label>
  <textarea id="content"></textarea>

  <h3>Cài đặt nâng cao</h3>
  <div class="grid">
    <div><label>Mật khẩu mở nội dung (trống = không cần)</label><input id="pass" placeholder="để trống nếu giữ nguyên"></div>
    <div><label>Màu chủ đạo</label><input id="color" type="color" value="#6c7bff"></div>
    <div><label>Hết hạn vào (trống = không hết hạn)</label><input id="exp" type="datetime-local"></div>
    <div><label>Giới hạn số lượt nhận (0 = không giới hạn)</label><input id="maxc" type="number" min="0" value="0"></div>
  </div>
  <div class="cb"><input type="checkbox" id="enabled" checked>Bật link (tắt = người dùng không vào được)</div>
  <div class="cb"><input type="checkbox" id="pauseHidden">Tạm dừng đếm khi người dùng rời tab</div>
  <div class="cb" id="clrRow" hidden><input type="checkbox" id="clrPass">Xoá mật khẩu hiện tại</div>

  <div class="btns" style="margin-top:14px">
    <button onclick="save()">Đăng</button>
    <button class="g" onclick="resetForm()">Làm mới</button>
  </div>
  <div class="err" id="ferr"></div>
</div>

<div class="box">
  <h3>Đã đăng</h3>
  <input id="q" placeholder="Tìm theo mã hoặc tiêu đề..." oninput="renderList()">
  <div id="list"></div>
</div>
</div>

<script>
const $=(i)=>document.getElementById(i);
const esc=(s)=>String(s).replace(/[&<>"']/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let pw="",items=[],steps=[];

async function api(b){
  const r=await fetch("/api/admin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:pw,...b})});
  const d=await r.json();if(!r.ok)throw new Error(d.error);return d;
}
async function login(){
  pw=$("pw").value;
  try{await refresh();$("login").hidden=true;$("app").hidden=false;}catch(e){$("lerr").textContent=e.message;}
}
async function refresh(){items=(await api({action:"list"})).items;renderList();}

function renderList(){
  const q=$("q").value.toLowerCase();
  const arr=items.filter(it=>(it.slug+it.title).toLowerCase().includes(q));
  $("list").innerHTML=arr.map(it=>{
    const i=items.indexOf(it);
    const exp=it.expiresAt?" · hết hạn "+new Date(it.expiresAt).toLocaleString():"";
    return `<div class="row"><div>
      <b>${esc(it.title)}</b><span class="tag ${it.enabled?"on":"off"}">${it.enabled?"đang bật":"đã tắt"}</span>
      ${it.hasPassword?'<span class="tag">có mật khẩu</span>':""}
      <small>${esc(location.origin)}/s/${esc(it.slug)}</small>
      <small>${it.steps.length} bước · ${it.views} lượt xem · ${it.completes} hoàn thành${it.maxCompletes?" / "+it.maxCompletes:""}${exp}</small>
    </div><div class="btns">
      <button class="g s" onclick="copyLink('${esc(it.slug)}')">Copy link</button>
      <button class="g s" onclick="edit(${i})">Sửa</button>
      <button class="g s" onclick="dup(${i})">Nhân bản</button>
      <button class="g s" onclick="toggle(${i})">${it.enabled?"Tắt":"Bật"}</button>
      <button class="r s" onclick="del('${esc(it.slug)}')">Xoá</button>
    </div></div>`;
  }).join("")||"<small>Chưa có gì.</small>";
}

function renderSteps(){
  $("steps").innerHTML=steps.map((s,i)=>`<div class="step">
    <div class="r1">
      <select onchange="steps[${i}].type=this.value;renderSteps()">
        <option value="link" ${s.type==="link"?"selected":""}>Mở link</option>
        <option value="wait" ${s.type==="wait"?"selected":""}>Chỉ đợi</option></select>
      <input type="number" min="3" max="300" value="${s.wait}" title="Giây chờ" oninput="steps[${i}].wait=this.value">
      <input placeholder="${s.type==="link"?"https://link-cua-ban...":"(không cần link)"}" value="${esc(s.url||"")}" ${s.type==="wait"?"disabled":""} oninput="steps[${i}].url=this.value">
    </div>
    <div class="r2">
      <input style="margin:0;flex:1;min-width:160px" placeholder="Chữ trên nút của bước này (tuỳ chọn)" value="${esc(s.label||"")}" oninput="steps[${i}].label=this.value">
      <div class="btns"><span style="color:#8b90a0;font-size:12px;align-self:center">Bước ${i+1} · giây</span>
      <button class="g s" onclick="mv(${i},-1)">↑</button><button class="g s" onclick="mv(${i},1)">↓</button>
      <button class="r s" onclick="steps.splice(${i},1);renderSteps()">Xoá</button></div>
    </div></div>`).join("");
}
function addStep(t){if(steps.length>=15)return;steps.push({type:t,url:"",wait:10,label:""});renderSteps();}
function mv(i,d){const j=i+d;if(j<0||j>=steps.length)return;[steps[i],steps[j]]=[steps[j],steps[i]];renderSteps();}

function toLocal(ts){if(!ts)return"";const d=new Date(ts-new Date().getTimezoneOffset()*60000);return d.toISOString().slice(0,16);}
function fill(it,keepSlug){
  $("slug").value=keepSlug?it.slug:"";$("title").value=it.title||"";$("desc").value=it.desc||"";
  $("ctype").value=it.contentType||"text";$("btnText").value=it.btnText||"";$("content").value=it.content||"";
  $("color").value=it.color||"#6c7bff";$("exp").value=toLocal(it.expiresAt);$("maxc").value=it.maxCompletes||0;
  $("enabled").checked=it.enabled!==false;$("pauseHidden").checked=!!it.pauseHidden;
  $("pass").value="";$("clrPass").checked=false;$("clrRow").hidden=!(keepSlug&&it.hasPassword);
  steps=(it.steps||[]).map(s=>({...s}));renderSteps();
}
function edit(i){$("ft").textContent="Sửa: "+items[i].slug;fill(items[i],true);scrollTo(0,0);}
function dup(i){$("ft").textContent="Nhân bản từ: "+items[i].slug;fill(items[i],false);scrollTo(0,0);}
function resetForm(){$("ft").textContent="Đăng mới";fill({steps:[]},false);}
function copyLink(s){navigator.clipboard.writeText(location.origin+"/s/"+s);}

async function save(){
  $("ferr").textContent="";
  try{
    const item={
      slug:$("slug").value,title:$("title").value,desc:$("desc").value,
      contentType:$("ctype").value,content:$("content").value,btnText:$("btnText").value,
      color:$("color").value,expiresAt:$("exp").value?new Date($("exp").value).getTime():0,
      maxCompletes:$("maxc").value,enabled:$("enabled").checked,pauseHidden:$("pauseHidden").checked,
      password:$("pass").value,clearPassword:$("clrPass").checked,steps
    };
    const d=await api({action:"save",item});
    alert("Đã đăng: "+location.origin+"/s/"+d.slug);
    resetForm();refresh();
  }catch(e){$("ferr").textContent=e.message;}
}
async function toggle(i){
  const it=items[i];
  await api({action:"save",item:{...it,enabled:!it.enabled,password:"",clearPassword:false}});
  refresh();
}
async function del(s){if(confirm("Xoá "+s+"?")){await api({action:"delete",id:s});refresh();}}
resetForm();
</script></div></body></html>
