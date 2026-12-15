(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const flash = (el) => {
    el.classList.remove('is-called');
    void el.offsetWidth;
    el.classList.add('is-called');
  };
  const GOOGLE_SCRIPT = 'https://script.google.com/macros/s/AKfycbxOwgLpE_wQ4gLxHBfXfVsWdPzD9qu_su3BJvM89XWh_IwFkbdFqchZB3vQDRVArmVvSg/exec';
  const ENDPOINT = location.hostname.endsWith('.github.io') ? GOOGLE_SCRIPT : '/api/leads';

  const sw = $('.sw');
  if (sw) {
    const words = $$('.sw__w', sw);
    const pill = $('.sw__pill', sw);
    const shots = $$('.shot__img');
    const nextBtn = $('.shot__next');
    const nextImgs = $$('img', nextBtn);
    const nextLabel = $('span', nextBtn);
    let cur = 0;
    let timer = null;
    let seen = true;

    const place = (still) => {
      const w = words[cur];
      if (still) sw.classList.add('sw--still');
      pill.style.width = w.offsetWidth + 'px';
      pill.style.height = w.offsetHeight + 'px';
      pill.style.transform = `translate(${w.offsetLeft}px,${w.offsetTop}px)`;
      if (still) requestAnimationFrame(() => requestAnimationFrame(() => sw.classList.remove('sw--still')));
    };
    const set = (i, still) => {
      cur = (i + words.length) % words.length;
      const next = (cur + 1) % words.length;
      words.forEach((w, k) => {
        w.classList.toggle('is-on', k === cur);
        w.setAttribute('aria-pressed', String(k === cur));
      });
      shots.forEach((im, k) => im.classList.toggle('is-on', k === cur));
      nextImgs.forEach((im, k) => im.classList.toggle('is-on', k === next));
      nextLabel.textContent = words[next].dataset.name;
      nextBtn.setAttribute('aria-label', 'Показать: ' + words[next].dataset.name.toLowerCase());
      place(still);
    };
    const stop = () => { clearInterval(timer); timer = null; };

    sw.classList.add('sw--js');
    set(0, true);
    words.forEach((w, k) => w.addEventListener('click', () => { stop(); set(k); }));
    nextBtn.addEventListener('click', () => { stop(); set(cur + 1); });
    addEventListener('resize', () => place(true));
    if (document.fonts) document.fonts.ready.then(() => place(true));
    addEventListener('load', () => place(true));

    if (!calm) {
      if ('IntersectionObserver' in window) {
        new IntersectionObserver((e) => { seen = e[0].isIntersecting; }, { threshold: 0.3 }).observe(sw);
      }
      timer = setInterval(() => { if (seen && !document.hidden) set(cur + 1); }, 4200);
      sw.addEventListener('pointerenter', stop, { once: true });
    }
  }

  const works = $('.works');
  if (works && !calm && 'IntersectionObserver' in window) {
    const ceil = $('.ceil', works);
    if (ceil.getBoundingClientRect().top > innerHeight) {
      works.classList.add('works--dim');
      const io = new IntersectionObserver((e) => {
        if (!e[0].isIntersecting) return;
        works.classList.remove('works--dim');
        works.classList.add('works--on');
        io.disconnect();
      }, { rootMargin: '0px 0px -28% 0px' });
      io.observe(ceil);
    }
  }

  const digits = (v) => {
    let d = v.replace(/\D/g, '');
    if (d.startsWith('8')) d = '7' + d.slice(1);
    else if (d && !d.startsWith('7')) d = '7' + d;
    return d.slice(0, 11);
  };
  const pretty = (d) => {
    if (!d) return '';
    let s = '+7';
    if (d.length > 1) s += ' ' + d.slice(1, 4);
    if (d.length > 4) s += ' ' + d.slice(4, 7);
    if (d.length > 7) s += '-' + d.slice(7, 9);
    if (d.length > 9) s += '-' + d.slice(9, 11);
    return s;
  };
  const bindPhone = (input) => {
    input.addEventListener('input', () => {
      input.value = pretty(digits(input.value));
      input.removeAttribute('aria-invalid');
      const err = document.getElementById(input.getAttribute('aria-describedby'));
      if (err) err.textContent = '';
    });
    input.addEventListener('focus', () => { if (!input.value) input.value = '+7 '; });
    input.addEventListener('blur', () => { if (digits(input.value).length <= 1) input.value = ''; });
  };
  const checkPhone = (input) => {
    const d = digits(input.value);
    const err = document.getElementById(input.getAttribute('aria-describedby'));
    if (d.length === 11) return d;
    input.setAttribute('aria-invalid', 'true');
    if (err) err.textContent = d.length <= 1 ? 'Впишите телефон, чтобы Ришат мог перезвонить' : 'В номере не хватает цифр: нужно 11';
    input.focus();
    return null;
  };
  const send = async (data) => {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      // text/plain: с application/json браузер сначала шлёт OPTIONS, на который Google Script не отвечает
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ project: 'yakupov', ...data }),
    });
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    if (!j.ok) throw new Error('rejected');
  };
  const busy = (btn, on) => {
    btn.disabled = on;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = 'Отправляем…'; }
    else if (btn.dataset.label) btn.textContent = btn.dataset.label;
  };

  const TYPES = {
    bani: { name: 'Баня', q: 'Какой размер бани?', sizes: ['3×4 м', '4×6 м', '6×6 м', '6×8 м'], any: 'Другой размер или пока не знаю' },
    besedki: { name: 'Беседка или терраса', q: 'Какой размер?', sizes: ['3×3 м', '3×4 м', '4×6 м', 'Терраса к дому'], any: 'Другой размер или пока не знаю' },
    hozbloki: { name: 'Хозблок', q: 'Какой размер хозблока?', sizes: ['2×3 м', '3×4 м', '3×6 м', 'Больше'], any: 'Другой размер или пока не знаю' },
    otdelka: { name: 'Отделка', label: 'Что отделать', q: 'Что отделываем?', sizes: ['Баня или сауна', 'Стены гипсокартоном', 'Вагонка или блок-хаус', 'Фасад, сайдинг'], any: 'Другое, расскажу по телефону' },
  };

  const quiz = $('#quiz');
  if (quiz) {
    const steps = $$('.step', quiz);
    const dots = $$('.quiz__dots i', quiz);
    const label = $('#quiz-n');
    const back = $('.quiz__back', quiz);
    const sizes = $('#quiz-sizes');
    const sum = $('#quiz-sum');
    const tel = $('#q-tel');
    const fail = $('.fail', quiz);
    const state = { type: null, size: null, step: 0 };

    const go = (n, focus) => {
      state.step = n;
      steps.forEach((s, k) => { s.hidden = k !== n; });
      dots.forEach((d, k) => d.classList.toggle('is-done', k <= Math.min(n, 2)));
      label.textContent = n < 3 ? `Шаг ${n + 1} из 3` : 'Готово';
      back.hidden = n === 0 || n === 3;
      if (focus) {
        const target = n === 2 && matchMedia('(pointer:fine)').matches ? tel : $('.step__q', steps[n]);
        target.focus({ preventScroll: true });
      }
    };
    const pickType = (type, focus) => {
      const t = TYPES[type];
      if (!t) return;
      state.type = type;
      $$('.pick', quiz).forEach((p) => p.classList.toggle('is-on', p.dataset.type === type));
      $('#quiz-q2').textContent = t.q;
      sizes.textContent = '';
      [...t.sizes, t.any].forEach((s, k) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (k === t.sizes.length ? ' chip--any' : '');
        b.textContent = s;
        b.addEventListener('click', () => {
          state.size = s;
          $$('.chip', sizes).forEach((c) => c.classList.toggle('is-on', c === b));
          sum.textContent = '';
          [t.name, s].forEach((v) => { const i = document.createElement('span'); i.textContent = v; sum.append(i); });
          go(2, true);
        });
        sizes.append(b);
      });
      go(1, focus);
    };

    $$('.pick', quiz).forEach((p) => p.addEventListener('click', () => pickType(p.dataset.type, true)));
    back.addEventListener('click', () => go(state.step - 1, true));
    bindPhone(tel);

    quiz.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (state.step !== 2) return;
      const phone = checkPhone(tel);
      if (!phone) return;
      const btn = $('button[type=submit]', quiz);
      fail.hidden = true;
      busy(btn, true);
      try {
        await send({ service: TYPES[state.type].name, extra: { [TYPES[state.type].label || 'Размер']: state.size }, phone: pretty(phone), name: $('#q-name').value.trim(), company: $('[name=company]', quiz).value });
        $('[data-phone]', quiz).textContent = pretty(phone);
        go(3, true);
      } catch (err) {
        fail.hidden = false;
      } finally {
        busy(btn, false);
      }
    });

    $$('[data-calc]').forEach((a) => a.addEventListener('click', () => {
      const type = a.dataset.calc;
      if (type) pickType(type, false);
      else if (state.step === 3) go(0, false);
      flash(quiz);
    }));
  }

  const cb = $('#callback');
  if (cb) {
    const tel = $('#c-tel');
    const fail = $('.fail', cb);
    bindPhone(tel);
    cb.addEventListener('submit', async (e) => {
      e.preventDefault();
      const phone = checkPhone(tel);
      if (!phone) return;
      const btn = $('button[type=submit]', cb);
      fail.hidden = true;
      busy(btn, true);
      try {
        await send({ phone: pretty(phone), name: $('#c-name').value.trim(), company: $('[name=company]', cb).value });
        cb.innerHTML = '<div class="done"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#2C7A3A"/><path d="M19 33.5l9 9 17-19" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg><h3 tabindex="-1">Заявка у Ришата</h3><p>Он перезвонит на <b class="num"></b>.</p></div>';
        $('b', cb).textContent = pretty(phone);
        $('h3', cb).focus({ preventScroll: true });
      } catch (err) {
        fail.hidden = false;
        busy(btn, false);
      }
    });
  }

  const lb = $('#lb');
  const tiles = $$('.tile');
  if (lb && tiles.length && typeof lb.showModal === 'function') {
    const img = $('.lb__img', lb);
    const cap = $('.lb__cap', lb);
    let at = 0;
    const show = (i) => {
      at = (i + tiles.length) % tiles.length;
      const t = tiles[at];
      img.src = t.dataset.full;
      img.alt = $('span', t).textContent;
      cap.textContent = `${$('span', t).textContent}. ${at + 1} из ${tiles.length}`;
    };
    tiles.forEach((t, k) => t.addEventListener('click', () => { show(k); lb.showModal(); }));
    $('.lb__x', lb).addEventListener('click', () => lb.close());
    $('.lb__p', lb).addEventListener('click', () => show(at - 1));
    $('.lb__n', lb).addEventListener('click', () => show(at + 1));
    lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });
    lb.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') show(at - 1);
      if (e.key === 'ArrowRight') show(at + 1);
    });
    lb.addEventListener('close', () => { img.removeAttribute('src'); tiles[at].focus({ preventScroll: true }); });
    let x0 = null;
    lb.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 48) show(at + (dx < 0 ? 1 : -1));
      x0 = null;
    });
  }

  const top = $('.top');
  if (top) {
    const stick = () => top.classList.toggle('is-stuck', scrollY > 8);
    addEventListener('scroll', stick, { passive: true });
    stick();
  }
  $$('[data-ask]').forEach((a) => a.addEventListener('click', (e) => {
    const form = $('#callback');
    if (!form) return;
    e.preventDefault();
    form.scrollIntoView({ block: 'center' });
    flash(form);
    history.replaceState(null, '', '#zayavka');
    const tel = $('#c-tel');
    if (tel && matchMedia('(pointer:fine)').matches) tel.focus({ preventScroll: true });
  }));

  const bar = $('#bar');
  if (bar && 'IntersectionObserver' in window) {
    const flags = new Map();
    const update = () => {
      const past = flags.get('cta') === false && scrollY > 200;
      const formOpen = flags.get('raschet') || flags.get('zayavka');
      bar.classList.toggle('is-on', past && !formOpen);
    };
    const watch = (el, key, opts) => {
      if (!el) return;
      new IntersectionObserver((e) => { flags.set(key, e[0].isIntersecting); update(); }, opts).observe(el);
    };
    watch($('#hero-cta'), 'cta', { threshold: 0 });
    watch($('#quiz'), 'raschet', { threshold: 0.2 });
    watch($('#callback'), 'zayavka', { threshold: 0.2 });
  }
})();
