/* p06 · 05-13 … 05-23 — интерактив и циклы. Классический скрипт: всё внутри IIFE. */
(() => {
    const easeOut = t => 1 - (1 - t) ** 3;
    const groupThousands = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

    // Счётчик «набегает» к значению из разметки при входе; в снимке и при reduced-motion — сразу итог.
    // Тикает таймером ctx.every (~30 к/с) и сам останавливается, чтобы не держать rAF весь показ.
    const countUp = (ctx, el, { delay = 400, duration = 1400, keepWidth = false } = {}) => {
        const target = Number(el.dataset.count);
        const final = groupThousands(target);
        ctx.onEnter(() => {
            if (ctx.shot || ctx.reducedMotion) {
                return undefined;
            }
            if (keepWidth) {
                el.style.minWidth = '';
                el.textContent = final;
                el.style.minWidth = `${el.offsetWidth}px`;
            }
            el.textContent = '0';
            const start = performance.now();
            const timer = ctx.every(33, () => {
                const p = Math.min(1, Math.max(0, (performance.now() - start - delay) / duration));
                el.textContent = groupThousands(Math.round(target * easeOut(p)));
                if (p >= 1) {
                    clearInterval(timer);
                }
            });
            return () => {
                el.textContent = final;
            };
        });
    };

    /// 05-13 · живой мультиселект (как MultiSelect на общем Combobox из @s7/ui)

    Deck.slide('05-13', (slide, ctx) => {
        const INITIAL = ['2', '3'];
        const options = [...slide.querySelectorAll('.p06-cb__opt')];
        const tags = slide.querySelector('.p06-cb__tags');
        const drop = slide.querySelector('.p06-cb__drop');
        const chevron = slide.querySelector('.p06-cb__chevron');
        let selected = new Set(INITIAL);

        const tagHtml = (value, isNew) =>
            `<span class="p06-cb__tag${isNew ? ' is-new' : ''}" data-v="${value}">Variant ${value}` +
            `<button class="p06-cb__x" type="button" data-remove="${value}" aria-label="Убрать Variant ${value}">` +
            '<img src="assets/05/05-13-x.svg" alt="" /></button></span>';

        const render = added => {
            for (const option of options) {
                option.setAttribute('aria-pressed', String(selected.has(option.dataset.v)));
            }
            tags.innerHTML = options
                .map(option => option.dataset.v)
                .filter(value => selected.has(value))
                .map(value => tagHtml(value, value === added))
                .join('');
        };

        const setOpen = open => {
            drop.classList.toggle('is-closed', !open);
            chevron.setAttribute('aria-expanded', String(open));
        };

        for (const option of options) {
            option.addEventListener('click', () => {
                const value = option.dataset.v;
                if (selected.has(value)) {
                    selected.delete(value);
                    render(null);
                } else {
                    selected.add(value);
                    render(value);
                }
            });
        }
        tags.addEventListener('click', event => {
            const button = event.target.closest('[data-remove]');
            if (button) {
                selected.delete(button.dataset.remove);
                render(null);
            }
        });
        slide.querySelector('.p06-cb__clear').addEventListener('click', () => {
            selected.clear();
            render(null);
        });
        chevron.addEventListener('click', () => setOpen(drop.classList.contains('is-closed')));

        // уход со слайда — вернуть кадр макета
        ctx.onEnter(() => () => {
            selected = new Set(INITIAL);
            render(null);
            setOpen(true);
        });
    });

    /// 05-15 · человек ↔ опора доступности

    Deck.slide('05-15', slide => {
        const items = [...slide.querySelectorAll('.p06-a11y .row, .p06-who__row')];
        const select = pair => {
            slide.classList.toggle('is-hl', Boolean(pair));
            for (const item of items) {
                item.classList.toggle('is-on', item.dataset.pair === pair);
            }
        };
        for (const item of items) {
            item.addEventListener('pointerenter', () => select(item.dataset.pair));
            item.addEventListener('pointerleave', () => select(null));
            item.addEventListener('focus', () => select(item.dataset.pair));
            item.addEventListener('blur', () => select(null));
        }
    });

    /// 05-16 · div и button: цикл Tab → Enter → скринридер → пауза

    Deck.slide('05-16', (slide, ctx) => {
        const cards = [...slide.querySelectorAll('.p06-vs')];
        const real = slide.querySelector('button.p06-vs__btn');
        const fake = slide.querySelector('div.p06-vs__btn');
        const PHASES = ['tab', 'enter', 'sr', null];
        let index = -1;

        const hit = el => {
            el.classList.remove('is-hit');
            void el.offsetWidth;
            el.classList.add('is-hit');
        };

        const apply = phase => {
            for (const card of cards) {
                card.classList.toggle('is-play', Boolean(phase));
                for (const row of card.querySelectorAll('[data-row]')) {
                    row.classList.toggle('is-on', row.dataset.row === phase);
                }
            }
            // до <button> фокус доходит на всех трёх строках, до <div> — нет
            real.classList.toggle('is-focus', Boolean(phase));
            if (phase === 'enter') {
                hit(real);
            }
        };

        const tick = () => {
            index = (index + 1) % PHASES.length;
            apply(PHASES[index]);
        };

        // клик работает у обоих (onClick есть и у div), а клавиатура — только у button
        real.addEventListener('click', () => hit(real));
        fake.addEventListener('click', () => hit(fake));

        ctx.onEnter(() => {
            if (ctx.shot || ctx.reducedMotion) {
                return undefined;
            }
            index = -1;
            ctx.after(1800, () => {
                tick();
                ctx.every(2200, tick);
            });
            return () => apply(null);
        });
    });

    /// 05-20 · <fieldset disabled>, прогон матрицы, счётчик тест-кейсов

    Deck.slide('05-20', (slide, ctx) => {
        const fieldset = slide.querySelector('.p06-fs');
        const toggle = slide.querySelector('.p06-fs__toggle');
        const promise = slide.querySelector('[data-promise="disabled"]');
        const dots = slide.querySelectorAll('.p06-matrix__rows li:not(.p06-matrix__more) .p06-dots i');
        dots.forEach((dot, n) => dot.style.setProperty('--d', n));

        const setDisabled = disabled => {
            fieldset.disabled = disabled;
            toggle.setAttribute('aria-pressed', String(disabled));
        };
        toggle.addEventListener('click', () => {
            setDisabled(!fieldset.disabled);
            promise.classList.remove('is-ping');
            void promise.offsetWidth;
            promise.classList.add('is-ping');
        });

        countUp(ctx, slide.querySelector('[data-count]'), { delay: 700, duration: 1500, keepWidth: true });
        ctx.onEnter(() => () => setDisabled(true));
    });

    /// 05-22 · 48 строк диффа против 0 пикселей

    Deck.slide('05-22', (slide, ctx) => {
        countUp(ctx, slide.querySelector('[data-count]'), { delay: 900, duration: 900 });
    });

    /// 05-23 · агент: click → type → screenshot, цикл ~11 с; итоговый кадр = макет

    Deck.slide('05-23', (slide, ctx) => {
        const PERIOD = 11000;
        const lines = [...slide.querySelectorAll('.p06-term [data-line]')];
        const typed = slide.querySelector('[data-role="typed"]');
        const field = slide.querySelector('[data-role="to"]');
        const suggest = slide.querySelector('[data-role="suggest"]');
        const option = suggest.querySelector('li');
        const cursor = slide.querySelector('[data-role="cursor"]');
        const click = slide.querySelector('[data-role="click"]');
        const flash = slide.querySelector('[data-role="flash"]');
        const arts = [...slide.querySelectorAll('.p06-art')];

        // позиции курсора — смещения от итоговой точки (над «Сочи» в подсказке)
        const AT = {
            start: [330, 40],
            field: [-82, -96],
            final: [0, 0],
        };

        const restart = (el, cls) => {
            el.classList.remove(cls);
            void el.offsetWidth;
            el.classList.add(cls);
        };

        const moveTo = ([x, y]) => {
            for (const el of [cursor, click]) {
                el.style.setProperty('--cx', `${x}px`);
                el.style.setProperty('--cy', `${y}px`);
            }
        };

        const instant = fn => {
            slide.classList.add('p06-instant');
            fn();
            void slide.offsetWidth;
            slide.classList.remove('p06-instant');
        };

        const reset = () =>
            instant(() => {
                for (const line of lines) line.classList.add('is-hidden');
                typed.textContent = '';
                field.classList.remove('is-active');
                suggest.classList.add('is-hidden');
                option.classList.remove('is-hover');
                click.classList.add('is-hidden');
                click.classList.remove('is-ping');
                for (const art of arts) {
                    art.classList.add('is-dim');
                    art.classList.remove('is-lit');
                }
                moveTo(AT.start);
            });

        const finish = () =>
            instant(() => {
                for (const line of lines) line.classList.remove('is-hidden');
                typed.textContent = 'Соч';
                field.classList.add('is-active');
                suggest.classList.remove('is-hidden');
                option.classList.add('is-hover');
                click.classList.remove('is-hidden', 'is-ping');
                for (const art of arts) art.classList.remove('is-dim', 'is-lit');
                moveTo(AT.final);
            });

        const light = art => {
            art.classList.remove('is-dim');
            restart(art, 'is-lit');
        };

        const run = () => {
            reset();
            const at = (ms, fn) => ctx.after(ms, fn);
            at(500, () => lines[0].classList.remove('is-hidden'));
            at(1000, () => moveTo(AT.field));
            at(1950, () => {
                click.classList.remove('is-hidden');
                restart(click, 'is-ping');
                field.classList.add('is-active');
            });
            at(2500, () => click.classList.add('is-hidden'));
            at(2700, () => lines[1].classList.remove('is-hidden'));
            ['С', 'Со', 'Соч'].forEach((text, i) => at(3200 + i * 180, () => (typed.textContent = text)));
            at(3800, () => suggest.classList.remove('is-hidden'));
            at(4300, () => moveTo(AT.final));
            at(5150, () => {
                option.classList.add('is-hover');
                click.classList.remove('is-hidden');
                restart(click, 'is-ping');
            });
            at(5800, () => lines[2].classList.remove('is-hidden'));
            at(6500, () => {
                restart(flash, 'is-on');
                light(arts[0]);
            });
            at(7100, () => light(arts[1]));
            at(7700, () => light(arts[2]));
        };

        ctx.onEnter(() => {
            if (ctx.shot || ctx.reducedMotion) {
                return undefined;
            }
            run();
            ctx.every(PERIOD, run);
            return finish;
        });
    });
})();
