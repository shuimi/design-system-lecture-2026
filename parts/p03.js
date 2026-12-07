/* p03 · 04-10 … 04-21 — интерактив. Классический скрипт: всё внутри IIFE. */
(() => {
    /// 04-10 · переключение вариантов типографики (данные — @s7/styles, theming/typography/tokens.ts)

    Deck.slide('04-10', slide => {
        // [size, font-size, line-height, letter-spacing?]
        const VARIANTS = {
            text: {
                scale: 2.5,
                weight: 400,
                byDefault: 'md1',
                sizes: [
                    ['lg1', 19, 28],
                    ['md1', 17, 24],
                    ['sm1', 14, 20],
                    ['xs3', 13, 18],
                    ['xs2', 12, 16],
                    ['xs1', 11, 14, '0.015em'],
                ],
            },
            heading: {
                scale: 1,
                weight: 500,
                byDefault: 'md1',
                sizes: [
                    ['xl1', 44, 48, '-0.02em'],
                    ['lg1', 32, 36, '-0.02em'],
                    ['md2', 28, 32, '-0.02em'],
                    ['md1', 24, 28, '-0.02em'],
                    ['sm1', 20, 28, '-0.02em'],
                    ['xs3', 19, 24, '-0.01em'],
                    ['xs2', 17, 22, '-0.01em'],
                    ['xs1', 14, 20, '-0.01em'],
                ],
            },
            promo: {
                scale: 1,
                sample: 'Сочи',
                weight: 500,
                byDefault: 'xl1',
                sizes: [
                    ['xl1', 78, 78, '-0.02em'],
                    ['lg1', 54, 58, '-0.02em'],
                ],
            },
        };

        const chips = [...slide.querySelectorAll('[data-variant]')];
        const list = slide.querySelector('.p03-type__rows');
        const ROWS_HEIGHT = 672; // высота таблицы в макете: 6 строк × 112

        const format = ([, size, line, spacing]) =>
            [size, line, spacing?.replace(/^(-?)0\./, '$1.')].filter(Boolean).join(' / ');

        const render = name => {
            const variant = VARIANTS[name];
            const rowHeight = Math.min(112, ROWS_HEIGHT / variant.sizes.length);
            list.innerHTML = variant.sizes
                .map((row, index) => {
                    const [label, size, line, spacing] = row;
                    const style = [
                        `--n: ${index}`,
                        `--row-h: ${rowHeight}px`,
                        `--fs: ${size * variant.scale}px`,
                        `--lh: ${line * variant.scale}px`,
                        `--fw: ${variant.weight}`,
                        spacing ? `--ls: ${spacing}` : '',
                    ].join('; ');
                    const cls = label === variant.byDefault ? ' is-default' : '';
                    return `<li class="p03-type__row is-new${cls}" style="${style}"><span>${label}</span><span class="p03-type__sample">${variant.sample ?? 'Москва — Сочи'}</span><span>${format(row)}</span></li>`;
                })
                .join('');
            for (const chip of chips) {
                const on = chip.dataset.variant === name;
                chip.classList.toggle('is-on', on);
                chip.classList.toggle('chip--off', !on);
                chip.setAttribute('aria-selected', String(on));
            }
        };

        for (const chip of chips) {
            chip.addEventListener('click', () => render(chip.dataset.variant));
        }
    });
})();

