/* p09 · 07-12 … 07-23 — интерактив и циклы. Классический скрипт: всё внутри IIFE. */
(() => {
    const esc = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const clamp01 = value => Math.max(0, Math.min(1, value));
    const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

    /// 07-12 · MCP: запрос агента идёт через MCP к серверу, карточка показывает инструмент сервера.
    // Серверы — кнопки: клик выбирает сервер; без кликов слайд сам обходит их по кругу.

    Deck.slide('07-12', (slide, ctx) => {
        const TOOLS = {
            figma: {
                name: 'get_design_context',
                description: ['вернуть код', '  и скриншот фрейма'],
                input: '{ fileKey, nodeId }',
                link: 'M1063 476L1262 510',
            },
            confluence: {
                name: 'confluence_get_page',
                description: ['вернуть страницу', '  по id'],
                input: '{ page_id }',
                link: 'M1180 616L1262 596',
            },
            sentry: {
                name: 'get_issue_details',
                description: ['вернуть ошибку', '  со стектрейсом'],
                input: '{ issueUrl }',
                link: 'M1079 756L1262 700',
            },
            browser: {
                name: 'browser_navigate',
                description: ['открыть страницу', '  по адресу'],
                input: '{ url }',
                link: 'M1117 896L1262 730',
            },
        };
        const ORDER = Object.keys(TOOLS);

        const buttons = [...slide.querySelectorAll('[data-server]')];
        const code = slide.querySelector('.p09-mcp__tool-code');
        const link = slide.querySelector('.p09-mcp__tool-link');
        const hub = slide.querySelector('.p09-mcp__hub');
        const packet = slide.querySelector('.p09-mcp__packet');
        const feed = slide.querySelector('.p09-mcp__line:not([data-route])');
        const routes = Object.fromEntries(
            [...slide.querySelectorAll('[data-route]')].map(path => [path.dataset.route, path]),
        );

        let current = 'figma';

        const select = server => {
            if (server === current) {
                return;
            }
            current = server;
            const tool = TOOLS[server];
            const [first, ...rest] = tool.description;
            code.innerHTML = [
                `<span class="t-key">name:</span> <span class="t-kw">${esc(tool.name)}</span>`,
                `<span class="t-key">description:</span> ${esc(first)}`,
                ...rest.map(esc),
                `<span class="t-key">input:</span> ${esc(tool.input)}`,
            ].join('\n');
            code.classList.remove('is-new');
            void code.offsetWidth;
            code.classList.add('is-new');
            link.style.d = `path('${tool.link}')`;
            for (const button of buttons) {
                const on = button.dataset.server === server;
                button.classList.toggle('is-on', on);
                button.setAttribute('aria-pressed', String(on));
            }
        };

        const flash = (el, ms = 420) => {
            el.classList.add('is-hit');
            ctx.after(ms, () => el.classList.remove('is-hit'));
        };

        // Пакет: стрелка агент → MCP (0…0.3), пауза в разъёме, ветка MCP → сервер (0.42…0.8).
        const TRIP = 1700;
        const HOLD = 2600;
        let trip = null; // { server, t0, hubDone }
        let auto = true;

        const send = server => {
            if (ctx.reducedMotion) {
                select(server);
                return;
            }
            trip = { server, t0: performance.now(), hubDone: false };
        };

        const place = (path, t) => {
            const length = path.getTotalLength();
            const point = path.getPointAtLength(length * ease(clamp01(t)));
            packet.setAttribute('cx', point.x);
            packet.setAttribute('cy', point.y);
        };

        ctx.loop(time => {
            if (!trip) {
                return;
            }
            const t = (time - trip.t0) / TRIP;
            if (t < 0.3) {
                packet.style.opacity = 1;
                place(feed, t / 0.3);
            } else if (t < 0.42) {
                packet.style.opacity = 0;
                if (!trip.hubDone) {
                    trip.hubDone = true;
                    flash(hub);
                }
            } else if (t < 0.8) {
                packet.style.opacity = 1;
                place(routes[trip.server], (t - 0.42) / 0.38);
            } else {
                packet.style.opacity = 0;
                const button = buttons.find(b => b.dataset.server === trip.server);
                flash(button, 700);
                select(trip.server);
                trip = null;
            }
        });

        for (const button of buttons) {
            button.addEventListener('click', () => {
                auto = false;
                send(button.dataset.server);
            });
        }

        ctx.onEnter(() => {
            auto = true;
            if (ctx.reducedMotion) {
                return undefined;
            }
            let index = ORDER.indexOf(current);
            const tick = () => {
                if (!auto) {
                    return;
                }
                index = (index + 1) % ORDER.length;
                send(ORDER[index]);
            };
            ctx.after(900, () => send(current));
            ctx.every(TRIP + HOLD, tick);
            return () => {
                trip = null;
                packet.style.opacity = 0;
            };
        });
    });

    /// 07-14 · Скилл по требованию: три уровня загрузки по кругу (1 → 2 → 3 → всё), колонки — кнопки.

    Deck.slide('07-14', (slide, ctx) => {
        const levels = [...slide.querySelectorAll('[data-phase]')];
        let phase = 0;

        const show = next => {
            phase = next;
            if (phase) {
                slide.dataset.phase = String(phase);
            } else {
                delete slide.dataset.phase;
            }
            for (const level of levels) {
                const on = Number(level.dataset.phase) === phase;
                level.classList.toggle('is-on', on);
                level.setAttribute('aria-pressed', String(on));
            }
        };

        let auto = true;
        for (const level of levels) {
            level.addEventListener('click', () => {
                auto = false;
                const value = Number(level.dataset.phase);
                show(phase === value ? 0 : value);
            });
        }

        ctx.onEnter(() => {
            auto = true;
            if (!ctx.reducedMotion) {
                ctx.after(1600, () => {
                    if (auto) {
                        show(1);
                    }
                    ctx.every(3400, () => auto && show((phase + 1) % 4));
                });
            }
            return () => show(0);
        });
    });

    /// 07-15 · Скрипт вместо абзаца: четыре прогона; по абзацу фигуры каждый раз другие, по скрипту — те же.

    Deck.slide('07-15', (slide, ctx) => {
        const [proseRuns, scriptRuns] = [...slide.querySelectorAll('.p09-script__runs')].map(list => [
            ...list.querySelectorAll('.p09-run'),
        ]);
        const SHAPES = ['square', 'circle', 'triangle', 'pill', 'diamond'];
        const pick = list => list[Math.floor(Math.random() * list.length)];

        const pop = run => {
            run.classList.remove('is-run');
            void run.offsetWidth;
            run.classList.add('is-run');
        };

        const runAll = () => {
            proseRuns.forEach((run, index) => {
                ctx.after(index * 160, () => {
                    const shape = run.querySelector('.p09-run__shape');
                    const options = SHAPES.filter(name => name !== shape.dataset.shape);
                    shape.dataset.shape = pick(options);
                    shape.style.setProperty('--rot', `${Math.round(Math.random() * 60 - 30)}deg`);
                    pop(run);
                });
            });
            scriptRuns.forEach((run, index) => ctx.after(900 + index * 160, () => pop(run)));
        };

        ctx.onEnter(() => {
            if (!ctx.reducedMotion) {
                ctx.after(2200, runAll);
                ctx.every(3600, runAll);
            }
        });
    });

    /// 07-16 · Жизненный цикл: точка проходит сессию по маршруту; события, мимо которых она идёт, вспыхивают.

    Deck.slide('07-16', (slide, ctx) => {
        const SVG_NS = 'http://www.w3.org/2000/svg';
        const pulse = slide.querySelector('.p09-life__pulse');
        const events = Object.fromEntries(
            [...slide.querySelectorAll('[data-event]')].map(el => [el.dataset.event, el]),
        );
        const toolLoop = slide.querySelector('[data-seg="tool"]');
        const turnLoop = slide.querySelector('[data-seg="turn"]');

        // Прямые участки по линии маршрута (y = 716) — свои невидимые пути для getPointAtLength.
        const line = (x1, x2) => {
            const path = document.createElementNS(SVG_NS, 'path');
            path.setAttribute('d', `M${x1} 716H${x2}`);
            return path;
        };
        const seg = (path, hits = []) => ({ path, length: path.getTotalLength(), hits });

        const call = [
            seg(line(680, 1150), [
                [0.5, 'tool'],
                [1, 'post'],
            ]),
        ];
        const back = seg(toolLoop, [[1, 'pre']]);
        const turn = (calls, fromStart) => [
            ...(fromStart ? [seg(line(150, 400), [[1, 'prompt']])] : []),
            seg(line(400, 680), [[1, 'pre']]),
            ...Array.from({ length: calls }, (_, i) => [...call, ...(i < calls - 1 ? [back] : [])]).flat(),
            seg(line(1150, 1400), [[1, 'stop']]),
        ];
        const ROUTE = [
            ...turn(3, true),
            seg(turnLoop, [[1, 'prompt']]),
            ...turn(2, false),
            seg(line(1400, 1600), [[1, 'end']]),
        ];
        const SPEED = 0.4; // px/мс
        const PAUSE = 1600;
        const total = ROUTE.reduce((sum, s) => sum + s.length, 0);

        const flash = name => {
            const el = events[name];
            el.classList.add('is-hit');
            ctx.after(650, () => el.classList.remove('is-hit'));
        };

        let t0 = null;
        let lastDist = 0;

        ctx.loop(time => {
            if (ctx.reducedMotion) {
                return;
            }
            t0 ??= time;
            const cycle = total / SPEED + PAUSE;
            const elapsed = (time - t0) % cycle;
            const dist = elapsed * SPEED;
            if (dist < lastDist) {
                lastDist = 0;
                flash('start');
            }
            if (dist >= total) {
                pulse.style.opacity = 0;
                lastDist = total;
                return;
            }
            pulse.style.opacity = 1;
            let acc = 0;
            for (const s of ROUTE) {
                if (dist <= acc + s.length) {
                    const point = s.path.getPointAtLength(dist - acc);
                    pulse.setAttribute('cx', point.x);
                    pulse.setAttribute('cy', point.y);
                }
                for (const [at, name] of s.hits) {
                    const mark = acc + s.length * at;
                    if (lastDist < mark && dist >= mark) {
                        flash(name);
                    }
                }
                acc += s.length;
                if (acc > dist) {
                    break;
                }
            }
            lastDist = dist;
        });

        ctx.onEnter(() => {
            t0 = null;
            lastDist = 0;
            if (!ctx.reducedMotion) {
                flash('start');
            }
            return () => {
                pulse.style.opacity = 0;
            };
        });
    });

    /// 07-18 · Тулинг: легенда — кнопки; выбранная стадия подсвечивает инструменты, которые на ней срабатывают.

    Deck.slide('07-18', slide => {
        const COLORS = { hook: 'var(--pink)', commit: 'var(--orange)', ci: 'var(--text-3)', prod: '#97c459' };
        const stages = [...slide.querySelectorAll('[data-stage]')];
        const tools = [...slide.querySelectorAll('.p09-tool')];
        let current = null;

        const select = stage => {
            current = stage === current ? null : stage;
            if (current) {
                slide.dataset.stage = current;
                slide.style.setProperty('--stage-color', COLORS[current]);
            } else {
                delete slide.dataset.stage;
            }
            for (const tool of tools) {
                tool.classList.toggle('is-match', !!current && tool.dataset.stages.split(' ').includes(current));
            }
            for (const button of stages) {
                const on = button.dataset.stage === current;
                button.classList.toggle('is-on', on);
                button.setAttribute('aria-pressed', String(on));
            }
        };

        for (const button of stages) {
            button.addEventListener('click', () => select(button.dataset.stage));
        }
    });

    /// 07-21 · Шаблон: пункт справа (наведение, фокус, клик) подсвечивает строки дерева, где это лежит.

    Deck.slide('07-21', slide => {
        const items = [...slide.querySelectorAll('.p09-tpl__item')];
        const lines = [...slide.querySelectorAll('.p09-tpl__tree [data-group]')];
        let pinned = null;

        const show = item => {
            const groups = item ? item.dataset.show.split(' ') : [];
            if (item) {
                slide.dataset.show = item.dataset.show;
            } else {
                delete slide.dataset.show;
            }
            for (const line of lines) {
                line.classList.toggle('is-lit', groups.includes(line.dataset.group));
            }
            for (const other of items) {
                other.classList.toggle('is-on', other === item);
                other.setAttribute('aria-pressed', String(other === pinned));
            }
        };

        for (const item of items) {
            item.addEventListener('pointerenter', () => show(item));
            item.addEventListener('pointerleave', () => show(pinned));
            item.addEventListener('focus', () => show(item));
            item.addEventListener('blur', () => show(pinned));
            item.addEventListener('click', () => {
                pinned = pinned === item ? null : item;
                show(pinned);
            });
        }
    });
})();
