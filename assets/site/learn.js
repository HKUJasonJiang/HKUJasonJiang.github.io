(() => {
  for (const lab of document.querySelectorAll('.remainder-check')) {
    const slider = lab.querySelector('input');
    const [blocks, extras, direct] = lab.querySelectorAll('b');
    const update = () => {
      const n = slider.valueAsNumber;
      const stop = 5 * Math.floor(n / 5);
      const tail = [stop+2,stop+3].filter(x=>x<=n);
      let count = 0;
      for (let k=1;k<=n;k++) if ((k*k+1)%5===0) count++;
      lab.querySelector('output').value = n;
      blocks.textContent = (stop / 5)+' × 2 = '+(2*stop/5);
      extras.textContent = tail.length ? '+'+tail.length+' ('+tail.join(', ')+')' : '+0';
      direct.textContent = count;
    };
    for (const button of lab.querySelectorAll('button')) {
      button.onclick = () => { slider.value = button.textContent; update(); };
    }
    slider.oninput = update;
    update();
    lab.hidden = false;
  }
  for (const lab of document.querySelectorAll('.beta-lab')) {
    const { inputs, runs } = JSON.parse(lab.querySelector('script').textContent);
    const slider = lab.querySelector('input');
    const [input, output] = lab.querySelectorAll('canvas');
    const [mse, kl] = lab.querySelectorAll('b');
    const draw = (canvas, samples) => {
      const ctx = canvas.getContext('2d');
      samples.forEach((pixels, i) => pixels.forEach((value, j) => {
        ctx.fillStyle = 'rgb(' + (255-value) + ' ' + (255-value) + ' ' + (255-value) + ')';
        ctx.fillRect(i*104 + j%8*10, Math.floor(j/8)*10, 10, 10);
      }));
    };
    const update = () => {
      const run = runs[slider.valueAsNumber];
      lab.querySelector('output').value = run.beta;
      slider.setAttribute('aria-valuetext', 'β = '+run.beta);
      mse.textContent = run.mse.toFixed(5);
      kl.textContent = run.kl.toFixed(5);
      draw(output,run.pixels);
    };
    draw(input,inputs);
    slider.oninput = update;
    update();
    lab.hidden = false;
  }
  const library = document.querySelector('.library');
  if (library) {
    const topics = library.querySelectorAll('[data-topic]');
    if (topics.length && location.origin === 'https://hkujasonjiang.github.io') {
      // Only a static snapshot is public. Missing statistics stay unknown, not zero.
      fetch('learn-counts.json', {credentials:'omit'})
        .then(response => response.ok ? response.json() : null)
        .then(counts => {
          for (const topic of topics) {
            for (const slot of topic.querySelectorAll('[data-stat]')) {
              const value = counts?.[topic.dataset.topic]?.[slot.dataset.stat];
              if (Number.isSafeInteger(value) && value >= 0) slot.textContent = value.toLocaleString('en-US');
            }
          }
        }).catch(() => {});
    }
    const search = library.querySelector('input');
    const buttons = library.querySelectorAll('[data-view]');
    const empty = library.querySelector('.empty-library');
    const key = 'learn-topics-view';
    function setMode(mode) {
      library.classList.toggle('list-view', mode === 'list');
      for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.view === mode));
    }
    try { if (localStorage.getItem(key) === 'list') setMode('list'); } catch {}
    for (const b of buttons) b.onclick = () => {
      setMode(b.dataset.view);
      try { localStorage.setItem(key, b.dataset.view); } catch {}
    };
    function filter() {
      const words = search.value.toLowerCase().trim().split(/\s+/);
      let found = 0;
      for (const card of library.querySelectorAll('.note-card')) {
        card.hidden = !words.every(w => card.dataset.index.toLowerCase().includes(w));
        if (!card.hidden) found++;
      }
      empty.hidden = found > 0;
    }
    const translate = () => search.placeholder = search.getAttribute('aria-label');
    translate();
    document.addEventListener('languagechange', translate);
    search.oninput = filter;
    window.addEventListener('pageshow', filter);
    empty.querySelector('button').onclick = () => { search.value = ''; filter(); search.focus(); };
  } else {
    const toc = document.querySelector('.note-toc');
    const toggle = toc.querySelector('.toc-toggle');
    const current = toc.querySelector('.toc-current');
    const entries = [...toc.querySelectorAll('a')].map(link=>({
      link, section:document.getElementById(link.hash.slice(1)),
      parent:link.closest('.toc-group').querySelector('a')
    }));
    function setExpanded(button,open) {
      button.setAttribute('aria-expanded',String(open));
      if (button!==toggle) document.getElementById(button.getAttribute('aria-controls')).hidden = !open;
    }
    toc.addEventListener('click',event=>{
      const button = event.target.closest('button');
      if (button) setExpanded(button,button.getAttribute('aria-expanded')!=='true');
      if (event.target.closest('a')) setExpanded(toggle,false);
    });
    document.addEventListener('click',event=>{
      if (!toc.contains(event.target)) setExpanded(toggle,false);
    });
    document.addEventListener('keydown',event=>{
      if (event.key==='Escape' && toggle.getAttribute('aria-expanded')==='true') {
        setExpanded(toggle,false);
        toggle.focus({preventScroll:true});
      }
    });

    const header = document.querySelector('header');
    const readLine = () => header.offsetHeight + toggle.offsetHeight + 32;
    let active;
    function update() {
      const line = readLine();
      const next = entries.findLast(e=>e.section.getBoundingClientRect().top<=line);
      if (active === next) return;
      active?.link.removeAttribute('aria-current');
      active?.parent.classList.remove('reading');
      active = next;
      active?.link.setAttribute('aria-current','location');
      active?.parent.classList.add('reading');
      current.textContent = active?.parent.textContent || '';
    }
    // Keep the same paragraph or figure in view as the translated text reflows.
    let position;
    const blocks = [...document.querySelectorAll('.note-head > *, .part-heading, .note-section > *')];
    document.getElementById('language').addEventListener('click', () => {
      const line = readLine();
      const node = blocks.find(el => el.getBoundingClientRect().bottom >= line);
      if (node && scrollY > 120) position = {node,top:node.getBoundingClientRect().top};
    },true);
    document.addEventListener('languagechange', () => {
      if (position) {
        scrollBy({top:position.node.getBoundingClientRect().top - position.top,behavior:'instant'});
        position = null;
      }
      update();
      current.textContent = active?.parent.textContent || '';
    });
    update();
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',update);
    window.addEventListener('pageshow',update);
    const pause = new IntersectionObserver(entries => {
      for (const entry of entries) if (!entry.isIntersecting) entry.target.pause();
    });
    for (const video of document.querySelectorAll('.notebook video')) pause.observe(video);
  }
})();