/* ── 04-11 … 04-21 ─────────────────────────────────────────────────────── */
(() => {
    const remOf = px => `${+(px / 16).toFixed(4)}rem`;

    /// 04-11 · модуль отступов (@s7/styles: theme.fn.space — unitSpace × коэффициент → rem)

    Deck.slide('04-11', (slide, ctx) => {
        const MODULES = [4, 5, 6, 3];
        const demo = slide.querySelector('.p03-sp');
        const button = slide.querySelector('.p03-sp__module');
        const result = slide.querySelector('.p03-sp__code i');
        const pxLabels = [...slide.querySelectorAll('[data-px]')];
        const marked = [...slide.querySelectorAll('[data-s]')];
        let index = 0;

        const setModule = next => {
            index = next;
            const m = MODULES[index];
            demo.style.setProperty('--m', m);
            button.textContent = `${m} px`;
            for (const label of pxLabels) {
                label.textContent = `${Number(label.dataset.px) * m} px`;
            }
            result.textContent = `'${remOf(3 * m)} ${remOf(4 * m)} ${remOf(3 * m)}'`;
        };

        button.addEventListener('click', () => setModule((index + 1) % MODULES.length));

        // наведение на шаг линейки (1s…4s) или на выноску — подсветить, где он в компоненте
        const highlight = step => {
            for (const el of marked) {
                el.classList.toggle('is-dim', step !== null && el.dataset.s !== step);
            }
        };
        for (const el of slide.querySelectorAll('.p03-sp__scale li.is-used, .p03-sp__callout')) {
            el.addEventListener('pointerenter', () => highlight(el.dataset.s));
            el.addEventListener('pointerleave', () => highlight(null));
        }

        ctx.onEnter(() => () => {
            setModule(0);
            highlight(null);
        });
    });

    /// 04-12 · скругления: строка → theme.fn.radius('…') внизу слева

    Deck.slide('04-12', slide => {
        const list = slide.querySelector('.p03-rad');
        const code = slide.querySelector('.p03-rad__code');
        const rows = [...slide.querySelectorAll('.p03-rad__row')];
        let pinned = rows.find(row => row.dataset.token === '2r');

        const show = row => {
            code.innerHTML = `theme.fn.radius(<b>'${row.dataset.token}'</b>)  <span class="p03-arr">→</span>  <i>'${row.dataset.px}px'</i>`;
        };

        for (const row of rows) {
            row.addEventListener('pointerenter', () => {
                list.classList.add('is-hover');
                show(row);
            });
            row.addEventListener('focus', () => {
                list.classList.add('is-hover');
                show(row);
            });
            row.addEventListener('click', () => {
                pinned = row;
                show(row);
            });
        }
        const reset = () => {
            list.classList.remove('is-hover');
            show(pinned);
        };
        list.addEventListener('pointerleave', reset);
        list.addEventListener('focusout', event => {
            if (!list.contains(event.relatedTarget)) reset();
        });
    });

    /// 04-13 · макет → его отрезок на оси брейкпоинтов

    Deck.slide('04-13', slide => {
        const span = slide.querySelector('.p03-bp__span');
        const cols = [...slide.querySelectorAll('.p03-bp__col')];
        const marks = [...slide.querySelectorAll('.p03-bp__mark')];

        const select = col => {
            slide.classList.toggle('is-span', Boolean(col));
            for (const item of cols) item.classList.toggle('is-on', item === col);
            if (!col) return;
            const from = Number(col.dataset.from);
            const to = Number(col.dataset.to);
            span.style.setProperty('--from', from);
            span.style.setProperty('--to', to);
            // подсветить брейкпоинты на границах отрезка
            for (const mark of marks) {
                const x = parseFloat(mark.style.getPropertyValue('--cx'));
                mark.classList.toggle('is-on', x === from || x === to);
            }
        };

        for (const col of cols) {
            col.addEventListener('pointerenter', () => select(col));
            col.addEventListener('focus', () => select(col));
            col.addEventListener('pointerleave', () => select(null));
            col.addEventListener('blur', () => select(null));
        }
    });

    /// 04-14 · строка ↔ карточка: уровень тени и его значение

    Deck.slide('04-14', slide => {
        const items = [...slide.querySelectorAll('[data-level]')];
        const select = level => {
            slide.classList.toggle('is-hl', Boolean(level));
            for (const item of items) item.classList.toggle('is-on', item.dataset.level === level);
        };
        for (const item of items) {
            item.addEventListener('pointerenter', () => select(item.dataset.level));
            item.addEventListener('pointerleave', () => select(null));
            item.addEventListener('focus', () => select(item.dataset.level));
            item.addEventListener('blur', () => select(null));
        }
    });

    /// 04-17 · роль → тот же оттенок в обеих схемах

    Deck.slide('04-17', slide => {
        const select = role => {
            if (role) slide.dataset.role = role;
            else delete slide.dataset.role;
        };
        for (const button of slide.querySelectorAll('.p03-sc__roles button')) {
            button.addEventListener('pointerenter', () => select(button.dataset.role));
            button.addEventListener('focus', () => select(button.dataset.role));
            button.addEventListener('pointerleave', () => select(null));
            button.addEventListener('blur', () => select(null));
        }
    });

    /// 04-18 · шов между светлой и тёмной схемой: тянуть мышью, переключатель уводит его к краю

    Deck.slide('04-18', (slide, ctx) => {
        const demo = slide.querySelector('.p03-dm');
        const WIDTH = 1632;
        const HALF = 816;
        let split = HALF;
        let dragging = false;

        const setSplit = (value, animate) => {
            split = Math.max(0, Math.min(WIDTH, value));
            demo.classList.toggle('is-anim', Boolean(animate));
            demo.style.setProperty('--split', `${split}px`);
        };

        const toCanvas = event => {
            const rect = demo.getBoundingClientRect();
            return ((event.clientX - rect.left) / rect.width) * WIDTH;
        };

        demo.addEventListener('pointerdown', event => {
            if (event.target.closest('button')) return;
            dragging = true;
            demo.classList.add('is-drag');
            demo.setPointerCapture(event.pointerId);
            setSplit(toCanvas(event), true);
        });
        demo.addEventListener('pointermove', event => {
            if (dragging) setSplit(toCanvas(event), false);
        });
        const stop = () => {
            dragging = false;
            demo.classList.remove('is-drag');
        };
        demo.addEventListener('pointerup', stop);
        demo.addEventListener('pointercancel', stop);

        // «Светлая» — вся карточка в светлой схеме, «Тёмная» — в тёмной
        for (const button of demo.querySelectorAll('[data-scheme]')) {
            button.addEventListener('click', () => {
                setSplit(button.dataset.scheme === 'light' ? WIDTH : 0, true);
            });
        }

        ctx.onEnter(() => {
            // вход: шторка из светлой схемы приходит в кадр макета (половина на половину)
            if (!ctx.shot && !ctx.reducedMotion) {
                setSplit(WIDTH, false);
                ctx.after(700, () => setSplit(HALF, true));
            }
            return () => setSplit(HALF, false);
        });
    });

    /// 04-20 · строка схемы → какое значение получит var(--ds-palette-text-primary)

    Deck.slide('04-20', slide => {
        const list = slide.querySelector('.p03-cv__schemes');
        const lines = [...list.querySelectorAll('button')];
        let picked = null;
        const pick = line => {
            picked = picked === line ? null : line;
            list.classList.toggle('is-pick', Boolean(picked));
            for (const item of lines) item.classList.toggle('is-on', item === picked);
        };
        for (const line of lines) line.addEventListener('click', () => pick(line));
    });

    /// 04-21 · корень меняет схему (наследуют оба листа), override включает/выключает бирюзовый primary

    Deck.slide('04-21', (slide, ctx) => {
        slide.querySelector('[data-act="scheme"]').addEventListener('click', () => {
            slide.classList.toggle('is-light');
        });
        slide.querySelector('[data-act="override"]').addEventListener('click', () => {
            slide.classList.toggle('is-plain');
        });
        ctx.onEnter(() => () => slide.classList.remove('is-light', 'is-plain'));
    });
})();
