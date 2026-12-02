'use strict';
const $ = id => document.getElementById(id);
const paths = {
  undo:'M9 5 4 10l5 5 M4 10h9a6 6 0 0 1 6 6v2',redo:'m15 5 5 5-5 5 M20 10h-9a6 6 0 0 0-6 6v2',download:'M12 3v12m-5-5 5 5 5-5 M4 16v4h16v-4',
  monitor:'M3 4h18v13H3z M8 21h8 M12 17v4',grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  upload:'M12 16V4m-5 5 5-5 5 5 M4 15v5h16v-5',type:'M3 6V4h14v2 M10 4v15m-4 0h8 M16 11h6m-3 0v9',smile:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M8 9h.1 M16 9h.1 M7.5 14a5 5 0 0 0 9 0',
  image:'M3 3h18v18H3z M4 18l6-7 4 4 3-3 4 4 M16 7h.1',canvas:'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5 M7 7h10v10H7z',pointer:'M4 3l6 17 3-7 7-3z',fit:'M8 3H3v5m13-5h5v5m0 8v5h-5M3 16v5h5',sliders:'M4 6h4m4 0h8M4 12h9m4 0h3M4 18h3m4 0h9 M8 3v6m5 0v6m-6 0v6',
  up:'m6 14 6-6 6 6',down:'m6 10 6 6 6-6',trash:'M4 6h16M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7m4-7v7',left:'M3 5h18M3 10h12M3 15h18M3 20h12',center:'M3 5h18M6 10h12M3 15h18M6 20h12',right:'M3 5h18M9 10h12M3 15h18M9 20h12',lock:'M6 10h12v10H6z M8 10V7a4 4 0 1 1 8 0v3'
};
function icon(name){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'}
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i));
const canvas=$('canvas'), ctx=canvas.getContext('2d'), sheet=canvas.parentElement;
const names=['淡定墨镜猫','微笑柴犬','震惊小猫','沉思水豚','侧目鸭鸭','干饭仓鼠'];
const featured=names.map((name,i)=>({id:'pet-'+i,name,url:'assets/pet-'+i+'.jpg'}));
const media=new Map(), custom=new Map();
let doc=null, selected=null, tab='featured', zoom=1, before=[],after=[], drag=null,latest=0,toastTimer,dbPromise;
const uid=()=>globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random();
const active=()=>doc?.layers.find(l=>l.id===selected);
function notify(text){$('notice').textContent=text;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').textContent='',3400)}
function decode(url){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('无法读取图片，文件可能已损坏'));im.src=url})}
function db(){return dbPromise??=new Promise((resolve,reject)=>{const req=indexedDB.open('gengtu-templates',1);req.onupgradeneeded=()=>req.result.createObjectStore('templates',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function library(){
  try{const d=await db();const req=d.transaction('templates').objectStore('templates').getAll();req.onsuccess=()=>{for(const item of req.result){if(!custom.has(item.id))custom.set(item.id,{...item,url:URL.createObjectURL(item.blob),thumb:URL.createObjectURL(item.thumbnail)})}gallery()};req.onerror=()=>notify('本机模板库读取失败')}catch{notify('当前浏览器无法保存模板，仍可编辑并导出')}
}
async function saveRecord(record){const d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('templates','readwrite');tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error);tx.objectStore('templates').put(record)})}
function gallery(){
  $('featured').setAttribute('aria-pressed',tab==='featured');$('mine').setAttribute('aria-pressed',tab==='mine');
  const items=tab==='featured'?featured:[...custom.values()].reverse();const g=$('gallery');g.replaceChildren();
  for(const item of items){const btn=document.createElement('button');btn.className='tile'+(doc?.base===item.id?' active':'');btn.title=item.name;const img=new Image();img.src=item.thumb||item.url;img.alt=item.name;btn.append(img);btn.onclick=()=>openTemplate(item);g.append(btn)}
  if(!items.length){const p=document.createElement('p');p.className='empty';p.textContent='上传的模板会保存在这里。';g.append(p)}
}
function snapshot(){return JSON.stringify({doc,selected})}
function commit(prev){if(prev===snapshot())return;before.push(prev);if(before.length>60)before.shift();after=[];historyUI()}
function edit(fn){if(!doc)return;const prev=snapshot();fn();commit(prev);refresh()}
function historyUI(){$('undo').disabled=!before.length;$('redo').disabled=!after.length}
function travel(from,to){if(!from.length)return;++latest;to.push(snapshot());const s=JSON.parse(from.pop());doc=s.doc;selected=s.selected;zoom=1;refresh()}
$('undo').onclick=()=>travel(before,after);$('redo').onclick=()=>travel(after,before);
function newText(value,y){return {id:uid(),type:'text',value,x:doc.w/2,y,size:Math.max(12,Math.round(Math.min(doc.w,doc.h)*.1)),fill:'#ffffff',stroke:'#17151c',outline:Math.max(1,Math.round(Math.min(doc.w,doc.h)*.007)),align:'center'}}
function activate(item,im,demo=false){
  const prev=doc?snapshot():null;media.set(item.id,im);doc={base:item.id,w:im.naturalWidth,h:im.naturalHeight,layers:[]};zoom=1;selected=null;
  if(demo){doc.layers=[newText('问题不大',doc.h*.12),newText('我自有安排',doc.h*.87)];selected=doc.layers[1].id}
  if(prev)commit(prev);refresh()
}
async function openTemplate(item,demo=false){const token=++latest;try{const im=media.get(item.id)||await decode(item.url);if(token===latest)activate(item,im,demo)}catch{notify('模板读取失败，请重新选择图片')}}
function validate(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('请选择 PNG、JPG 或 WebP 图片')}
async function upload(file,overlay=false){if(!file)return;const token=++latest;let url;
  try{validate(file);url=URL.createObjectURL(file);const im=await decode(url);if(token!==latest){URL.revokeObjectURL(url);return}
    if(overlay){if(!doc)throw new Error('请先选择一个模板');const id=uid();media.set(id,im);const size=Math.min(doc.w*.36,doc.h*.36*im.width/im.height);edit(()=>{doc.layers.push({id,type:'image',value:file.name,x:doc.w/2,y:doc.h/2,size});selected=id});URL.revokeObjectURL(url);return}
    const item={id:uid(),name:file.name,url};custom.set(item.id,item);tab='mine';activate(item,im);
    try{const t=document.createElement('canvas');const scale=Math.min(1,240/Math.max(im.width,im.height));t.width=Math.max(1,Math.round(im.width*scale));t.height=Math.max(1,Math.round(im.height*scale));t.getContext('2d').drawImage(im,0,0,t.width,t.height);const thumbnail=await new Promise(res=>t.toBlob(res,'image/png'));if(!thumbnail)throw Error();item.thumb=URL.createObjectURL(thumbnail);await saveRecord({id:item.id,name:item.name,blob:file,thumbnail});gallery();notify('模板已保存到本机')}catch{notify('模板未能保存到本机，仍可继续编辑和导出')}
  }catch(e){if(url)URL.revokeObjectURL(url);notify(e.message)}
}
for(const [btn,id,overlay] of [['upload','templateFile',false],['addImage','imageFile',true]]){$(btn).onclick=()=>$(id).click();$(id).onchange=e=>{upload(e.target.files[0],overlay);e.target.value=''}}
for(const el of [$('stage'),$('upload')]){el.ondragover=e=>{e.preventDefault();el.classList.add('over')};el.ondragleave=()=>el.classList.remove('over');el.ondrop=e=>{e.preventDefault();el.classList.remove('over');upload(e.dataTransfer.files[0])}}
$('featured').onclick=()=>{tab='featured';gallery()};$('mine').onclick=()=>{tab='mine';gallery()};
function addText(value='添加文字',emoji=false){edit(()=>{const l=newText(value,doc.h/2);if(emoji){l.type='emoji';l.size=Math.round(Math.min(doc.w,doc.h)*.19);l.outline=0}doc.layers.push(l);selected=l.id});$('emojis').hidden=true}
$('addText').onclick=()=>{addText();$('content')?.select()};$('addEmoji').onclick=()=>$('emojis').hidden=!$('emojis').hidden;
for(const v of ['😂','🤣','🥹','😎','🙃','😭','🥰','🤯','🤔','🥲','🔥','💯','✨','💀','❤️','👍']){const b=document.createElement('button');b.textContent=v;b.onclick=()=>addText(v,true);$('emojis').append(b)}
function font(l){return (l.type==='emoji'?'400 ':'1000 ')+l.size+'px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC","Segoe UI Emoji",sans-serif'}
function geometry(context,l){
  if(l.type==='image'){const im=media.get(l.id);return {w:l.size,h:l.size*im.height/im.width}}
  context.font=font(l);const lines=[];for(const para of l.value.split('\n')){let line='';for(const ch of Array.from(para)){if(line&&context.measureText(line+ch).width>doc.w*.94){lines.push(line);line=''}line+=ch}lines.push(line)}
  const w=Math.max(l.size*.4,...lines.map(s=>context.measureText(s).width))+l.outline*2;
  return {w,h:lines.length*l.size*1.22,lines}
}
function render(context){
  context.clearRect(0,0,doc.w,doc.h);context.drawImage(media.get(doc.base),0,0);
  for(const l of doc.layers){const g=geometry(context,l);const x=l.x-g.w/2,y=l.y-g.h/2;if(l.type==='image'){context.drawImage(media.get(l.id),x,y,g.w,g.h);continue}
    context.textBaseline='middle';context.textAlign=l.align;context.lineJoin='round';context.strokeStyle=l.stroke;context.fillStyle=l.fill;context.lineWidth=l.outline*2;const tx=l.align==='left'?x+l.outline:l.align==='right'?x+g.w-l.outline:l.x;
    g.lines.forEach((line,i)=>{const ty=y+(i+.5)*l.size*1.22;if(l.outline)context.strokeText(line,tx,ty);context.fillText(line,tx,ty)})
  }
}
function resize(){if(!doc)return;const stage=$('stage'),css=getComputedStyle(stage);const scale=Math.min((stage.clientWidth-2*parseFloat(css.paddingLeft))/doc.w,(stage.clientHeight-2*parseFloat(css.paddingTop))/doc.h)*zoom;sheet.style.width=doc.w*scale+'px';sheet.style.height=doc.h*scale+'px';$('zoomVal').textContent=Math.round(zoom*100)+'%'}
new ResizeObserver(resize).observe($('stage'));
function paint(){if(!doc)return;if(canvas.width!==doc.w)canvas.width=doc.w;if(canvas.height!==doc.h)canvas.height=doc.h;render(ctx);const l=active(),s=$('selection');s.hidden=!l;if(l){const g=geometry(ctx,l);Object.assign(s.style,{left:(l.x-g.w/2)/doc.w*100+'%',top:(l.y-g.h/2)/doc.h*100+'%',width:g.w/doc.w*100+'%',height:g.h/doc.h*100+'%'})}}
function scaleZoom(z){zoom=Math.max(.25,Math.min(3,z));resize()}
$('zoomIn').onclick=()=>scaleZoom(zoom+.25);$('zoomOut').onclick=()=>scaleZoom(zoom-.25);$('fit').onclick=()=>scaleZoom(1);
function layers(){const list=$('layerList');list.replaceChildren();const add=(name,id,type)=>{const b=document.createElement('button');b.className='layer'+(selected===id?' active':'')+(id===null?' base':'');b.innerHTML=icon(type)+'<span></span>'+(id===null?icon('lock'):'');b.querySelector('span').textContent=name||'空文字';b.onclick=()=>{selected=id;refresh()};list.append(b)};
  for(const l of [...doc.layers].reverse())add(l.value,l.id,l.type==='image'?'image':l.type==='emoji'?'smile':'type');add('背景模板',null,'image');$('count').textContent=doc.layers.length+1;
  const n=doc.layers.indexOf(active());$('up').disabled=n<0||n===doc.layers.length-1;$('down').disabled=n<1;$('remove').disabled=n<0}
function shift(delta){edit(()=>{const i=doc.layers.indexOf(active());if(i<0||!doc.layers[i+delta])return;[doc.layers[i],doc.layers[i+delta]]=[doc.layers[i+delta],doc.layers[i]]})}
$('up').onclick=()=>shift(1);$('down').onclick=()=>shift(-1);$('remove').onclick=()=>edit(()=>{doc.layers=doc.layers.filter(l=>l.id!==selected);selected=doc.layers.at(-1)?.id??null});
function properties(){const el=$('properties'),l=active();el.replaceChildren();$('propTitle').textContent=!l?'背景模板':({text:'文字属性',image:'图片属性',emoji:'Emoji 属性'})[l.type];
  if(!l){const p=document.createElement('p');p.className='empty';p.textContent='选择一个元素以编辑属性。';el.append(p);return}
  function field(label,html,parent=el){const row=document.createElement('div');row.className='field';row.innerHTML=html;const lab=document.createElement('label');lab.textContent=label;const input=row.querySelector('input,textarea');if(input){input.id||=uid();lab.htmlFor=input.id}row.prepend(lab);parent.append(row);return row}
  function bind(input,key,read=()=>input.value,update=()=>{}){let prev;input.onbeforeinput=()=>{prev??=snapshot()};input.oninput=()=>{prev??=snapshot();l[key]=read();update();paint();layers()};input.onchange=()=>{if(prev){commit(prev);prev=null}}}
  if(l.type!=='image'){const row=field('内容','<textarea id="content" rows="2"></textarea>');const input=row.querySelector('textarea');input.value=l.value;bind(input,'value')}
  function measure(label,key,min,max){const row=field(label,'<div class="controlrow"><input type="range"><input class="number" type="number"></div>');const [a,b]=row.querySelectorAll('input');b.setAttribute('aria-label',label+'数值');for(const input of [a,b]){input.min=min;input.max=max;input.value=l[key];bind(input,key,()=>Math.max(min,Math.min(max,Number(input.value))),()=>{(input===a?b:a).value=l[key]});input.addEventListener('blur',()=>input.value=l[key])}}
  measure(l.type==='text'?'字号（px）':'尺寸（px）','size',1,Math.ceil(Math.max(doc.w,doc.h)*(l.type==='text'?.6:2)));
  if(l.type==='text'){const colors=document.createElement('div');colors.className='colors';el.append(colors);for(const [key,label] of [['fill','文字颜色'],['stroke','描边颜色']]){const row=field(label,'<div class="colorbox"><input type="color"><span></span></div>',colors);const input=row.querySelector('input'),val=row.querySelector('span');input.value=l[key];val.textContent=l[key].toUpperCase();bind(input,key,()=>input.value,()=>val.textContent=l[key].toUpperCase())}
  measure('描边宽度（px）','outline',0,Math.max(12,Math.round(doc.w/35)));const row=field('对齐方式','<div class="alignment"></div>');for(const [a,n] of [['left','左对齐'],['center','居中对齐'],['right','右对齐']]){const b=document.createElement('button');b.title=n;b.innerHTML=icon(a);b.classList.toggle('active',a===l.align);b.onclick=()=>edit(()=>l.align=a);row.lastChild.append(b)}}
}
function refresh(){if(!doc)return;resize();paint();properties();layers();gallery();historyUI();$('dimensions').textContent=doc.w+' × '+doc.h+' px'}
function point(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*doc.w,y:(e.clientY-r.top)/r.height*doc.h}}
function pointerStart(e,scale){if(!doc||drag||e.button!==0)return;const p=point(e);if(!scale){selected=[...doc.layers].reverse().find(l=>{const g=geometry(ctx,l);return Math.abs(l.x-p.x)<=g.w/2&&Math.abs(l.y-p.y)<=g.h/2})?.id??null;refresh()}const l=active();if(!l)return;e.preventDefault();drag={pointer:e.pointerId,p,x:l.x,y:l.y,size:l.size,scale,prev:snapshot()};e.currentTarget.setPointerCapture(e.pointerId)}
canvas.onpointerdown=e=>pointerStart(e,false);$('handle').onpointerdown=e=>pointerStart(e,true);
function move(e){if(!drag||e.pointerId!==drag.pointer)return;const l=active();if(!l)return;const p=point(e);if(drag.scale){const r=Math.hypot(p.x-l.x,p.y-l.y)/Math.max(1,Math.hypot(drag.p.x-l.x,drag.p.y-l.y));l.size=Math.round(Math.max(1,Math.min(Math.max(doc.w,doc.h)*(l.type==='text'?.6:2),drag.size*r)))}else{l.x=Math.max(0,Math.min(doc.w,drag.x+p.x-drag.p.x));l.y=Math.max(0,Math.min(doc.h,drag.y+p.y-drag.p.y))}paint()}
function end(e){if(drag&&drag.pointer===e.pointerId){commit(drag.prev);drag=null;refresh()}}
for(const target of [canvas,$('handle')]){target.onpointermove=move;target.onpointerup=end;target.onpointercancel=end}
document.addEventListener('keydown',e=>{if(e.isComposing||e.target.matches('input,textarea'))return;if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();(e.shiftKey||e.key.toLowerCase()==='y'?$('redo'):$('undo')).click()}if(e.key==='Delete'&&active())$('remove').click()});
document.addEventListener('paste',e=>{if(!doc||e.target.matches('input,textarea'))return;const file=e.clipboardData.files[0];if(file){e.preventDefault();upload(file,true);return}const s=e.clipboardData.getData('text/plain').trim();if(s){e.preventDefault();addText(s,/\p{Extended_Pictographic}/u.test(s)&&!/[\p{Letter}\p{Number}]/u.test(s))}});
$('download').onclick=()=>{if(!doc)return;canvas.toBlob(blob=>{if(!blob){notify('导出失败，请重试');return}const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download='梗图-'+Date.now()+'.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);notify('PNG 已导出')},'image/png')};
historyUI();gallery();openTemplate(featured[0],true);library();
