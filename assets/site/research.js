"use strict";

// Keep links copied from the previous timeline working.
if (get("#work-list")) {
  const oldLinks = {"#map":"research", "#publications":"research",
    "#list-publications":"research", "#list-projects":"projects"};
  function followOldLink() {
    const id = location.hash.match(/^#map-([a-z0-9-]+)$/)?.[1];
    const target = id ? document.getElementById("entry-"+id) : null;
    const destination = target?.id || oldLinks[location.hash] || (id && "research");
    if (!destination) return;
    const url = new URL(location.href);
    url.searchParams.delete("view");
    url.hash = destination;
    history.replaceState(history.state, "", url);
    document.getElementById(destination).scrollIntoView({behavior:"instant"});
  }
  window.addEventListener("hashchange",followOldLink);
  followOldLink();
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
