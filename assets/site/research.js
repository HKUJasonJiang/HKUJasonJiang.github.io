"use strict";

function setupMap(track) {
  const atlas = track.parentNode;
  const network = track.querySelector(".network");
  const route = network.querySelector(".route");
  const stops = [...network.querySelectorAll("li")];
  const dates = [...network.querySelectorAll("[data-date]")];
  const facets = all("[data-toggle]");
  const checks = all("[data-work]");
  const groups = all("[data-group]");
  const options = get("#map-options");
  const filter = get(".filter-toggle");
  const key = "jun-map-hidden-v1";
  const viewKey = "jun-work-view-v2";
  const viewButtons = all(".view-switch button");
  const list = get("#work-list");
  const mapOnly = all(".map-heading .legend, .map-tools, #publications, #projects");
  const listOnly = all(".map-heading .browse-all, #map-title .entry-count");
  const projectLink = get('#navigation a[href="#projects"]');
  let view = new URLSearchParams(location.search).get("view");
  try { view ||= localStorage.getItem(viewKey); } catch { /* Use the default list. */ }
  let listMode = view!=="map" || location.hash.startsWith("#list-");
  const hidden = new Set();
  const lane = item => item.parentElement.dataset.lane;
  const visible = () => stops.filter(item => !item.hidden);
  try {
    const ids = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(ids)) for (const id of ids) hidden.add(id);
  } catch { /* Storage is optional. */ }
  const peek = atlas.querySelector(".peek");
  const indexBar = get(".date-index");
  const jumps = all("[data-jump]");
  const left = get(".prev");
  const right = get(".next");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let current, timer, pointer, dragged;
  let centers=[], preferredDate, layoutWidth, requestedDate, slotWidth=1, snapTimer;
  const centerOf = stop => stop.getBoundingClientRect().left - network.getBoundingClientRect().left + stop.offsetWidth / 2;
  // Center the target as closely as possible while preserving whole columns at both edges.
  function aligned(x) {
    const max=track.scrollWidth-track.clientWidth;
    const column=Math.round(x/slotWidth-0.001);
    return Math.max(0,Math.min(max,column*slotWidth));
  }
  function alignAfterScroll() {
    clearTimeout(snapTimer);
    snapTimer=setTimeout(()=>{
      if (pointer || Math.abs(track.scrollLeft-aligned(track.scrollLeft))<1) return;
      track.scrollTo({left:aligned(track.scrollLeft),behavior:reduced.matches?"instant":"smooth"});
    },190);
  }

  function close() {
    clearTimeout(timer);
    current?.classList.remove("raised");
    current = null;
    peek.hidden = true;
  }
  function previewStop(stop) {
    if (pointer || dragged || !options.hidden || track.clientWidth < 450) return;
    close();
    current = stop;
    stop.classList.add("raised");
    const lane = stop.parentElement.dataset.lane;
    peek.className = "peek " + lane;
    peek.dataset.for = stop.dataset.id;
    const content = stop.querySelector(".teaser").cloneNode(true);
    peek.querySelector(".peek-text").replaceChildren(...content.childNodes);
    const split = stop.querySelector(".mini .split-cover");
    const poster = peek.querySelector(":scope > img");
    peek.querySelector(":scope > .split-cover")?.remove();
    poster.hidden = Boolean(split);
    if (split) poster.after(split.cloneNode(true));
    else poster.src = stop.dataset.preview;
    peek.href = stop.querySelector("a").href;
    peek.hidden = false;
    const dest = stop.getBoundingClientRect();
    const origin = atlas.getBoundingClientRect();
    const top = get("header").offsetHeight + 7;
    const above = dest.top-top, below = innerHeight-dest.bottom-8;
    if (Math.max(above,below)<peek.offsetHeight) peek.classList.add("compact");
    const width=peek.offsetWidth, height=peek.offsetHeight;
    let x = dest.left + (dest.width-width)/2;
    let y = above>=height || above>below ? dest.top-height : dest.bottom;
    if (Math.max(above,below)<height-12 && (dest.left-origin.left>=width || origin.right-dest.right>=width)) {
      x = origin.right-dest.right>=width ? dest.right-5 : dest.left-width+5;
      y = dest.top + (dest.height-height)/2;
    }
    peek.style.left = Math.max(0,Math.min(origin.width-width,x-origin.left))+"px";
    y = Math.max(top,Math.min(y,innerHeight-height-8));
    peek.style.top = y-origin.top+"px";
  }

  function progress() {
    if (listMode) return;
    const width = track.clientWidth;
    const max = track.scrollWidth - width;
    left.disabled = track.scrollLeft <= 1;
    right.disabled = track.scrollLeft >= max-1;
    track.classList.toggle("fade-left", !left.disabled);
    track.classList.toggle("fade-right", !right.disabled);
    get(".arrows").hidden = max<2;
    if (max<2 || !centers.length) return;
    const x=track.scrollLeft+width/2;
    const requested=centers.find(c=>c.date===requestedDate);
    // At either end of the track several years can share a scroll position.
    const atTarget=requested && Math.abs(track.scrollLeft-aligned(requested.x-width/2))<1;
    const nearest=atTarget?requested:left.disabled?centers[0]:right.disabled?centers.at(-1):
      centers.reduce((a,b)=>Math.abs(a.x-x)<=Math.abs(b.x-x)?a:b);
    for(const jump of jumps) {
      if(jump.dataset.jump===nearest.date) jump.setAttribute("aria-current","date");
      else jump.removeAttribute("aria-current");
    }
    const active=indexBar.querySelector("[aria-current]");
    if(active && indexBar.scrollWidth>indexBar.clientWidth) {
      const delta=active.getBoundingClientRect().left-indexBar.getBoundingClientRect().left;
      if(delta<0 || delta+active.offsetWidth>indexBar.clientWidth) indexBar.scrollLeft+=delta+(active.offsetWidth-indexBar.clientWidth)/2;
    }
    const inView=centers.filter(c=>Math.abs(c.x-x)<(width+c.span)/2);
    const trim=width<740 && !inView.some(c=>c.bottom);
    track.classList.toggle("trim",trim);
    track.classList.toggle("trim-early",trim && !inView.some(c=>c.research));
  }

  function jumpTo(date,animate=false) {
    const center=centers.find(c=>c.date===date);
    if (!center) return;
    requestedDate=date;
    track.scrollTo({left:aligned(center.x-track.clientWidth/2),behavior:animate&&!reduced.matches?"smooth":"instant"});
    progress();
  }
  function layoutMap() {
    if (atlas.hidden) return;
    close();
    clearTimeout(snapTimer);
    const resized=layoutWidth!==track.clientWidth;
    layoutWidth=track.clientWidth;
    centers=[];
    track.classList.remove("trim","trim-early");
    const shown=visible();
    const periods=dates.map(date=>{
      const items=shown.filter(s=>s.dataset.period===date.dataset.date);
      date.hidden=!items.length;
      const row=name=>items.filter(s=>lane(s)===name);
      return {date,main:row("research"),above:row("project"),below:row("collab")};
    }).filter(p=>!p.date.hidden);
    const primary=shown.some(s=>lane(s)==="research");
    const upper=shown.some(s=>lane(s)==="project");
    const lower=shown.some(s=>lane(s)==="collab");
    // Keep a comfortable slot for each illustration. Extra years scroll off canvas.
    const compact=layoutWidth<590;
    const pad=compact?6:12;
    const slots=Math.max(2,Math.floor((layoutWidth-2*pad)/(compact?174:215)));
    const unit=(layoutWidth-2*pad)/slots;
    slotWidth=unit;
    const art=Math.round(Math.min(compact?162:200,unit*.89));
    const photo=Math.round(Math.min(compact?83:110,unit*.51));
    const partner=Math.round(Math.min(compact?102:128,unit*.65));
    const axis=primary||upper ? Math.max(art+53,photo+134) : 45;
    const gap=primary?(compact?110:122):59;
    const depth=lower?gap+partner+94:primary?112:52;
    network.style.setProperty("--axis",axis+"px");
    network.style.setProperty("--branch",gap+"px");
    network.style.setProperty("--art",art+"px");
    network.style.setProperty("--photo",photo+"px");
    network.style.setProperty("--partner",partner+"px");
    network.style.height=axis+depth+"px";
    // Years follow chronological order. Each year only takes the space its visible nodes need.
    for(const p of periods) {
      p.projectWidth=p.above.length*unit;
      p.width=p.projectWidth+Math.max(p.main.length,p.below.length)*unit;
    }
    const base=periods.reduce((total,p)=>total+p.width,0);
    const scale=Math.min(1.25,Math.max(1,(track.clientWidth-pad*2)/base));
    const width=Math.max(track.clientWidth,Math.round(base*scale+pad*2));
    network.style.width=width+"px";
    const margin=(width-base*scale)/2;
    const lines=[];
    function draw(kind,d) {
      lines.push(`<path class="${kind}" d="${d}"/>`);
    }
    function place(stops,x,width) {
      return stops.map((item,i)=>{
        const cell=width/stops.length;
        const center=x+(i+.5)*cell;
        const slot=Math.min(cell-6,250);
        item.style.left=(center-slot/2)+"px";
        item.style.width=slot+"px";
        return center;
      });
    }
    function fork(name,fromX,fromY,xs,toY) {
      if(!xs.length) return;
      const dir=Math.sign(toY-fromY);
      const mid=toY-dir*19;
      const r=Math.min(13,Math.abs(mid-fromY)*.42);
      for(const target of xs) {
        const dx=target-fromX;
        if (Math.abs(dx)<3) {
          draw(name,`M${fromX} ${fromY} V${toY}`);
          continue;
        }
        const turn=Math.sign(dx)*Math.min(Math.abs(dx)/2,r);
        draw(name,`M${fromX} ${fromY} V${mid-dir*r} q0 ${dir*r} ${turn} ${dir*r}
          H${target-turn} q${turn} 0 ${turn} ${dir*r} V${toY}`);
      }
    }
    let cursor=margin;
    const first=periods.findIndex(p=>p.main.length);
    const future=periods.find(p=>p.date.dataset.date==="future");
    const finish=width-margin+4;
    const futureStart=future?finish-future.width*scale:finish;
    const researchStart=first===-1 ? finish : margin+periods.slice(0,first).reduce((x,p)=>x+p.width*scale,0);
    draw("earlier",`M${margin-4} ${axis} H${researchStart}`);
    if (primary) draw("spine",`M${researchStart} ${axis} H${futureStart}`);
    if (future) draw("future",`M${futureStart} ${axis} H${finish}`);
    for(const p of periods) {
      const size=p.width*scale;
      const topWidth=p.projectWidth*scale;
      const mainX=cursor+topWidth;
      // When projects and papers share a year, route the upper fork through
      // its own columns so it never crosses a research illustration.
      const x=cursor+(topWidth || size)/2;
      const year=p.date.dataset.date;
      centers.push({x:cursor+size/2,date:year,span:size,bottom:p.below.length>0,research:p.main.length>0});
      p.date.style.left=x+"px";
      p.date.classList.toggle("has-main",!!p.main.length);
      const up=place(p.above,cursor,topWidth);
      const core=place(p.main,mainX,size-topWidth);
      const down=place(p.below,mainX,size-topWidth);
      for(const stop of p.main) stop.classList.toggle("date-node",core.length===1&&!up.length);
      fork("project",x,axis,up,axis-62);
      if (down.length) {
        let root=x;
        // If a title sits under the year, use the adjacent gutter for the branch.
        let startY=axis;
        if (core.some(c=>Math.abs(c-root)<(size-topWidth)/core.length*.4)) {
          const cell=(size-topWidth)/core.length;
          root=mainX+Math.round((x-mainX)/cell)*cell;
          if(root>width-13) root-=cell;
          root=Math.max(8,root);
          const dir=Math.sign(root-x);
          draw("collab",`M${x+dir*15} ${axis+9} H${root-dir*13} q${dir*13} 0 ${dir*13} 13`);
          startY+=22;
        }
        fork("collab",root,startY,down,axis+gap);
      }
      cursor+=size;
    }
    route.innerHTML=lines.join("");
    jumps.forEach(j=>j.hidden=!centers.some(c=>c.date===j.dataset.jump));
    preferredDate=periods.filter(p=>p.main.length && /^\d{4}$/.test(p.date.dataset.date)).at(-1)?.date.dataset.date || centers[0].date;
    if (resized) return jumpTo(preferredDate);
    progress();
  }

  function updateOverview() {
    const empty=!visible().length;
    get(".map-empty").hidden=listMode || !empty;
    atlas.hidden=listMode || empty;
    list.hidden=!listMode;
    if (listMode || empty) get(".arrows").hidden=true;
    for (const b of viewButtons) b.setAttribute("aria-pressed",String((b.dataset.view==="list")===listMode));
    for (const node of mapOnly) node.hidden=listMode;
    for (const node of listOnly) node.hidden=!listMode;
    projectLink.href=listMode ? "#list-projects" : "#projects";
    if (!listMode && !empty) layoutMap();
    markSection();
  }
  for (const b of viewButtons) b.addEventListener("click",()=>{
    const mode=b.dataset.view;
    if ((mode==="list")===listMode) return;
    showOptions(false);
    clearTimeout(snapTimer);
    listMode=mode==="list";
    try { localStorage.setItem(viewKey,mode); } catch { /* Keep the live selection. */ }
    const address=new URL(location.href);
    address.searchParams.set("view",mode);
    address.hash="map";
    history.replaceState(history.state,"",address);
    updateOverview();
    get("#map").scrollIntoView({behavior:reduced.matches?"instant":"smooth"});
  });

  function applyFilters(save=false) {
    for (const s of stops) s.hidden=hidden.has(s.dataset.id);
    for (const input of checks) input.checked=!hidden.has(input.dataset.work);
    for (const input of groups) {
      const group=stops.filter(s=>s.dataset.period===input.dataset.group);
      input.checked=group.every(s=>!s.hidden);
      input.indeterminate=!input.checked && group.some(s=>!s.hidden);
    }
    for (const button of facets) {
      const members=stops.filter(s=>lane(s)===button.dataset.toggle);
      button.hidden=members.length===0;
      const state=members.every(s=>s.hidden)?"false":members.some(s=>s.hidden)?"mixed":"true";
      button.setAttribute("aria-pressed",state);
    }
    const n=visible().length;
    const count=get(".num-hidden");
    count.hidden=n===stops.length;
    count.textContent=n+"/"+stops.length;
    get(".tally").textContent=chinese ? `显示 ${n} / ${stops.length} 项` : `Showing ${n} of ${stops.length}`;
    updateOverview();
    if (save) {
      try { localStorage.setItem(key,JSON.stringify([...hidden])); } catch {}
    }
  }
  function toggle(items,show) {
    for(const s of items) {
      if(show) hidden.delete(s.dataset.id);
      else hidden.add(s.dataset.id);
    }
    applyFilters(true);
    const selected=show && items.length!==stops.length ? items[0]?.dataset.period : null;
    if(!listMode && !atlas.hidden && centers.length) jumpTo(selected || preferredDate);
  }
  function showOptions(open) {
    close();
    options.hidden=!open;
    filter.setAttribute("aria-expanded",String(open));
    if(open && options.getBoundingClientRect().bottom>innerHeight-8) {
      get("#map").scrollIntoView({behavior:"instant"});
    }
  }
  for (const b of facets) b.addEventListener("click",()=>{
    toggle(stops.filter(s=>lane(s)===b.dataset.toggle),b.getAttribute("aria-pressed")==="false");
  });
  for (const b of all("[data-reset]")) b.addEventListener("click",()=>toggle(stops,true));
  for (const input of checks) input.addEventListener("change",()=>toggle(stops.filter(s=>s.dataset.id===input.dataset.work),input.checked));
  for (const input of groups) input.addEventListener("change",()=>toggle(stops.filter(s=>s.dataset.period===input.dataset.group),input.checked));
  filter.addEventListener("click",()=>showOptions(options.hidden));
  get(".done").addEventListener("click",()=>{showOptions(false); filter.focus({preventScroll:true});});
  document.addEventListener("click",e=>{if(!options.hidden && !options.contains(e.target) && !filter.contains(e.target)) showOptions(false);});
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&!options.hidden){showOptions(false);filter.focus({preventScroll:true});}
  });
  options.addEventListener("focusout",e=>{
    if(e.relatedTarget && !options.contains(e.relatedTarget) && e.relatedTarget!==filter) showOptions(false);
  });
  for(const jump of jumps) jump.addEventListener("click",()=>jumpTo(jump.dataset.jump,true));
  function advance(dir) {
    requestedDate=null;
    track.scrollTo({left:aligned(track.scrollLeft+dir*slotWidth),behavior:reduced.matches?"instant":"smooth"});
  }
  left.addEventListener("click", () => advance(-1));
  right.addEventListener("click", () => advance(1));
  track.addEventListener("scroll", () => {
    if (atlas.hidden) return;
    close(); progress(); alignAfterScroll();
  },{passive:true});
  track.addEventListener("wheel", event => {
    if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX)>=Math.abs(event.deltaY)) return;
    if (event.deltaY<0 ? left.disabled : right.disabled) return;
    event.preventDefault();
    track.scrollLeft += event.deltaY * (event.deltaMode===1 ? 24 : 1);
  },{passive:false});
  track.addEventListener("pointerdown", event => {
    if (event.pointerType === "touch" || event.button !== 0) return;
    dragged=false;
    pointer={id:event.pointerId,x:event.clientX,left:track.scrollLeft};
  });
  track.addEventListener("pointermove", event => {
    if (!pointer || pointer.id!==event.pointerId) return;
    const dx=event.clientX-pointer.x;
    if (!dragged && Math.abs(dx)<5) return;
    track.setPointerCapture(event.pointerId);
    dragged=true;
    track.classList.add("dragging");
    track.scrollLeft=pointer.left-dx;
  });
  function endDrag() {
    pointer=null;
    track.classList.remove("dragging");
    if (dragged) alignAfterScroll();
    setTimeout(()=>{dragged=false;},0);
  }
  window.addEventListener("pointerup",endDrag);
  window.addEventListener("pointercancel",endDrag);
  track.addEventListener("click", e=>{if (dragged) e.preventDefault();},true);
  track.addEventListener("keydown", event => {
    if (event.key==="Escape") return close();
    const keys=["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const from=event.target.closest("li");
    const rows=all(".network .stops").map(list=>[...list.children].filter(s=>!s.hidden)).filter(items=>items.length);
    if(!rows.length) return;
    const row=rows.find(r=>r.includes(from)) || rows[0];
    const index=row.indexOf(from);
    let item;
    if (/Up|Down/.test(event.key)) {
      const choices=rows[rows.indexOf(row)+(event.key==="ArrowUp"?-1:1)];
      if (!choices) return;
      const x=from?centerOf(from):track.scrollLeft;
      item=choices.reduce((a,b)=>Math.abs(centerOf(a)-x)<Math.abs(centerOf(b)-x)?a:b);
    } else {
      const n=event.key==="Home"?0:event.key==="End"?row.length-1:index+(event.key==="ArrowRight"?1:-1);
      item=row[Math.max(0,Math.min(row.length-1,n))];
    }
    item.querySelector("a").focus({preventScroll:true});
    track.scrollLeft=aligned(centerOf(item)-track.clientWidth/2);
    requestAnimationFrame(()=>previewStop(item));
  });
  const later = () => {clearTimeout(timer);timer=setTimeout(close,115);};
  for (const stop of stops) {
    stop.querySelector(".film-link")?.addEventListener("pointerenter",close);
    stop.querySelector(".film-link")?.addEventListener("click",close);
    stop.addEventListener("pointerenter", event => {
      if (event.pointerType==="mouse" && track.clientWidth>530) {
        clearTimeout(timer);
        timer=setTimeout(()=>previewStop(stop),90);
      }
    });
    stop.addEventListener("pointerleave",later);
    stop.addEventListener("focusin", e=>{if(e.target.matches("a:focus-visible")) previewStop(stop);});
    stop.addEventListener("focusout",close);
  }
  peek.addEventListener("pointerenter",()=>clearTimeout(timer));
  peek.addEventListener("pointerleave",later);
  document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
  document.addEventListener("languagechange",()=>applyFilters());
  const sizes=new ResizeObserver(()=>{if(!atlas.hidden && layoutWidth!==track.clientWidth) layoutMap();});
  sizes.observe(track);
  function restore() {
    const target=stops.find(s=>location.hash==="#map-"+s.dataset.id);
    const entry=target && get("#entry-"+target.dataset.id);
    // A detail page can belong to the full timeline but be absent from the shortlist.
    if (target && !entry) listMode=false;
    if (target && !listMode) hidden.delete(target.dataset.id);
    applyFilters();
    if (listMode) {
      if (entry) entry.scrollIntoView({behavior:"instant",block:"center"});
      if (/^#(list-)?projects$/.test(location.hash)) get("#list-projects").scrollIntoView({behavior:"instant"});
      if (/^#(list-)?publications$/.test(location.hash)) get("#map").scrollIntoView({behavior:"instant"});
      return;
    }
    if(!target) return;
    jumpTo(target.dataset.period);
    const x=centerOf(target)-track.scrollLeft;
    if(x<slotWidth*.45 || x>track.clientWidth-slotWidth*.45) track.scrollLeft=aligned(centerOf(target)-track.clientWidth/2);
    get("#map").scrollIntoView({behavior:"instant"});
  }
  window.addEventListener("hashchange",restore);
  window.addEventListener("pageshow",close);
  restore();
}
if (get("#track")) setupMap(get("#track"));
const backLink=get(".back-map");
if (backLink?.dataset.return) {
  const dest=new URL(backLink.href);
  const view=new URLSearchParams(location.search).get("view");
  if (view==="list" || view==="map") dest.searchParams.set("view",view);
  dest.hash="map-"+backLink.dataset.return;
  backLink.href=dest.href;
}

for (const player of all(".project-film")) {
  const video=player.querySelector("video");
  const englishSource=video.getAttribute("src");
  const jumps=[...player.querySelectorAll("[data-seek]")];
  const modal=player.closest("dialog");
  function play() {
    // Native controls remain available if the browser requires another tap.
    video.play().catch(()=>{});
  }
  function localizeFilm() {
    const src=chinese ? video.dataset.zhSrc : englishSource;
    if (src===video.getAttribute("src")) return;
    const time=video.currentTime, resume=!video.paused;
    video.src=src;
    if (time>0) video.currentTime=time;
    if (resume) play();
  }
  localizeFilm();
  document.addEventListener("languagechange",localizeFilm);
  for (const jump of jumps) jump.addEventListener("click",()=>{
    video.currentTime=Number(jump.dataset.seek);
    play();
  });
  video.addEventListener("timeupdate",()=>{
    const active=jumps.findLast(b=>Number(b.dataset.seek)<=video.currentTime);
    for (const b of jumps) {
      if (b===active) b.setAttribute("aria-current","time");
      else b.removeAttribute("aria-current");
    }
  });
  if (modal) {
    for (const trigger of all('[aria-controls="'+modal.id+'"]')) trigger.addEventListener("click",()=>{
      modal.showModal();
      play();
    });
    modal.addEventListener("close",()=>video.pause());
  } else {
    get('.actions a[href="#film"]')?.addEventListener("click",play);
  }
}

const chapters = all(".story-body section");
if (chapters.length) {
  const links = all(".story aside a");
  function highlightChapter() {
    const top = chapterTop();
    const index = Math.max(0, chapters.findLastIndex(el=>el.getBoundingClientRect().top<=top));
    links.forEach((link,n)=>{
      if (index===n) link.setAttribute("aria-current","location");
      else link.removeAttribute("aria-current");
    });
  }
  window.addEventListener("scroll",highlightChapter,{passive:true});
  window.addEventListener("resize",highlightChapter);
  document.addEventListener("languagechange",highlightChapter);
  highlightChapter();
}

const lab=get(".wave-lab");
if (lab) {
  const events=all("[data-quake]");
  const traces=all("[data-trace]");
  events.forEach((button,n)=>button.addEventListener("click",()=>{
    events.forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
    for (const img of traces) img.src=new URL(`wave-${button.dataset.quake}-${img.dataset.trace}.svg`,img.src).href;
    for (const score of all("[data-scores]")) score.textContent=score.dataset.scores.split(" ")[n];
  }));
  const legends=all("[data-series]");
  for (const button of legends) button.addEventListener("click",()=>{
    const trace=traces.find(t=>t.dataset.trace===button.dataset.series);
    if (!trace.hidden && traces.filter(t=>!t.hidden).length===1) return;
    trace.hidden=!trace.hidden;
    button.setAttribute("aria-pressed",String(!trace.hidden));
  });
  const zoom=lab.querySelector(".full-time");
  zoom.addEventListener("click",()=>{
    const full=lab.classList.toggle("full");
    zoom.setAttribute("aria-pressed",String(full));
    all(".time-axis span").forEach((el,i)=>el.textContent=i*(full?10:2)+(i===6?" s":""));
  });
}
const rates=all(".transfer .choices button");
function updateRate(i) {
  rates.forEach((b,n)=>b.setAttribute("aria-pressed",String(i===n)));
  for (const score of all("[data-results]")) {
    score.textContent=score.dataset.results.split(" ")[i];
    const value=Number(score.textContent.replace("−","-"));
    const bar=score.parentNode.querySelector("i");
    // Keep the same R² scale (−0.6 to 1) across all three training grids.
    bar.style.left=(.6+Math.min(0,value))*62.5+"%";
    bar.style.width=Math.abs(value)*62.5+"%";
  }
}
rates.forEach((b,n)=>b.addEventListener("click",()=>updateRate(n)));
if (rates.length) updateRate(0);

for (const gallery of all(".gallery")) {
  const buttons = [...gallery.querySelectorAll(".choices button")];
  const panels = [...gallery.querySelectorAll(".panel")];
  buttons.forEach((button,n)=>button.addEventListener("click",()=>{
    panels.forEach((panel,i)=>{
      if (i!==n) panel.querySelector("video")?.pause();
      panel.hidden=i!==n;
      buttons[i].setAttribute("aria-pressed",String(i===n));
    });
  }));
}
const cityLayers = get(".city-layers");
if (cityLayers) {
  const image = cityLayers.querySelector("img");
  const updateLayers = () => {
    const selected = [...cityLayers.querySelectorAll("input:checked")];
    const mask = selected.reduce((value,box)=>value | Number(box.value),0);
    image.src = new URL("omaha-"+mask+".webp",image.src).href;
    const names = selected.map(box=>box.parentElement.textContent.trim());
    image.alt = "Omaha-0056 · "+(names.join(" · ") || (document.documentElement.lang==="en"?"Base map":"底图"));
  };
  cityLayers.addEventListener("change",updateLayers);
  document.addEventListener("languagechange",updateLayers);
  updateLayers();
}
if (get(".compare")) {
  const city = get("#city"), layer = get("#layer");
  const slider = get(".compare input");
  function update() {
    const path = offset => new URL("fig-"+(Number(city.value)+Number(offset))+".webp",get("#rgb").src).href;
    get("#rgb").src = path(0);
    get("#target").src = path(layer.value);
    get("#target-name").textContent = get("#target").alt = layer.selectedOptions[0].textContent;
    for (const box of all("[data-offset]")) box.querySelector("img").src=path(box.dataset.offset);
  }
  city.addEventListener("change",update);
  layer.addEventListener("change",update);
  document.addEventListener("languagechange",update);
  slider.addEventListener("input",()=>get(".compare-images").style.setProperty("--split",slider.value+"%"));
  update();
}
