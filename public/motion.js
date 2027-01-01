// Shared line icons. Keep text labels for navigation and assistive technology.
const matchUI=(()=>{
 const paths={
  menu:'M3 6h18M3 12h14M3 18h18',
  search:'M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  close:'M5 5l14 14M5 19L19 5',
  people:'M4 21v-2a6 6 0 0 1 12 0v2M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 4q6 3 0 7M18 14q4 1 4 6',
  check:'M4 12l5 5L20 6',plus:'M12 4v16M4 12h16',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  back:'M20 12H4m7-7-7 7 7 7'
 }
 const icon=k=>'<svg class="lineIcon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>'
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const find=q=>document.querySelector(q)
 let query='',searching=false,expanded=false,drag,frame=0
 const hiddenTeams=new Map()
 function hero(){
  const members=state.players.map((name,i)=>'<li style="--n:'+Math.min(i,9)+'">'+esc(name)+'</li>').join('')
  return `<div class="scene" data-detail="${expanded}">
    <div class="reel"><div class="cover"><img alt="" draggable="false">
     <div class="veil"></div><div class="titlePair"><div>Prime<strong>Dariya</strong></div><i>VS</i><div>Prime<strong>Mishra</strong></div></div>
    </div><div class="lineup" aria-hidden="${!expanded}"><h2>Lineup</h2><ol><li>Prime Dariya</li><li>Prime Mishra</li>${members}</ol></div></div>
    <button class="glass" data-scene aria-expanded="${expanded}">${icon('layers')}<span>${expanded?'Matchup':'Lineup'}</span></button>
    <div class="pager" aria-hidden="true"><i></i><i></i></div>
   </div>`
 }
 function updateScene(open){
   const el=find('.scene')
   if(!el)return
   expanded=open
   el.dataset.detail=String(open)
   el.querySelector('.lineup').setAttribute('aria-hidden',String(!open))
   el.querySelector('[data-scene]').setAttribute('aria-expanded',String(open))
   el.querySelector('[data-scene] span').textContent=open?'Matchup':'Lineup'
   el.style.removeProperty('--shift')
 }
 function squads(html,key){
   const closed=hiddenTeams.get(key)
   return `<button class="teamSwitch" data-teams="${key}" aria-expanded="${!closed}">${icon('people')}Squads<span></span></button><div class="squadLists" ${closed?'hidden':''}>${html}</div>`
 }
 function search(){
   return '<div class="findPlayer"><button type="button" data-find aria-label="Find a player" aria-expanded="false">'+icon('search')+'</button></div>'
 }
 function filterList(){
   let count=0
   for(const el of document.querySelectorAll('.people button')){
     el.hidden=!normalize(el.textContent).includes(normalize(query))
     if(!el.hidden)count++
   }
   const empty=find('#searchEmpty')
   if(empty)empty.hidden=count>0||!query
 }
 function showSearch(focus){
   const shell=find('.findPlayer')
   if(!shell)return
   const btn=shell.querySelector('button')
   btn.setAttribute('aria-expanded',String(searching))
   btn.setAttribute('aria-label',searching?'Close search':'Find a player')
   btn.innerHTML=icon(searching?'close':'search')
   if(searching){
     const input=document.createElement('input')
     input.type='search';input.placeholder='Find a player';input.setAttribute('aria-label','Find a player')
     input.value=query
     input.oninput=()=>{query=input.value;filterList()}
     input.onkeydown=e=>{if(e.key==='Escape')btn.click();if(e.key==='Enter')input.blur()}
     shell.prepend(input)
     if(focus)input.focus()
   }else{
     shell.querySelector('input')?.remove();query=''
   }
   filterList()
 }
 function camera(){
   frame=0
   const scene=find('.scene')
   if(!scene||reduce.matches)return
   const r=scene.getBoundingClientRect()
   if(r.bottom>0)scene.style.setProperty('--pan',Math.min(32,Math.max(0,(110-r.top)*.14))+'px')
 }
 function mount(){
   const scene=find('.scene')
   if(!scene)return
   scene.querySelector('img').src=portrait.currentSrc||portrait.src
   camera()
   if(searching)showSearch(false)
 }
 window.addEventListener('scroll',()=>{if(!frame)frame=requestAnimationFrame(camera)},{passive:true})
 // Mobile browsers can suppress the compatibility click immediately after a swipe.
 let touchSearch=0
 document.addEventListener('pointerup',e=>{
   const btn=e.target.closest('[data-find]')
   if(!btn||e.pointerType!=='touch'||!e.isPrimary)return
   const r=btn.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return
   touchSearch=performance.now()
   searching=!searching
   showSearch(true)
 })
 document.addEventListener('click',e=>{
   const el=e.target.closest('button')
   if(!el)return
   if(el.matches('[data-scene]'))updateScene(!expanded)
   if(el.matches('[data-find]')&&(!e.detail||!touchSearch||performance.now()-touchSearch>500)){
     searching=!searching
     showSearch(true)
   }
   if(el.matches('[data-teams]')){
     const hide=el.getAttribute('aria-expanded')==='true'
     hiddenTeams.set(el.dataset.teams,hide)
     el.setAttribute('aria-expanded',String(!hide))
     el.nextElementSibling.hidden=hide
   }
   if(el.matches('[data-action="clear"],[data-action^="tab-"],[data-action="next"]')){
     query='';searching=expanded=false
   }
 },true)
 document.addEventListener('pointerdown',e=>{
   const scene=e.target.closest('.scene')
   if(!scene||e.target.closest('button')||!e.isPrimary)return
   drag={scene,id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,last:e.clientX,v:0}
   scene.setPointerCapture(e.pointerId)
 })
 document.addEventListener('pointermove',e=>{
   const glass=e.target.closest('.glass,.teamSwitch,.chooseMode .primary')
   if(glass&&!reduce.matches){
     const r=glass.getBoundingClientRect()
     glass.style.setProperty('--shine',e.clientX-r.left+'px')
   }
   if(!drag||drag.id!==e.pointerId)return
   const d=drag,dx=e.clientX-d.x
   if(!d.locked&&Math.abs(e.clientY-d.y)>Math.abs(dx)+5){drag=null;return}
   if(!d.locked&&Math.abs(dx)<6)return
   d.locked=true
   d.v=(e.clientX-d.last)/Math.max(1,e.timeStamp-d.t);d.last=e.clientX;d.t=e.timeStamp
   const width=d.scene.clientWidth
   let pos=dx-(expanded?width:0)
   if(pos>0)pos=36*Math.tanh(pos/100)
   if(pos< -width)pos=-width+36*Math.tanh((pos+width)/100)
   d.scene.classList.add('moving')
   d.scene.style.setProperty('--shift',pos+'px')
 })
 function release(e){
   if(!drag||drag.id!==e.pointerId)return
   const d=drag;drag=null
   d.scene.classList.remove('moving')
   if(!d.locked||e.type==='pointercancel')return updateScene(expanded)
   const speed=e.timeStamp-d.t<85?Math.max(-2,Math.min(2,d.v)):0
   const offset=d.last-d.x+speed*145
   updateScene(Math.abs(offset)>d.scene.clientWidth*.3?offset<0:expanded)
 }
 for(const type of ['pointerup','pointercancel'])document.addEventListener(type,release)
 // A short press opens the normal confirmation dialog, including keyboard activation.
 let hold
 function stop(){
   if(!hold)return
   clearTimeout(hold.timer);hold.el.classList.remove('holding');hold=null
 }
 document.addEventListener('pointerdown',e=>{
   const el=e.target.closest('[data-live="end"],[data-action="reset"]')
   if(!el||!e.isPrimary||e.button!==0)return
   stop();el.classList.add('holding')
   hold={el,timer:setTimeout(()=>{
     stop()
     if(!el.isConnected||document.hidden||find('dialog[open]'))return
     el.click()
     find('#action [data-live="terminate"],#action [data-action="clear"]')?.click()
   },1100)}
 })
 document.addEventListener('pointermove',e=>{
   if(!hold)return
   const b=hold.el.getBoundingClientRect()
   if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)stop()
 })
 for(const type of ['pointerup','pointercancel','scroll'])window.addEventListener(type,stop,true)
 window.addEventListener('blur',stop)
 function keyboard(){
   const vv=window.visualViewport
   const editing=document.activeElement?.matches('input,textarea,select')
   const inset=vv?Math.max(0,innerHeight-vv.height-vv.offsetTop):0
   document.body.classList.toggle('typing',!!editing)
   document.documentElement.style.setProperty('--inset',editing?inset+'px':'0px')
   if(editing&&vv){
     const el=document.activeElement,r=el.getBoundingClientRect()
     if(r.bottom>vv.offsetTop+vv.height-65||r.top<vv.offsetTop+56)el.scrollIntoView({block:'center'})
   }
 }
 window.visualViewport?.addEventListener('resize',keyboard)
 for(const type of ['focusin','focusout'])document.addEventListener(type,()=>requestAnimationFrame(keyboard))
 find('#menu').innerHTML=icon('menu')
 find('#install').innerHTML=icon('download')+' Install'
 return {mount,hero,search,icon,squads}
})()
