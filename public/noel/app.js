import { setColor, setMode, setPhotos, turn } from './scene.js?v=2';

const $ = selector => document.querySelector(selector);
const defaults = {
  recipient: 'Chíp iu',
  wish: 'Chúc em một mùa Giáng sinh thật ấm áp. Mong mùa đông nào anh cũng được cùng em treo thêm một tấm ảnh lên cây thông của hai đứa mình.',
  signature: 'Thương em',
  color: '#16875c',
  photos: ['ky-niem/1.webp', 'ky-niem/2.webp', 'ky-niem/3.webp', 'ky-niem/4.webp'],
  songs: [],
  track: 'default'
};
const audio = $('#audio');
const editor = $('#editor');
const viewer = $('#viewer');
const album = $('#album');
const music = $('#music');
const gesture = $('#gesture');
const video = $('#webcam');
let settings = defaults;
let draft, timer, typewriter;
let mode = 'tree';
let current = 0;
let handSession;
let gesturePhoto = false;
const urls = new Map();
function localURL(file) {
  if (typeof file==='string') return file;
  if (!urls.has(file)) urls.set(file,URL.createObjectURL(file));
  return urls.get(file);
}
function releaseUnused() {
  const keep = new Set([...settings.photos,...settings.songs]);
  for(const [file,url] of urls) {
    if(!keep.has(file)) {
      URL.revokeObjectURL(url);
      urls.delete(file);
    }
  }
}

function notify(text) {
  const toast=$('#toast');
  toast.textContent=text;
  toast.hidden=false;
  clearTimeout(timer);
  timer=setTimeout(()=>toast.hidden=true,3600);
}

// One record keeps the greeting and its media in the same browser transaction.
function database() {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('christmas-tree',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('card');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>resolve(request.result);
  });
}
async function card(data) {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction('card',data?'readwrite':'readonly');
    const store=transaction.objectStore('card');
    const request=data ? store.put(data,'mine') : store.get('mine');
    transaction.oncomplete=()=>resolve(request.result);
    transaction.onabort=()=>reject(transaction.error);
    db.close();
  });
}

function renderPhotos() {
  album.replaceChildren();
  album.classList.toggle('four-photos', settings.photos.length === 4);
  settings.photos.forEach((file,i)=>{
    const photo=document.createElement('button');
    photo.className='photo';
    photo.style.setProperty('--angle',[-10,9,7,-9,8,-7][i%6]+'deg');
    const img=new Image();
    img.src=localURL(file);
    img.alt='Ảnh kỷ niệm '+(i+1);
    img.draggable=false;
    photo.append(img);
    photo.addEventListener('click',()=>showPhoto(i));
    album.append(photo);
  });
  setPhotos([...album.children]);
}
function showPhoto(index) {
  const photos=settings.photos;
  if(!photos.length) return;
  current=(index+photos.length)%photos.length;
  $('#fullPhoto').src=localURL(photos[current]);
  $('#fullPhoto').alt='Ảnh kỷ niệm '+(current+1);
  $('figcaption').textContent=(current+1)+' / '+photos.length;
  $('#prev').hidden=$('#next').hidden=photos.length===1;
  if(!viewer.open) viewer.showModal();
}
$('#next').onclick=()=>showPhoto(current+1);
$('#prev').onclick=()=>showPhoto(current-1);
viewer.onkeydown=e=>{
  if(e.key==='ArrowRight') showPhoto(current+1);
  if(e.key==='ArrowLeft') showPhoto(current-1);
};
let startX;
viewer.ontouchstart=e=>startX=e.touches[0].clientX;
viewer.ontouchend=e=>{
  const diff=e.changedTouches[0].clientX-startX;
  if(Math.abs(diff)>45) showPhoto(current-Math.sign(diff));
};
viewer.onclose=()=>gesturePhoto=false;

const paper = $('.paper');
const readHint = $('#readHint');
new ResizeObserver(() => {
  // Account for the space the hint itself takes when the window gets taller.
  readHint.hidden = paper.scrollHeight <= paper.clientHeight + readHint.offsetHeight;
}).observe(paper);
paper.addEventListener('scroll', () => {
  readHint.style.visibility = paper.scrollTop > 10 ? 'hidden' : 'visible';
});

function showLetter() {
  $('#greeting').textContent='Gửi '+(settings.recipient || 'bạn')+',';
  $('#signature').textContent=settings.signature;
  const text=Array.from(settings.wish);
  const wish=$('#wish');
  const longLetter = text.length > 450;
  paper.scrollTop=0;
  paper.classList.toggle('long-letter', longLetter);
  wish.textContent='';
  if(longLetter || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    wish.textContent=settings.wish;
    return;
  }
  let count=0;
  typewriter=setInterval(()=>{
    wish.textContent+=text[count++];
    if(count>=text.length) clearInterval(typewriter);
  },Math.min(38,6200/text.length));
}

