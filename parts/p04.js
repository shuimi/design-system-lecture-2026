/* p04 · 04-22 … 04-33 — интерактив. Классический скрипт: всё внутри IIFE. */
(() => {
    /// Живой Counter (@s7/ui): «−» и «+», нижняя граница min, «−» гаснет на минимуме.
    /// Значения возвращаются к макету, когда слайд уходит с экрана.

    const bindCounters = (slide, ctx) => {
        const counters = [...slide.querySelectorAll('.p04-counter[data-live]')].map(counter => {
            const value = counter.querySelector('.p04-counter__value');
            const dec = counter.querySelector('[data-act="dec"]');
            const inc = counter.querySelector('[data-act="inc"]');
            const min = Number(counter.dataset.min ?? 0);
            const max = 99;
            const initial = Number(value.textContent);
            let n = initial;

            const set = (next, dir) => {
                n = Math.max(min, Math.min(max, next));
                value.textContent = String(n);
                dec.disabled = n <= min;
                inc.disabled = n >= max;
                if (dir && !ctx.reducedMotion) {
                    value.style.setProperty('--dir', String(dir));
                    value.classList.remove('is-bump');
                    void value.offsetWidth;
                    value.classList.add('is-bump');
                }
            };

            dec.addEventListener('click', () => set(n - 1, -1));
            inc.addEventListener('click', () => set(n + 1, 1));
            return () => set(initial, 0);
        });

        ctx.onEnter(() => () => counters.forEach(reset => reset()));
    };

    /// 04-23 · клик по панели меняет её схему: иконка с fill="currentColor"
    /// перекрашивается вместе с подписями — своего цвета у неё нет.

    Deck.slide('04-23', (slide, ctx) => {
        const panels = [...slide.querySelectorAll('.p04-theme')];
        const initial = panels.map(panel => panel.classList.contains('is-light'));

        const apply = (panel, light) => {
            panel.classList.toggle('is-light', light);
            panel.classList.toggle('is-dark', !light);
            panel.querySelector('.p04-theme__name').textContent = light ? 'Light' : 'Dark';
        };

        panels.forEach((panel, index) => {
            panel.addEventListener('click', () => {
                const light = !panel.classList.contains('is-light');
                apply(panel, light);
                panel.setAttribute('aria-pressed', String(light !== initial[index]));
                panel.classList.remove('is-flipping');
                void panel.offsetWidth;
                panel.classList.add('is-flipping');
            });
            panel.addEventListener('animationend', () => panel.classList.remove('is-flipping'));
        });

        // при уходе со слайда — обратно к кадру макета
        ctx.onEnter(() => () =>
            panels.forEach((panel, index) => {
                apply(panel, initial[index]);
                panel.setAttribute('aria-pressed', 'false');
            }),
        );
    });

    /// 04-26 · витрина из метаданных @s7/icons: группы по префиксу имени и
    /// виртуализация — в DOM только видимые ряды плиток (+ по ряду сверху и снизу).
    /// Статичная разметка — кадр из Figma; данные (assets/04/04-26-icons.js) грузятся,
    /// когда зритель впервые трогает витрину.

    Deck.slide('04-26', (slide, ctx) => {
        const shelf = slide.querySelector('.p04-shelf');
        const scroller = shelf.querySelector('.p04-shelf__scroll');
        const grid = shelf.querySelector('.p04-shelf__grid');
        const meta = shelf.querySelector('.p04-shelf__meta');
        const chips = [...shelf.querySelectorAll('[data-group]')];

        const COLS = 7;
        const ROW = 248; // плитка 224 + зазор 24
        const PAD = 38; // нижний отступ сетки
        // порядок плиток Travel в макете — первыми, остальные по алфавиту
        const FIGMA_ORDER = [
            'TravelAirplane',
            'TravelRoute',
            'TravelLuggage',
            'TravelHandBag',
            'TravelTicket',
            'TravelSeat',
            'TravelMapPin',
            'TravelGlobe',
            'TravelBus',
            'TravelCar',
            'TravelShip',
            'TravelSun',
            'TravelMap',
            'TravelFuel',
        ];

        let icons = null;
        let loading = null;
        let list = [];
        let group = 'Travel';
        let rendered = new Map();
        let uid = 0;

        const load = () => {
            if (icons) return Promise.resolve(icons);
            loading ||= new Promise((resolve, reject) => {
                if (window.P04_ICONS) {
                    resolve(window.P04_ICONS);
                    return;
                }
                const script = document.createElement('script');
                script.src = shelf.dataset.src;
                script.onload = () => resolve(window.P04_ICONS);
                script.onerror = reject;
                document.head.append(script);
            }).then(data => (icons = data));
            return loading;
        };

        const filter = name => {
            const all = icons.filter(([icon]) => !name || icon.startsWith(name));
            if (name !== 'Travel') return all;
            const rank = icon => {
                const index = FIGMA_ORDER.indexOf(icon);
                return index === -1 ? FIGMA_ORDER.length : index;
            };
            return all.sort((a, b) => rank(a[0]) - rank(b[0]));
        };

        const svg = entry => {
            const [, size, body] = entry;
            const box = typeof size === 'number' ? `0 0 ${size} ${size}` : size;
            uid += 1;
            const inner =
                entry.length === 4
                    ? body.replaceAll('$ID', `p04-ic${uid}`)
                    : `<path fill="currentColor" d="${body}"/>`;
            return `<svg viewBox="${box}" fill="none" aria-hidden="true">${inner}</svg>`;
        };

        const tile = (index, order) => {
            const entry = list[index];
            const li = document.createElement('li');
            li.className = order >= 0 ? 'p04-tile is-new' : 'p04-tile';
            li.style.setProperty('--col', String(index % COLS));
            li.style.setProperty('--row', String(Math.floor(index / COLS)));
            li.style.setProperty('--n', String(Math.max(order, 0)));
            li.title = entry[0];
            li.innerHTML = `${svg(entry)}<span>${entry[0].replace(/(?<=.)(?=[A-Z])/g, '<wbr>')}</span>`;
            return li;
        };

        const renderWindow = animate => {
            const rows = Math.ceil(list.length / COLS);
            const top = scroller.scrollTop;
            const first = Math.max(0, Math.floor(top / ROW) - 1);
            const last = Math.min(rows - 1, Math.floor((top + scroller.clientHeight) / ROW) + 1);
            const start = first * COLS;
            const end = Math.min(list.length, (last + 1) * COLS);

            for (const [index, li] of rendered) {
                if (index < start || index >= end) {
                    li.remove();
                    rendered.delete(index);
                }
            }
            const fragment = document.createDocumentFragment();
            for (let index = start; index < end; index += 1) {
                if (!rendered.has(index)) {
                    const li = tile(index, animate ? index - start : -1);
                    rendered.set(index, li);
                    fragment.append(li);
                }
            }
            grid.append(fragment);
            meta.innerHTML = `${group || 'все'} · в DOM <b>${rendered.size}</b> из ${list.length}`;
        };

        const show = (name, { animate = true, keepScroll = false } = {}) => {
            group = name;
            list = filter(name);
            const rows = Math.ceil(list.length / COLS);
            const scroll = keepScroll ? scroller.scrollTop : 0;
            grid.classList.add('is-virtual');
            grid.replaceChildren();
            rendered = new Map();
            grid.style.height = `${rows * ROW - 24 + PAD}px`;
            scroller.scrollTop = scroll;
            renderWindow(animate && !ctx.reducedMotion);
            shelf.classList.add('is-live');
            for (const chip of chips) {
                const on = chip.dataset.group === name;
                chip.classList.toggle('is-on', on);
                chip.setAttribute('aria-selected', String(on));
            }
        };

        // первое касание витрины: подгружаем метаданные и включаем виртуальный список
        const wake = options =>
            load()
                .then(() => show(options.group ?? group, options))
                .catch(error => console.error('[p04] 04-26: не загрузились иконки', error));

        for (const chip of chips) {
            chip.addEventListener('click', () => {
                if (icons) {
                    show(chip.dataset.group);
                } else {
                    wake({ group: chip.dataset.group });
                }
            });
        }

        // при уходе со слайда — обратно к кадру макета: Travel, прокрутка в начало
        ctx.onEnter(() => () => {
            if (icons && (group !== 'Travel' || scroller.scrollTop > 0)) {
                show('Travel', { animate: false });
            }
            shelf.classList.remove('is-live');
        });

        let frame = 0;
        scroller.addEventListener(
            'scroll',
            () => {
                if (!icons) {
                    if (!loading) wake({ animate: false, keepScroll: true });
                    return;
                }
                if (!grid.classList.contains('is-virtual')) return;
                cancelAnimationFrame(frame);
                frame = requestAnimationFrame(() => renderWindow(false));
            },
            { passive: true },
        );
    });

    /// Счётчики: 04-30 (Default и «min = 0» — живые), 04-32 (все восемь).

    Deck.slide('04-30', bindCounters);
    Deck.slide('04-32', bindCounters);

    /// 04-31 · наведение на кнопку подсвечивает её координаты в матрице:
    /// состояние (колонка) и размер (строка).

    Deck.slide('04-31', slide => {
        const mx = slide.querySelector('.p04-mx');
        const clear = () => {
            for (const el of mx.querySelectorAll('.is-lit')) el.classList.remove('is-lit');
        };

        mx.addEventListener('pointerover', event => {
            const button = event.target.closest('.p04-btn');
            if (!button) return;
            clear();
            const group = button.closest('.p04-mx__group');
            button.classList.add('is-lit');
            mx.querySelector(`.p04-mx__cols [data-col="${button.dataset.col}"]`)?.classList.add('is-lit');
            group.querySelector(`.p04-mx__size[data-row="${button.dataset.row}"]`)?.classList.add('is-lit');
            for (const other of mx.querySelectorAll('.p04-mx__group')) {
                other.classList.toggle('is-dim', other !== group);
            }
        });

        mx.addEventListener('pointerleave', () => {
            clear();
            for (const other of mx.querySelectorAll('.p04-mx__group')) other.classList.remove('is-dim');
        });
    });
})();
