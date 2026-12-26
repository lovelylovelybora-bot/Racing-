<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>Formula Rush 3D</title>
<style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#87ceeb;font-family:Arial,sans-serif;touch-action:none}
#game{position:fixed;inset:0}canvas{display:block}
#hud{position:fixed;top:12px;left:12px;right:12px;display:flex;gap:8px;justify-content:space-between;pointer-events:none;color:white;text-shadow:0 2px 5px #000;font-weight:900}
.stat{background:#071522b8;border:1px solid #ffffff55;border-radius:12px;padding:8px 12px;min-width:80px;text-align:center;font-size:12px}
.stat b{display:block;font-size:20px;margin-top:3px}
#boostbar{position:fixed;top:82px;left:50%;transform:translateX(-50%);color:#fff;background:#071522b8;border:1px solid #ffffff66;border-radius:20px;padding:7px 14px;font-weight:900;display:none;text-shadow:0 2px 4px #000}
#controls{position:fixed;bottom:18px;left:0;right:0;display:flex;justify-content:space-between;align-items:end;padding:0 18px;pointer-events:none}
.pad{display:flex;gap:12px;pointer-events:auto}
.control{width:76px;height:76px;border-radius:20px;border:2px solid #ffffffaa;background:#071522bb;color:white;font-weight:1000;font-size:16px;box-shadow:0 5px 15px #0006;touch-action:none}
.control:active{background:#ed263d}
#brake{width:82px;height:64px;background:#a51d2cdd}
.overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#06111dcc;color:white;text-align:center;padding:20px}
.panel{width:min(440px,94vw);padding:28px 22px;border:1px solid #ffffff55;border-radius:24px;background:linear-gradient(145deg,#172d42f2,#07121df2);box-shadow:0 20px 60px #0008}
h1{font-size:clamp(30px,8vw,48px);margin:0 0 8px;color:#ff344d;font-style:italic}
.panel p{line-height:1.5;color:#dbe7f2}
.action{border:0;border-radius:14px;background:#ed263d;color:white;font-size:18px;font-weight:1000;padding:14px 30px;margin-top:10px}
.small{font-size:12px;color:#a9bac9}
.hidden{display:none!important}
@media(min-width:800px){.control{width:88px;height:80px}.stat{min-width:105px}}
</style>
</head>
<body>
<div id="game"></div>
<div id="hud">
 <div class="stat">SPEED<b><span id="speed">0</span> km/h</b></div>
 <div class="stat">SCORE<b id="score">0</b></div>
 <div class="stat">NEXT BOOST<b id="next">20s</b></div>
</div>
<div id="boostbar">UNSTOPPABLE: <span id="boosttime">5.0</span>s</div>
<div id="controls">
 <div class="pad"><button class="control" id="left">◀ LEFT</button><button class="control" id="right">RIGHT ▶</button></div>
 <button class="control" id="brake">BRAKE</button>
</div>
<div class="overlay" id="start">
 <div class="panel"><h1>FORMULA RUSH 3D</h1><p>Race through oncoming traffic. Collect the golden boost to become unstoppable for 5 seconds!</p><p class="small">Mobile: hold LEFT / RIGHT · PC: A/D or ←/→ · Brake: S or ↓</p><button class="action" id="startBtn">START RACE</button></div>
</div>
<div class="overlay hidden" id="over">
 <div class="panel"><h1>RACE OVER</h1><p>Your score: <b id="finalscore">0</b></p><button class="action" id="restartBtn">RACE AGAIN</button></div>
</div>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"}}</script>
<script type="module">
import * as THREE from 'three';
const mount=document.getElementById('game');
const scene=new THREE.Scene(); scene.background=new THREE.Color(0x8ed2ff); scene.fog=new THREE.Fog(0x8ed2ff,65,210);
const camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,500);
camera.position.set(0,7,15);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;mount.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff,0x527044,2.0));
const sun=new THREE.DirectionalLight(0xffffff,2.3);sun.position.set(-25,40,20);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);scene.add(sun);
const mat=(c,rough=.55,metal=0)=>new THREE.MeshStandardMaterial({color:c,roughness:rough,metalness:metal});
const asphalt=mat(0x30363c),white=mat(0xffffff),grass=mat(0x4c9b43),red=mat(0xe31835,.28,.35),dark=mat(0x111820,.35,.25),rubber=mat(0x090b0e),glass=mat(0x152b3d,.16,.45),gold=mat(0xffd21c,.25,.55),treeMat=mat(0x176b35);
const road=new THREE.Mesh(new THREE.PlaneGeometry(15,300),asphalt);road.rotation.x=-Math.PI/2;road.position.z=-105;road.receiveShadow=true;scene.add(road);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(500,500),grass);ground.rotation.x=-Math.PI/2;ground.position.y=-.12;ground.position.z=-100;scene.add(ground);
const laneMarks=[];
for(let z=-260;z<30;z+=12){for(let x of [-2.5,2.5]){let m=new THREE.Mesh(new THREE.BoxGeometry(.16,.025,5.5),white);m.position.set(x,.025,z);scene.add(m);laneMarks.push(m)}}
for(let x of [-7.45,7.45]){let edge=new THREE.Mesh(new THREE.BoxGeometry(.25,.05,300),white);edge.position.set(x,.04,-105);scene.add(edge)}
// Scenic trees and barriers
const scenery=[];
for(let i=0;i<44;i++){for(let side of [-1,1]){let g=new THREE.Group();let trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.25,1.7,7),mat(0x76502b));trunk.position.y=.85;let crown=new THREE.Mesh(new THREE.ConeGeometry(1.1,2.5,7),treeMat);crown.position.y=2.55;g.add(trunk,crown);g.position.set(side*(11+Math.random()*8),0,-i*7-10);scene.add(g);scenery.push(g)}}
function makeCar(color=0xe31835){
 const group=new THREE.Group(),bodyMat=mat(color,.26,.35),black=mat(0x10151a,.35,.2),tireMat=mat(0x08090b);
 const add=(geo,m,x,y,z)=>{let o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;group.add(o);return o};
 add(new THREE.BoxGeometry(1.45,.34,2.65),bodyMat,0,.48,0);
 add(new THREE.ConeGeometry(.72,2.2,4),bodyMat,0,.48,-2.15).rotation.x=-Math.PI/2;
 add(new THREE.BoxGeometry(1.1,.18,.9),bodyMat,0,.48,1.35);
 add(new THREE.BoxGeometry(2.0,.12,.48),black,0,.38,-2.25);
 add(new THREE.BoxGeometry(2.0,.15,.45),bodyMat,0,.85,1.45);
 add(new THREE.BoxGeometry(.12,.55,.12),black,-.72,.72,-.15);add(new THREE.BoxGeometry(.12,.55,.12),black,.72,.72,-.15);
 add(new THREE.SphereGeometry(.47,16,12),glass,0,.83,-.1);
 add(new THREE.BoxGeometry(1.65,.12,.35),black,0,1.18,.55);
 for(let x of [-.93,.93])for(let z of [-1.45,1.15]){let w=add(new THREE.CylinderGeometry(.38,.38,.22,16),tireMat,x,.38,z);w.rotation.z=Math.PI/2;let hub=add(new THREE.CylinderGeometry(.19,.19,.23,12),mat(0x9ba4ad,.25,.7),x,.38,z);hub.rotation.z=Math.PI/2}
 for(let x of [-.48,.48]){let lamp=add(new THREE.BoxGeometry(.22,.12,.08),mat(0xfff0c2,.2),x,.58,-2.7)}
 return group;
}
const player=makeCar();player.position.set(0,0,5);scene.add(player);
const opponents=[],pickups=[],particles=[];
const lanes=[-5,0,5];
function spawnOpponent(){let lane=lanes[Math.floor(Math.random()*3)];let c=makeCar([0x1677e8,0xf2f2f2,0xffa500,0x171717,0x17a66a][Math.floor(Math.random()*5)]);c.scale.setScalar(.92+Math.random()*.12);c.position.set(lane,0,-105-Math.random()*22);c.rotation.y=Math.PI;scene.add(c);opponents.push({mesh:c,zSpeed:0})}
function spawnBoost(){let g=new THREE.Group();let ring=new THREE.Mesh(new THREE.TorusGeometry(.75,.18,12,24),gold);ring.rotation.x=Math.PI/2;g.add(ring);let core=new THREE.Mesh(new THREE.OctahedronGeometry(.48),mat(0xfff17a,.15,.5));g.add(core);g.position.set(lanes[Math.floor(Math.random()*3)],1.1,-115);scene.add(g);pickups.push(g)}
function burst(pos){for(let i=0;i<18;i++){let p=new THREE.Mesh(new THREE.IcosahedronGeometry(.12+Math.random()*.15,0),mat([0xff4b16,0xffc21c,0x777777][i%3],.45));p.position.copy(pos);scene.add(p);particles.push({mesh:p,vel:new THREE.Vector3((Math.random()-.5)*.22,Math.random()*.25,(Math.random()-.5)*.22),life:1})}}
let running=false,gameOver=false,speed=125,score=0,elapsed=0,boostLeft=0,boostClock=20,spawnClock=0,steer=0,braking=false,last=performance.now();
const $=id=>document.getElementById(id);
function start(){opponents.forEach(o=>scene.remove(o.mesh));pickups.forEach(o=>scene.remove(o));particles.forEach(o=>scene.remove(o.mesh));opponents.length=pickups.length=particles.length=0;player.position.x=0;speed=125;score=0;elapsed=0;boostLeft=0;boostClock=20;spawnClock=0;running=true;gameOver=false;$('start').classList.add('hidden');$('over').classList.add('hidden');$('boostbar').style.display='none';}
function end(){running=false;gameOver=true;$('finalscore').textContent=Math.floor(score);$('over').classList.remove('hidden')}
$('startBtn').onclick=start;$('restartBtn').onclick=start;
function holdButton(id,fn,release){let b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);fn()});b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);b.addEventListener('lostpointercapture',release)}
let leftHeld=false,rightHeld=false;
holdButton('left',()=>leftHeld=true,()=>leftHeld=false);holdButton('right',()=>rightHeld=true,()=>rightHeld=false);holdButton('brake',()=>braking=true,()=>braking=false);
const keys={};addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true;if(['ArrowLeft','ArrowRight','ArrowDown',' '].includes(e.key))e.preventDefault()});addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
function update(dt){
 if(running){
  elapsed+=dt;speed=Math.min(310,125+Math.floor(elapsed/2)*9);let actual=speed*(braking?.48:1);score+=actual*dt*.08;
  let steerInput=(rightHeld||keys['d']||keys['arrowright']?1:0)-(leftHeld||keys['a']||keys['arrowleft']?1:0);
  player.position.x=THREE.MathUtils.clamp(player.position.x+steerInput*10*dt,-5.5,5.5);player.rotation.z=THREE.MathUtils.damp(player.rotation.z,-steerInput*.12,7,dt);
  camera.position.x=THREE.MathUtils.damp(camera.position.x,player.position.x*.28,3,dt);camera.lookAt(player.position.x*.18,1,-12);
  for(let m of laneMarks){m.position.z+=actual*.12*dt;if(m.position.z>14)m.position.z-=288}
  for(let s of scenery){s.position.z+=actual*.12*dt;if(s.position.z>22)s.position.z-=308}
  spawnClock-=dt;if(spawnClock<=0){spawnOpponent();spawnClock=Math.max(.72,1.45-(speed-125)*.004)}
  boostClock-=dt;if(boostClock<=0){spawnBoost();boostClock=20}
  if(boostLeft>0){boostLeft=Math.max(0,boostLeft-dt);$('boostbar').style.display='block';$('boosttime').textContent=boostLeft.toFixed(1);player.traverse(o=>{if(o.isMesh)o.material.emissive=new THREE.Color(0x351900)})}else{$('boostbar').style.display='none';player.traverse(o=>{if(o.isMesh)o.material.emissive=new THREE.Color(0x000000)})}
  for(let i=opponents.length-1;i>=0;i--){let o=opponents[i];o.mesh.position.z+=actual*.12*dt+10*dt;if(o.mesh.position.z>22){scene.remove(o.mesh);opponents.splice(i,1);score+=20;continue}
   let dx=Math.abs(o.mesh.position.x-player.position.x),dz=Math.abs(o.mesh.position.z-player.position.z);
   if(dx<1.55&&dz<2.65){if(boostLeft>0){burst(o.mesh.position.clone().add(new THREE.Vector3(0,1,0)));scene.remove(o.mesh);opponents.splice(i,1);score+=100}else{end();break}}
  }
  for(let i=pickups.length-1;i>=0;i--){let p=pickups[i];p.position.z+=actual*.12*dt+10*dt;p.rotation.y+=dt*2.5;p.children[0].rotation.z+=dt*1.8;if(p.position.z>18){scene.remove(p);pickups.splice(i,1);continue}if(Math.abs(p.position.x-player.position.x)<1.5&&Math.abs(p.position.z-player.position.z)<2.2){boostLeft=5;scene.remove(p);pickups.splice(i,1)}}
  $('speed').textContent=Math.round(actual*1.45);$('score').textContent=Math.floor(score);$('next').textContent=Math.ceil(boostClock)+'s';
 }
 for(let i=particles.length-1;i>=0;i--){let p=particles[i];p.life-=dt;p.mesh.position.addScaledVector(p.vel,60*dt);p.vel.y-=.008;if(p.life<=0){scene.remove(p.mesh);particles.splice(i,1)}}
}
function animate(now){requestAnimationFrame(animate);let dt=Math.min((now-last)/1000,.04);last=now;update(dt);renderer.render(scene,camera)}
requestAnimationFrame(animate);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7))});
</script>
</body></html>
