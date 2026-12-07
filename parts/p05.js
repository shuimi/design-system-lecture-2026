/* p05 · 05-01 … 05-12 — интерактив и циклы. Классический скрипт: всё внутри IIFE. */
(() => {
    /// 05-03 · критерии-переключатели: что для вас важно → какие подходы отпадают

    Deck.slide('05-03', (slide, ctx) => {
        const rows = [...slide.querySelectorAll('.p05-matrix__row')];

        const update = () => {
            const chosen = rows.filter(row => row.querySelector('.p05-crit').getAttribute('aria-pressed') === 'true');
            const out = new Set();
            for (const row of chosen) {
                for (const cell of row.querySelectorAll('.p05-cell')) {
                    if (cell.querySelector('[data-v="none"]')) {
                        out.add(cell.dataset.col);
                    }
                }
            }
            for (const el of slide.querySelectorAll('.p05-matrix [data-col]')) {
                el.classList.toggle('is-out', out.has(el.dataset.col));
            }
            // цена выбора: ячейка «нет» в выбранном критерии подсвечена
            for (const row of rows) {
                const on = chosen.includes(row);
                for (const cell of row.querySelectorAll('.p05-cell')) {
                    cell.classList.toggle('is-cost', on && Boolean(cell.querySelector('[data-v="none"]')));
                }
            }
        };

        for (const row of rows) {
            const button = row.querySelector('.p05-crit');
            button.addEventListener('click', () => {
                button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
                update();
            });
        }

        // при уходе со слайда — снова исходная матрица, как в макете
        ctx.onEnter(() => () => {
            rows.forEach(row => row.querySelector('.p05-crit').setAttribute('aria-pressed', 'false'));
            update();
        });
    });

    /// 05-05 · курсор времени идёт по оси: полосы растут по мере прохода, маркеры появляются

    Deck.slide('05-05', (slide, ctx) => {
        const card = slide.querySelector('.p05-ssr');
        const markers = [...slide.querySelectorAll('.p05-mk, .p05-mk__label')];
        const AXIS = 1112; // длина оси, px
        const SPEED = 0.2; // px оси за мс → проход ≈ 5.6 с
        const HOLD = 2600; // пауза на полной картинке
        const FADE = 450;
        const PERIOD = AXIS / SPEED + HOLD + FADE;

        const render = play => {
            card.style.setProperty('--play', `${play}px`);
            for (const marker of markers) {
                marker.classList.toggle('is-wait', parseFloat(marker.style.getPropertyValue('--bx')) > play);
            }
        };

        const reset = () => {
            card.classList.remove('is-playing', 'is-fading');
            card.style.removeProperty('--play');
            markers.forEach(marker => marker.classList.remove('is-wait'));
        };

        if (ctx.shot || ctx.reducedMotion) {
            return;
        }

        let start = null;
        ctx.onEnter(() => {
            start = null;
            return reset;
        });

        ctx.loop(time => {
            if (start === null) {
                start = time;
            }
            const t = (time - start) % PERIOD;
            const play = Math.min(AXIS, t * SPEED);
            render(play);
            card.classList.toggle('is-playing', play < AXIS);
            card.classList.toggle('is-fading', t > AXIS / SPEED + HOLD);
        });
    });

    /// 05-10 · легенда-фильтр: подсветить подходы «при сборке» / «в браузере» / «разные»

    Deck.slide('05-10', (slide, ctx) => {
        const poll = slide.querySelector('.p05-poll');
        const keys = [...slide.querySelectorAll('.p05-poll__key')];
        const rows = [...slide.querySelectorAll('.p05-poll__row')];
        let current = null;

        const select = kind => {
            current = kind;
            poll.classList.toggle('is-filtered', Boolean(kind));
            rows.forEach(row => row.classList.toggle('is-on', row.dataset.kind === kind));
            keys.forEach(key => key.setAttribute('aria-pressed', String(key.dataset.kind === kind)));
        };

        for (const key of keys) {
            key.addEventListener('click', () => select(current === key.dataset.kind ? null : key.dataset.kind));
        }
        ctx.onEnter(() => () => select(null));
    });
})();