function switchMode(next) {
  if(next==='photos' && !settings.photos.length) {
    notify('Thêm ảnh trong Tùy chỉnh để mở album.');
    return;
  }
  clearInterval(typewriter);
  mode=next;
  document.body.dataset.mode=mode;
  for(const control of document.querySelectorAll('nav button')) {
    const selected=control.dataset.view===(mode==='heart'?'letter':mode);
    control.setAttribute('aria-pressed',String(selected));
  }
  $('#letter').hidden=next!=='letter';
  if(next==='letter') showLetter();
  $('#hint').hidden=!['tree','fire'].includes(next);
  $('#hint span').textContent=next==='fire'?'Chạm để bắn pháo hoa':'Kéo để xoay cây';
  setMode(mode);
}
document.querySelectorAll('nav button').forEach(button=>{
  button.onclick=()=>switchMode(button.dataset.view);
});
$('#heart').onclick=()=>switchMode('heart');
$('#presents').onclick=()=>switchMode('letter');
$('#help').onclick=()=>$('#guide').showModal();
document.querySelectorAll('dialog').forEach(dialog=>{
  dialog.querySelectorAll('.close').forEach(button=>button.onclick=()=>dialog.close());
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog) return;
    const bounds=dialog.getBoundingClientRect();
    if(dialog===viewer || e.clientX<bounds.left || e.clientX>bounds.right || e.clientY<bounds.top || e.clientY>bounds.bottom) dialog.close();
  });
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && !$('dialog[open]')) switchMode('tree');
});

function musicState() {
  const playing=!audio.paused;
  music.title=playing?'Tắt nhạc':'Bật nhạc';
  music.setAttribute('aria-label',music.title);
  music.setAttribute('aria-pressed',String(playing));
}
function play() {
  audio.play().catch(e=>{
    if(e.name!=='AbortError') notify('Không phát được bản nhạc. Hãy chọn bài khác trong Tùy chỉnh.');
    musicState();
  });
}
audio.onplay=audio.onpause=musicState;
audio.volume=.65;
music.onclick=()=>audio.paused ? play() : audio.pause();
function applySettings() {
  setColor(settings.color);
  $('#dedication').textContent=settings.recipient ? 'Gửi '+settings.recipient : '';
  renderPhotos();
  const source=settings.track==='default' ? 'noel.mp3?v=2' : localURL(settings.songs[Number(settings.track)]);
  if(audio.getAttribute('src')!==source) {
    const resume=!audio.paused;
    audio.src=source;
    if(resume) play();
  }
  switchMode(mode==='photos' && !settings.photos.length ? 'tree' : mode);
}

function thumbnails() {
  const list=$('#thumbnails');
  list.replaceChildren();
  draft.photos.forEach((file,i)=>{
    const thumb=document.createElement('div');
    thumb.className='thumb';
    const img=new Image();
    img.src=localURL(file);
    img.alt='Ảnh '+(i+1);
    const remove=document.createElement('button');
    remove.className='remove';
    remove.type='button';
    remove.innerHTML='<svg><use href="icons.svg#x"/></svg>';
    remove.setAttribute('aria-label','Xóa ảnh '+(i+1));
    remove.onclick=()=>{
      draft.photos.splice(i,1);
      thumbnails();
    };
    thumb.append(img,remove);
    list.append(thumb);
  });
  list.hidden=!draft.photos.length;
}
function playlist() {
  const select=$('#playlist');
  select.replaceChildren(new Option('Chuông ngân đêm Noel','default'));
  draft.songs.forEach((song,i)=>select.add(new Option(song.name,String(i))));
  select.value=draft.track;
}
$('#settings').onclick=()=>{
  draft={...settings,photos:[...settings.photos],songs:[...settings.songs]};
  $('#recipient').value=settings.recipient;
  $('#message').value=settings.wish;
  $('#signed').value=settings.signature;
  $('#color').value=settings.color;
  $('#error').textContent='';
  thumbnails();
  playlist();
  editor.showModal();
};
$('#color').oninput=e=>setColor(e.target.value);
$('#resetColor').onclick=()=>{
  $('#color').value=defaults.color;
  setColor(defaults.color);
};
editor.onclose=()=>{
  setColor(settings.color);
  releaseUnused();
};
$('#uploadPhotos').onclick=()=>$('#images').click();
$('#images').onchange=async e=>{
  const selection=[...e.target.files];
  e.target.value='';
  const session=draft;
  const submit=$('#editForm [type=submit]');
  submit.disabled=true;
  $('#error').textContent='';
  for(const file of selection) {
    try {
      const image=new Image();
      image.src=localURL(file);
      await image.decode();
      if(session!==draft || !editor.open) break;
      draft.photos.push(file);
    } catch {
      $('#error').textContent='Có ảnh không đọc được. Hãy chọn ảnh JPG, PNG, WebP hoặc GIF.';
    }
  }
  submit.disabled=false;
  if(session===draft && editor.open) thumbnails();
  else releaseUnused();
};
$('#uploadMusic').onclick=()=>$('#song').click();
$('#song').onchange=e=>{
  const file=e.target.files[0];
  e.target.value='';
  if(!file) return;
  if(file.size>60*1024*1024 || !audio.canPlayType(file.type)) {
    $('#error').textContent='Chọn tệp nhạc được trình duyệt hỗ trợ, tối đa 60 MB.';
    return;
  }
  draft.songs.push(file);
  draft.track=String(draft.songs.length-1);
  playlist();
  $('#error').textContent='';
};
$('#editForm').onsubmit=async event=>{
  event.preventDefault();
  const wish=$('#message').value.trim();
  if(!wish) {
    $('#error').textContent='Hãy viết lời chúc trước khi lưu.';
    return;
  }
  const next={...draft,recipient:$('#recipient').value.trim(),wish,signature:$('#signed').value.trim(),
    color:$('#color').value,track:$('#playlist').value};
  const form=event.currentTarget;
  form.inert=true;
  editor.oncancel=e=>e.preventDefault();
  try {
    await card(next);
    if (location.hash === '#loi-chuc') {
      history.replaceState(null, '', location.pathname + location.search);
    }
    settings=next;
    applySettings();
    editor.close();
    notify('Đã lưu trên trình duyệt này.');
  } catch {
    $('#error').textContent='Chưa thể lưu. Kiểm tra dung lượng và quyền lưu dữ liệu của trình duyệt.';
  } finally {
    form.inert=false;
    editor.oncancel=null;
  }
};

