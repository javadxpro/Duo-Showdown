'use strict';
(() => {
  const canvas=document.querySelector('#fx-canvas'); if(!canvas)return;
  const ctx=canvas.getContext('2d',{alpha:true});
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let particles=[],raf=0,w=0,h=0,lightRaf=0,lighting=false,stageW=64,stageH=36,mouse={x:.5,y:.4};
  const stage=document.querySelector('.stage-card');
  const lightCanvas=document.createElement('canvas');lightCanvas.className='normal-light';lightCanvas.setAttribute('aria-hidden','true');
  const low=document.createElement('canvas'),lctx=low.getContext('2d',{willReadFrequently:true});
  if(stage){stage.prepend(lightCanvas);}
  const l2=lightCanvas.getContext('2d');
  const resize=()=>{const dpr=Math.min(1.5,devicePixelRatio||1);w=innerWidth;h=innerHeight;canvas.width=w*dpr;canvas.height=h*dpr;canvas.style.width=`${w}px`;canvas.style.height=`${h}px`;ctx.setTransform(dpr,0,0,dpr,0,0);if(stage){const r=stage.getBoundingClientRect();stageW=Math.max(1,r.width);stageH=Math.max(1,r.height);lightCanvas.width=Math.round(stageW*dpr);lightCanvas.height=Math.round(stageH*dpr);lightCanvas.style.width=`${stageW}px`;lightCanvas.style.height=`${stageH}px`;low.width=64;low.height=36}};
  resize();addEventListener('resize',resize,{passive:true});
  const draw=()=>{ctx.clearRect(0,0,w,h);particles=particles.filter(p=>p.life>0);for(const p of particles){const ox=p.x,oy=p.y;p.x+=p.vx;p.y+=p.vy;p.vx*=.985;p.vy=p.vy*.985+.035;p.life-=p.decay;ctx.globalAlpha=Math.max(0,p.life*.38);ctx.strokeStyle=p.color;ctx.lineWidth=Math.max(1,p.size*.65);ctx.beginPath();ctx.moveTo(ox,oy);ctx.lineTo(p.x-p.vx*2,p.y-p.vy*2);ctx.stroke();ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.shadowColor=p.color;ctx.shadowBlur=p.glow;ctx.beginPath();if(p.shape==='star'){ctx.font=`${p.size}px sans-serif`;ctx.fillText('✦',p.x,p.y)}else{ctx.arc(p.x,p.y,p.size*Math.min(1,p.life*2),0,Math.PI*2);ctx.fill()}}ctx.globalAlpha=1;ctx.shadowBlur=0;if(particles.length)raf=requestAnimationFrame(draw);else raf=0};
  const burst=(x,y,{count=20,colors=['#a98aff','#60e0c0','#ffd36e','#ff718f'],power=5,shape='dot'}={})=>{if(reduce)return;for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,s=(.5+Math.random())*power;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-1,life:1,decay:.012+Math.random()*.024,size:2+Math.random()*4,color:colors[i%colors.length],glow:4+Math.random()*10,shape})}if(!raf)raf=requestAnimationFrame(draw)};
  const at=(el,opts)=>{const r=el?.getBoundingClientRect?.();if(r)burst(r.left+r.width/2,r.top+r.height/2,opts)};
  const shake=(amount=5)=>{if(reduce)return;document.documentElement.style.setProperty('--shake',`${amount}px`);document.body.classList.remove('screen-shake');void document.body.offsetWidth;document.body.classList.add('screen-shake');setTimeout(()=>document.body.classList.remove('screen-shake'),280)};
  const hitStop=(ms=65)=>{if(reduce)return;document.body.classList.add('hit-stop');setTimeout(()=>document.body.classList.remove('hit-stop'),ms)};
  const confetti=()=>burst(w/2,h*.3,{count:100,power:9,shape:'star',colors:['#ffc857','#b18cff','#ff78a7','#58e2bf','#71c5ff']});
  const nearMiss=el=>{at(el,{count:10,power:3,colors:['#ffd36e','#ff718f']});el?.classList.add('near-miss');setTimeout(()=>el?.classList.remove('near-miss'),450)};
  const parallax=(x,y)=>{document.documentElement.style.setProperty('--px',`${x}px`);document.documentElement.style.setProperty('--py',`${y}px`)};
  document.addEventListener('pointermove',e=>{if(innerWidth>700)parallax((e.clientX/innerWidth-.5)*10,(e.clientY/innerHeight-.5)*8);if(stage){const r=stage.getBoundingClientRect();mouse={x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))}}},{passive:true});
  // Tiny procedural height-field -> finite-difference normals -> diffuse 2D light.
  const height=(x,y)=>.18*Math.exp(-((x-.27)**2+(y-.36)**2)*24)+.15*Math.exp(-((x-.72)**2+(y-.69)**2)*30)+.035*Math.sin(x*15)*Math.cos(y*11);
  function renderNormalLight(now){if(!lighting||!stage){lightRaf=0;return}if(!reduce&&now%45<20){const image=lctx.createImageData(64,36),d=image.data;const pulse=.78+.22*Math.sin(now*.0013),lx=.5+.32*Math.sin(now*.00031),ly=.43+.3*Math.cos(now*.00027);for(let y=0;y<36;y++)for(let x=0;x<64;x++){const u=x/63,v=y/35,eps=.012,nx=-(height(u+eps,v)-height(u-eps,v))*25,ny=-(height(u,v+eps)-height(u,v-eps))*25,nz=1,len=Math.hypot(nx,ny,nz),vx=(lx-u)*1.8,vy=(ly-v)*1.8,vz=.92,vl=Math.hypot(vx,vy,vz),diff=Math.max(0,(nx*vx+ny*vy+nz*vz)/(len*vl)),spot=Math.max(0,1-Math.hypot((u-mouse.x)*1.25,(v-mouse.y)*1.4)),i=(y*64+x)*4;d[i]=116;d[i+1]=103;d[i+2]=255;d[i+3]=Math.round((diff*.22+spot*.3)*92*pulse)}lctx.putImageData(image,0,0);l2.clearRect(0,0,lightCanvas.width,lightCanvas.height);l2.imageSmoothingEnabled=true;l2.drawImage(low,0,0,lightCanvas.width,lightCanvas.height)}lightRaf=requestAnimationFrame(renderNormalLight)}
  const light=on=>{lighting=!!on;if(on){resize();if(!lightRaf)lightRaf=requestAnimationFrame(renderNormalLight);}if(!on&&lightRaf){cancelAnimationFrame(lightRaf);lightRaf=0;if(l2)l2.clearRect(0,0,lightCanvas.width,lightCanvas.height)}};
  window.DuoFX={burst,at,shake,hitStop,confetti,nearMiss,parallax,light,get reducedMotion(){return reduce}};
})();
