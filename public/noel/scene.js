const TAU = 2 * Math.PI;
const { sin, cos, random, min, max } = Math;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tree = document.querySelector('#tree');
const winter = document.querySelector('#winter');
const scene = tree.getContext('2d');
const sky = winter.getContext('2d');
const stage = document.querySelector('#stage');
const nav = document.querySelector('nav');
const root = document.documentElement;
let width, height, size, top;
let mode = 'tree';
let rotation = 0;
let velocity = 0;
let drag;
let photos = [];
let opened = 0;
let time = 0;
let lastShot = 0;

function sprite(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  return canvas;
}

function glow(rgb) {
  return sprite(80, 80, ctx => {
    const grad = ctx.createRadialGradient(40,40,0,40,40,40);
    for (const [radius, alpha] of [[0,1],[.07,.94],[.16,.52],[.36,.19],[.67,.06],[1,0]]) {
      grad.addColorStop(radius, 'rgba(' + rgb + ',' + alpha + ')');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0,0,80,80);
  });
}
const amber = glow('255,154,32');
const candle = glow('255,205,81');
const snowLight = glow('255,255,255');

function dot(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function shine(ctx, image, x, y, radius) {
  ctx.drawImage(image, x-radius, y-radius, radius*2, radius*2);
}

function makeBall(colors) {
  return sprite(96,110,ctx => {
    ctx.fillStyle = '#ffcd64';
    ctx.fillRect(39,6,18,14);
    const paint = ctx.createRadialGradient(30,29,1,45,51,49);
    colors.forEach((color,i) => paint.addColorStop(i/(colors.length-1),color));
    dot(ctx,48,57,43,paint);
    dot(ctx,32,32,7,'#fffde9cc');
    dot(ctx,43,28,3,'#ffffffee');
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(48,57,38,.3,1.48);
    ctx.strokeStyle = '#ffdda878';
    ctx.stroke();
  });
}
const baubles = [
  makeBall(['#ffb49a','#f52224','#c20818','#78091b','#fa4833']),
  makeBall(['#ffffcc','#ffda61','#d57d0b','#9b4710','#ffbc47']),
  makeBall(['#fff','#fff4d6','#dbb079','#a56630','#ffdeb1'])
];

// Draw small pine sprays once, then project them onto the rotating branches.
function pineSpray(color, shade) {
  const rgb = [1,3,5].map(i => parseInt(color.slice(i,i+2),16));
  return sprite(240,164,ctx => {
    ctx.lineCap = 'round';
    function stroke(x,y,dx,dy,value,thickness) {
      const [r,g,b] = rgb.map(channel => Math.round(channel*shade*value));
      ctx.strokeStyle = 'rgb(' + (r+value*9) + ',' + (g+3) + ',' + (b+10) + ')';
      ctx.lineWidth = thickness;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(x+dx,y+dy);
      ctx.stroke();
    }
    function twig(x,y,angle,length) {
      const dx = cos(angle)*length, dy = sin(angle)*length;
      stroke(x,y,dx,dy,.32,3);
      for(let i=0; i<52; i++) {
        const t = i/52;
        const a = angle + (i%2 ? 1 : -1)*(.28+random()*.54);
        const reach = (1-t*.73)*(12+random()*26);
        stroke(x+dx*t,y+dy*t,cos(a)*reach,sin(a)*reach,.28+random()*.68+t*.28,1+random()*1.6);
      }
    }
    for(let i=0; i<32; i++) {
      const t=i/32;
      const a=(i%2 ? 1 : -1)*(.32+random()*.48);
      twig(4+t*190,65+sin(t*2.6)*21,a,(75+random()*30)*(1-t*.55));
    }
  });
}
let sprays;
let foliage;
export function setColor(hex) {
  sprays = [.31,.49,.67,.8,1].map(shade => pineSpray(hex, shade));
  foliage=null;
}

function radius(t) {
  return .39 * Math.pow(t,.84) * (.965 + .035*cos(t*TAU*7));
}
const layers = Array.from({length:24},(_,i) => {
  const t = (24-i)/24;
  const count = Math.round(8+30*t);
  return Array.from({length:count},(_,j) => ({
    angle: (j+random()*.38)*TAU/count + i*2.4,
    y: t - random()*.032,
    r: radius(t)*(.86+random()*.2),
    length: .045+t*(.13+random()*.06),
    tilt: random()*.48-.26,
    shade: random()*2
  }));
});

const balls = [];
for(let i=0;i<11;i++) {
  const t=.12+i*.08;
  const n=Math.ceil(3+19*t);
  for(let j=0;j<n;j++) {
    const y=t+random()*.044;
    balls.push({angle:(j+random()*.43)*TAU/n+i*1.76,y,r:radius(y)*.975,
      size:(.012+random()*.012)*(i<2?.76:1),type:random()<.52?0:random()<.8?1:2});
  }
}

const lights = Array.from({length:1100},(_,i) => {
  const spiral = i<700;
  const t = spiral ? i/700 : random();
  const y = .045 + t*.92;
  return {
    angle: spiral ? t*TAU*5.25-1 : random()*TAU,
    y: y+(spiral ? (random()-.5)*.022 : 0),
    r: radius(y)*(spiral ? 1.015 : .76+random()*.31),
    size: spiral ? .001+random()*.002 : .001+random()*.004,
    phase: random()*TAU,
    bulb: spiral ? i%4===0 : random()<.36
  };
});

function drawSprays(ctx) {
  ctx.fillStyle = '#041b21';
  ctx.beginPath();
  ctx.moveTo(0,.003);
  ctx.lineTo(.31,.965);
  ctx.lineTo(-.31,.965);
  ctx.fill();
  for (const layer of layers) {
    for (const branch of layer) {
      const angle = branch.angle+rotation;
      branch.side = sin(angle);
      branch.front = cos(angle);
    }
    layer.sort((a,b) => a.front-b.front);
    for(const b of layer) {
      const x = b.side*b.r;
      const y = b.y+b.front*b.r*.075;
      const length = b.length;
      const brightness = Math.floor(1.1 + b.front*1.04+b.shade);
      const tilt = .18 + .52*b.front + b.tilt;
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(Math.sign(b.side) || 1,1);
      ctx.rotate(tilt);
      ctx.drawImage(sprays[brightness],-length*.84,-length*.27,length,length*.56);
      ctx.restore();
    }
  }
}

function drawStar() {
  const r = .072;
  scene.save();
  scene.translate(0,-.017);
  scene.globalCompositeOperation = 'lighter';
  shine(scene,amber,0,0,.255+.018*sin(time*2));
  shine(scene,candle,0,0,.13);
  scene.globalCompositeOperation = 'source-over';
  const points = Array.from({length:10},(_,i) => {
    const a = i*TAU/10;
    const d = i%2 ? r*.45 : r;
    return [sin(a)*d,-cos(a)*d];
  });
  scene.lineWidth = .0016;
  for (let i=0;i<10;i++) {
    scene.beginPath();
    scene.moveTo(0,0);
    scene.lineTo(...points[i]);
    scene.lineTo(...points[(i+1)%10]);
    scene.closePath();
    scene.fillStyle = ['#fff2a1','#ffba2f','#fff9c5','#ff970e','#ffe764'][i%5];
    scene.fill();
    scene.strokeStyle = '#fff0a0';
    scene.stroke();
  }
  scene.globalCompositeOperation = 'lighter';
  shine(scene,candle,0,0,.076);
  scene.restore();
}

function drawDecorations() {
  for (const ball of balls) {
    const a = ball.angle+rotation;
    const z = cos(a);
    if (z<-.12) continue;
    const x = sin(a)*ball.r, y=ball.y+z*ball.r*.075;
    const s = ball.size;
    scene.drawImage(baubles[ball.type],x-s,y-1.23*s,2*s,2.28*s);
  }
  scene.globalCompositeOperation = 'lighter';
  for (const light of lights) {
    const a = light.angle+rotation;
    const z = cos(a);
    if(z<-.09) continue;
    const x=sin(a)*light.r;
    const y=light.y+z*light.r*.075;
    const s=light.size*(1+sin(light.phase+time*2)*.24);
    if(light.bulb) {
      shine(scene,amber,x,y,s*10);
      shine(scene,candle,x,y,s*4);
    }
    dot(scene,x,y,s,light.bulb ? '#fffbd8' : '#ffcb67');
  }
  scene.globalCompositeOperation = 'source-over';
  drawStar();
}

const fourPlaces = [[.31,-.77],[.46,.85],[.62,-.88],[.78,.67]];
const sixPlaces = [[.31,-.73],[.43,.87],[.55,-1.02],[.64,.38],[.78,-.55],[.84,1.1]];

function positionPhotos() {
  if(mode==='photos' || mode==='letter' || mode==='heart') return;
  const places = photos.length === 4 ? fourPlaces : sixPlaces;
  photos.forEach((photo,i) => {
    if(i>=12) {
      photo.hidden=true;
      return;
    }
    const [y,angle] = places[i%6];
    const a = angle+rotation+(i>=6 ? Math.PI : 0);
    photo.hidden = cos(a)<.08;
    const x = width/2 + size*radius(y)*sin(a)*1.12;
    photo.style.setProperty('--px',x+'px');
    photo.style.setProperty('--py',(top+size*(y+cos(a)*.019))+'px');
  });
}
export function setPhotos(elements) {
  photos = elements;
  for (const item of photos) item.hidden = false;
  positionPhotos();
}

function fit() {
  width=innerWidth;
  height=innerHeight;
  const ratio = min(devicePixelRatio,2);
  foliage=null;
  for(const canvas of [tree,winter]) {
    canvas.width=Math.round(width*ratio);
    canvas.height=Math.round(height*ratio);
    canvas.getContext('2d').scale(ratio,ratio);
  }
  const titleEnd=document.querySelector('#heading').getBoundingClientRect().bottom;
  const navTop=nav.getBoundingClientRect().top;
  const stacked = width<=980 && height>560;
  const bottom=navTop-(stacked ? 43 : 18);
  const area = bottom-titleEnd;
  size=max(1,min(area/1.18, width*1.12));
  top=bottom-1.065*size;
  if(size<area*.77) top-=(area-1.18*size)*.37;
  root.style.setProperty('--height',size+'px');
  root.style.setProperty('--base',height-top-1.067*size+'px');
  const horizon = width<=height ? .91 : .87;
  root.style.setProperty('--ground', (top+1.031*size)/horizon+'px');
  root.style.setProperty('--album-top',titleEnd+'px');
  positionPhotos();
}
new ResizeObserver(fit).observe(document.querySelector('#heading'));
window.addEventListener('resize',fit);
fit();

const flakes=Array.from({length:260},() => ({
  x:random(),y:random(),speed:.008+random()*.044,phase:random()*TAU,
  size:random()**3*2.2+.45
}));
const sparks=Array.from({length:1750},() => ({
  theta:random()*TAU, r:random()**.7, y:random(), phase:random()*TAU, size:.5+random()*1.7
}));
const bursts=[];
function launch(x,y) {
  const color=['#ff768b','#ffe78c','#99e0ff','#ff9c56','#c1a1ff'][Math.floor(random()*5)];
  const particles=Array.from({length:96},() => {
    const a=random()*TAU, v=(.35+random()*.65)*min(width,height)*.24;
    return {x:cos(a)*v,y:sin(a)*v,life:.9+random()*.9};
  });
  bursts.push({particles,born:time,x,y,color});
  if(bursts.length>9) bursts.shift();
}
function fireworks() {
  if(time-lastShot>.68) {
    const side=random()>.5 ? 1 : -1;
    launch(width*(.5+side*(.15+random()*.27)),height*(.22+random()*.36));
    lastShot=time;
  }
  sky.globalCompositeOperation='lighter';
  for(const burst of bursts) {
    const age=time-burst.born;
    const d=1-Math.exp(-age*2.7);
    for(const p of burst.particles) {
      if(age>p.life) continue;
      sky.globalAlpha=1-age/p.life;
      const x=burst.x+p.x*d, y=burst.y+p.y*d+age*age*38;
      sky.strokeStyle=burst.color;
      sky.lineWidth=1.6;
      sky.beginPath();
      sky.moveTo(x,y);
      sky.lineTo(x-p.x*(1-d)*.23,y-p.y*(1-d)*.23-4*age);
      sky.stroke();
      dot(sky,x,y,1.35,'#fffad4');
    }
  }
  if(bursts[0] && time-bursts[0].born>2) bursts.shift();
  sky.globalAlpha=1;
  sky.globalCompositeOperation='source-over';
}

function drawSparks() {
  sky.globalCompositeOperation='lighter';
  const center=top+size*.48;
  for(const p of sparks) {
    const a=p.theta;
    const startX = .38*p.y*sin(a)*size;
    const startY = size*(p.y-.48);
    let x,y;
    if(mode==='heart') {
      const r=(.75+p.r*.25)*size*.024*(1+sin(time*3)*.025);
      x = r*16*sin(a)**3;
      y = -r*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a));
    } else {
      x = width*.7*p.r*sin(a+time*.025);
      y = height*.63*p.r*cos(a+time*.025);
    }
    x=width/2+startX*(1-opened)+x*opened;
    y=center+startY*(1-opened)+y*opened;
    sky.globalAlpha=opened*(.65+.34*sin(time*3+p.phase));
    if(mode==='heart' || p.size>1.8) shine(sky,amber,x,y,p.size*6);
    dot(sky,x,y,p.size,'#ffdb7c');
  }
  sky.globalAlpha=1;
  sky.globalCompositeOperation='source-over';
}
function drawSky() {
  sky.clearRect(0,0,width,height);
  if(mode==='fire') fireworks();
  for(const f of flakes) {
    const y=((f.y+time*f.speed)%1)*height;
    const x=f.x*width+sin(time*.5+f.phase)*21;
    sky.globalAlpha=.24+.54*(.5+.5*sin(f.phase+time));
    if(f.size>2.1) shine(sky,snowLight,x,y,f.size*3);
    else dot(sky,x,y,f.size,'#eff8ff');
  }
  sky.globalAlpha=1;
  if(opened>0) drawSparks();
}

