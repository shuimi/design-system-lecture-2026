/* p02 · 02-01 … 04-09 — интерактив. Классический скрипт: всё внутри IIFE. */
(() => {
    const SVG_NS = 'http://www.w3.org/2000/svg';

    /// 03-02 · покебол: клик — покачивается, как при поимке («соберите их все»)

    Deck.slide('03-02', slide => {
        const ball = slide.querySelector('.p02-ball');
        ball.addEventListener('click', () => {
            ball.classList.remove('is-catching');
            void ball.offsetWidth;
            ball.classList.add('is-catching');
        });
        ball.addEventListener('animationend', () => ball.classList.remove('is-catching'));
    });

    /// 02-05 · бросок d20 «проверка убеждения» + пакет расползается по приложениям, обратно летят баги

    Deck.slide('02-05', (slide, ctx) => {
        const die = slide.querySelector('.p02-d20');
        const nums = [...die.querySelectorAll('.p02-d20__num')];
        const result = slide.querySelector('.p02-check__result');
        const pkg = slide.querySelector('.p02-npm__pkg');
        const dotsLayer = slide.querySelector('.p02-npm__dots');

        // Грани как в макете: 20 сверху, по бокам 2 и 14, снизу 8.
        const FACES = { 20: [20, 14, 2, 8] };
        const sideFace = value => {
            let face;
            do face = 1 + Math.floor(Math.random() * 19);
            while (face === value);
            return face;
        };
        const facesFor = value => FACES[value] || [value, sideFace(value), sideFace(value), sideFace(value)];
        const show = values => values.forEach((value, index) => (nums[index].textContent = String(value)));
        const verdict = value =>
            value === 20 ? ['Критический успех', false] : value === 1 ? ['Критический провал', true] : [`Провал: ${value} < 99`, true];

        const settle = value => {
            show(facesFor(value));
            const [text, fail] = verdict(value);
            result.textContent = text;
            result.classList.toggle('is-fail', fail);
            result.style.opacity = '';
        };

        let rolling = false;
        const roll = value => {
            if (ctx.shot || ctx.reducedMotion) {
                settle(value);
                return;
            }
            rolling = true;
            die.classList.remove('is-rolling');
            void die.offsetWidth; // перезапуск CSS-анимации
            die.classList.add('is-rolling');
            result.style.opacity = '0';
            const flicker = ctx.every(70, () => show(facesFor(1 + Math.floor(Math.random() * 19))));
            ctx.after(950, () => {
                clearInterval(flicker);
                settle(value);
                die.classList.remove('is-rolling');
                rolling = false;
            });
        };

        // Клик — честный бросок (класс сложности 99 проходит только критический успех).
        die.addEventListener('click', () => {
            if (!rolling) roll(1 + Math.floor(Math.random() * 20));
        });

        // Вход: бросок, который всегда выпадает на 20 — как в макете.
        ctx.onEnter(() => {
            ctx.after(450, () => roll(20));
            return () => {
                rolling = false;
                die.classList.remove('is-rolling');
                settle(20);
            };
        });

        if (ctx.shot || ctx.reducedMotion) return;

        /// Цикл: версия пакета уходит по связи в приложение, оттуда возвращается баг.

        const FROM = [310, 290];
        const TARGETS = [
            [630, 74.7],
            [630, 290],
            [630, 505.3],
        ];
        const PERIOD = 4200; // мс на одну связь
        const OUT = 1100; // путь туда
        const BACK = 1300; // путь обратно
        const PAUSE = 500; // приложение «использует» пакет

        const makeDot = (cls, r) => {
            const dot = document.createElementNS(SVG_NS, 'circle');
            dot.setAttribute('r', String(r));
            dot.setAttribute('class', cls);
            dotsLayer.append(dot);
            return dot;
        };
        const flows = TARGETS.map(target => ({
            target,
            out: makeDot('p02-npm__release', 6),
            back: makeDot('p02-npm__bug', 6),
            hit: false,
        }));

        const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
        const place = (dot, from, to, t) => {
            const k = ease(t);
            dot.setAttribute('cx', String(from[0] + (to[0] - from[0]) * k));
            dot.setAttribute('cy', String(from[1] + (to[1] - from[1]) * k));
        };

        let start = 0;
        ctx.onEnter(() => {
            start = 0;
        });

        ctx.loop(time => {
            if (!start) start = time + 1800; // ждём, пока нарисуются связи
            const elapsed = time - start;
            flows.forEach((flow, index) => {
                const t = elapsed - index * (PERIOD / 3);
                const phase = ((t % PERIOD) + PERIOD) % PERIOD;
                const live = t >= 0;
                // туда
                const outOn = live && phase < OUT;
                flow.out.style.opacity = outOn ? '1' : '0';
                if (outOn) place(flow.out, FROM, flow.target, phase / OUT);
                // обратно
                const backT = phase - OUT - PAUSE;
                const backOn = live && backT >= 0 && backT < BACK;
                flow.back.style.opacity = backOn ? '1' : '0';
                if (backOn) place(flow.back, flow.target, FROM, backT / BACK);
                // баг долетел — пакет вздрагивает
                const arrived = live && backT >= BACK;
                if (arrived && !flow.hit) {
                    pkg.classList.remove('is-hit');
                    void pkg.offsetWidth;
                    pkg.classList.add('is-hit');
                }
                flow.hit = arrived;
            });
        });
    });
    /// 04-02 · живые образцы: свитч и чекбокс переключаются

    Deck.slide('04-02', slide => {
        for (const control of slide.querySelectorAll('.p02-ui-switch, .p02-ui-check')) {
            control.addEventListener('click', () => {
                const on = !control.classList.contains('is-on');
                control.classList.toggle('is-on', on);
                control.setAttribute('aria-checked', String(on));
            });
        }
    });

    /// 04-03 · от спецификации по ветвям бегут импульсы к платформам (цикл)

    Deck.slide('04-03', (slide, ctx) => {
        if (ctx.shot || ctx.reducedMotion) return;
        const layer = slide.querySelector('.p02-spec__pulses');
        const branches = [...slide.querySelectorAll('.p02-spec__branch')];
        const pulses = branches.map((branch, index) => {
            const dot = document.createElementNS(SVG_NS, 'circle');
            dot.setAttribute('r', index === 2 ? '5' : '6');
            dot.setAttribute('class', 'p02-spec__pulse');
            layer.append(dot);
            return { branch, dot, length: branch.getTotalLength(), dim: index === 2 };
        });
        const PERIOD = 3000;
        const TRAVEL = 1400;
        const ease = t => 1 - (1 - t) ** 3;
        let start = 0;
        ctx.onEnter(() => {
            start = 0;
        });
        ctx.loop(time => {
            if (!start) start = time + 1600; // сначала дорисуются ветви
            const t = time - start;
            for (const pulse of pulses) {
                const phase = ((t % PERIOD) + PERIOD) % PERIOD;
                const on = t >= 0 && phase < TRAVEL;
                if (!on) {
                    pulse.dot.style.opacity = '0';
                    continue;
                }
                const k = ease(phase / TRAVEL);
                const point = pulse.branch.getPointAtLength(k * pulse.length);
                pulse.dot.setAttribute('cx', String(point.x));
                pulse.dot.setAttribute('cy', String(point.y));
                const fade = Math.min(1, (1 - k) * 6);
                pulse.dot.style.opacity = String((pulse.dim ? 0.5 : 0.95) * fade);
            }
        });
    });

    /// 04-05 · наведение/фокус на ключ styles или на часть подсвечивает пару «часть ↔ ключ»

    Deck.slide('04-05', slide => {
        const set = part => {
            if (part) slide.dataset.focus = part;
            else delete slide.dataset.focus;
        };
        for (const key of slide.querySelectorAll('.p02-anat__key')) {
            key.addEventListener('pointerenter', () => set(key.dataset.part));
            key.addEventListener('pointerleave', () => set(null));
            key.addEventListener('focus', () => set(key.dataset.part));
            key.addEventListener('blur', () => set(null));
        }
        // части MultiSelect: поле, список, пункт «Казань»
        const zones = [
            [slide.querySelector('.p02-ms__option:nth-child(2)'), 'option'],
            [slide.querySelector('.p02-ms__dropdown'), 'dropdown'],
            [slide.querySelector('.p02-ms__input'), 'input'],
        ];
        const ms = slide.querySelector('.p02-ms');
        ms.addEventListener('pointermove', event => {
            const hit = zones.find(([el]) => el.contains(event.target));
            set(hit ? hit[1] : null);
        });
        ms.addEventListener('pointerleave', () => set(null));
    });

    /// 04-06 · своя иконка встаёт в слот rightSide на месте стрелки (на входе и по клику)

    Deck.slide('04-06', (slide, ctx) => {
        const slot = slide.querySelector('.p02-sf__slot--custom');
        const swap = () => {
            slot.classList.add('is-default');
            ctx.after(700, () => slot.classList.remove('is-default'));
        };
        slot.addEventListener('click', () => {
            if (!slot.classList.contains('is-default')) swap();
        });
        if (ctx.shot || ctx.reducedMotion) return;
        // до входа в слоте стрелка по умолчанию; после входа её место занимает своя иконка
        slot.classList.add('is-default');
        ctx.onEnter(() => {
            ctx.after(1400, () => slot.classList.remove('is-default'));
            return () => slot.classList.add('is-default');
        });
    });

    /// 04-07 · наведение/клик по покраске перекрашивает BaseButton: анатомия та же

    Deck.slide('04-07', (slide, ctx) => {
        const base = slide.querySelector('.p02-basebtn');
        const cards = [...slide.querySelectorAll('.p02-paint')];
        let pinned = null;
        const paint = name => {
            if (name) base.dataset.paint = name;
            else delete base.dataset.paint;
            cards.forEach(card => card.classList.toggle('is-on', card.dataset.paint === name));
        };
        for (const card of cards) {
            card.setAttribute('aria-pressed', 'false');
            card.addEventListener('pointerenter', () => paint(card.dataset.paint));
            card.addEventListener('pointerleave', () => paint(pinned));
            card.addEventListener('click', () => {
                pinned = pinned === card.dataset.paint ? null : card.dataset.paint;
                cards.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.paint === pinned)));
                paint(pinned);
            });
        }
        ctx.onLeave(() => {
            pinned = null;
            cards.forEach(c => c.setAttribute('aria-pressed', 'false'));
            paint(null);
        });
    });

    /// 04-09 · клик по образцу переключает тему: значения токенов меняются, имена остаются

    Deck.slide('04-09', (slide, ctx) => {
        const card = slide.querySelector('.p02-tokens');
        for (const swatch of slide.querySelectorAll('.p02-tokens__swatch')) {
            swatch.addEventListener('click', () => card.classList.toggle('is-light'));
        }
        ctx.onLeave(() => card.classList.remove('is-light'));
    });
})();