function handlePose(pose,x) {
  if($('dialog[open]') && !gesturePhoto) return;
  if(gesturePhoto && pose!=='pinch') viewer.close();
  if(pose==='victory' && mode!=='fire') switchMode('fire');
  else if(pose==='fist' && mode==='fire') switchMode('letter');
  else if(pose==='point' && mode==='letter') switchMode('heart');
  else if(pose==='open' && mode==='tree' && settings.photos.length) switchMode('photos');
  else if(pose==='pinch' && settings.photos.length && !viewer.open && ['tree','photos'].includes(mode)) {
    showPhoto(Math.min(settings.photos.length-1,Math.floor(x*settings.photos.length)));
    gesturePhoto=true;
  } else if(['none','rest'].includes(pose) && mode==='photos') switchMode('tree');
}

function stopHands() {
  handSession?.abort();
  handSession=null;
  video.hidden=true;
  gesture.setAttribute('aria-pressed','false');
  $('#gesture span').textContent='Bật cử chỉ';
  if(gesturePhoto) viewer.close();
}
gesture.onclick=async()=>{
  if(handSession) return stopHands();
  const session=new AbortController();
  handSession=session;
  const signal=session.signal;
  gesture.setAttribute('aria-pressed','true');
  $('#gesture span').textContent='Đang bật…';
  try {
    const { startHands }=await import('./hands.js');
    await startHands(video,signal,handlePose,delta=>{
      if(!$('dialog[open]') && ['tree','fire'].includes(mode)) turn(delta);
    },stopHands);
    if(signal.aborted) return;
    $('#gesture span').textContent='Tắt cử chỉ';
    video.hidden=false;
    notify('Xòe tay để xem ảnh hoặc giơ chữ V để bắn pháo hoa.');
  } catch(error) {
    if(signal.aborted) return;
    stopHands();
    notify(error.name==='NotAllowedError'?'Cần cho phép truy cập camera để dùng cử chỉ.':'Chưa thể bật camera. Bạn vẫn có thể dùng các nút bên dưới.');
  }
};
window.addEventListener('pagehide',stopHands);

async function readLetter() {
  const response = await fetch('ky-niem/thu-2027.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load the Christmas letter');
  return response.json();
}

async function openCard(directLink) {
  const [local, published] = await Promise.allSettled([card(), readLetter()]);
  if (editor.open) return;
  const saved = local.value ?? { ...defaults };
  // Older cards store sample paths alongside any files the owner added.
  const isSample = file => typeof file === 'string' && /^photo-[1-6]\.webp$/.test(file);
  if (saved.photos.some(isSample)) {
    saved.photos = [...defaults.photos, ...saved.photos.filter(file => !isSample(file))];
  }
  if (published.status === 'fulfilled') {
    if (directLink) {
      Object.assign(saved, published.value);
    } else if (saved.wish === defaults.wish) {
      saved.wish = published.value.wish;
      if (saved.recipient === defaults.recipient) saved.recipient = published.value.recipient;
      if (saved.signature === defaults.signature) saved.signature = published.value.signature;
    }
  }
  settings = saved;
  applySettings();
  if (published.status === 'rejected') notify('Chưa tải được thư Giáng sinh. Hãy tải lại trang.');
  else if (local.status === 'rejected') notify('Không đọc được cài đặt đã lưu trên trình duyệt này.');
}

if (localStorage.getItem('app_auth') === '1') {
  const directLink = location.hash === '#loi-chuc';
  applySettings();
  await openCard(directLink);
  if (directLink) switchMode('letter');
}