function drawTree() {
  scene.clearRect(0,0,width,height);
  if(opened>=1) return;
  scene.save();
  scene.globalAlpha=1-opened;
  scene.translate(width/2,top);
  scene.scale(size,size);
  scene.save();
  scene.translate(0,1.03);
  scene.scale(1,.18);
  const shadow = scene.createRadialGradient(0,0,0,0,0,.47);
  shadow.addColorStop(0,'#020a1dfc');
  shadow.addColorStop(.6,'#04102bad');
  shadow.addColorStop(1,'#04102b00');
  dot(scene,0,0,.47,shadow);
  scene.restore();
  if(drag || velocity) {
    drawSprays(scene);
  } else {
    if(!foliage) {
      const pixels=Math.ceil(size*min(devicePixelRatio,2));
      foliage=sprite(pixels,Math.ceil(pixels*1.2),ctx=>{
        ctx.scale(pixels,pixels);
        ctx.translate(.5,.08);
        drawSprays(ctx);
      });
    }
    scene.drawImage(foliage,-.5,-.08,1,1.2);
  }
  drawDecorations();
  scene.restore();
  positionPhotos();
}

export function setMode(next) {
  mode=next;
  stage.tabIndex = ['tree','fire'].includes(next) ? 0 : -1;
  if(mode==='fire') {
    bursts.length=0;
    launch(width*.22,height*.32);
    launch(width*.78,height*.42);
    lastShot=time;
  }
  setPhotos(photos);
  fit();
}
export function turn(amount) {
  rotation+=amount;
  foliage=null;
  if(reducedMotion) drawTree();
}
stage.addEventListener('pointerdown',e=>{
  if(e.target!==tree) return;
  stage.setPointerCapture(e.pointerId);
  drag={x:e.clientX,start:e.clientX};
  velocity=0;
});
stage.addEventListener('pointermove',e=>{
  if(!drag || !stage.hasPointerCapture(e.pointerId)) return;
  const change=(e.clientX-drag.x)*4/size;
  turn(change);
  velocity=change;
  drag.x=e.clientX;
});
stage.addEventListener('pointerup',e=>{
  if(!drag) return;
  if(mode==='fire' && Math.abs(e.clientX-drag.start)<8) launch(e.clientX,e.clientY);
  drag=null;
});
stage.addEventListener('lostpointercapture',()=>drag=null);
stage.addEventListener('keydown',event=>{
  if(event.key==='ArrowRight') turn(.18);
  if(event.key==='ArrowLeft') turn(-.18);
});

let lastFrame=0;
function frame(now) {
  requestAnimationFrame(frame);
  if(now-lastFrame<30 || !sprays) return;
  const dt=min(.08,(now-lastFrame)/1000);
  lastFrame=now;
  if(!reducedMotion || mode==='fire') time+=dt;
  const target=['photos','letter','heart'].includes(mode) ? 1 : 0;
  opened+=Math.sign(target-opened)*min(Math.abs(target-opened),reducedMotion?1:dt*1.6);
  if(!drag && velocity && !reducedMotion) {
    rotation+=velocity;
    velocity*=.9;
    if(Math.abs(velocity)<.0005) velocity=0;
  }
  drawSky();
  drawTree();
}
requestAnimationFrame(frame);
