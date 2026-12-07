/*
 * Движок лекции: режимы «Чтение» / «Презентация» / «Обзор», шаги, текст докладчика,
 * жизненный цикл слайдов для интерактива и циклических анимаций.
 *
 * Разметку собирает build.mjs: .section > .frame#ID > (.frame__screen > section.slide) + .frame__notes.
 *
 * Уровни (сверху вниз): 0 обзор · 1 чтение · 2 показ · 3 показ во весь экран.
 *   Публичная сборка (body[data-edition="public"], собирает dist.mjs) — без уровня 1:
 *   нет чтения и текста докладчика, Enter из обзора ведёт сразу в показ.
 *   Esc — на уровень выше, Enter — на уровень ниже (в обзоре — в выбранный слайд);
 *   O R P F — сразу на свой уровень с любого (O и F повторно — обратно).
 * H спрятать/вернуть верхнюю панель; спрятанную можно вызвать, встряхнув курсор.
 * В полном экране курсор прячется, если не двигается 2 с.
 * В показе: → ↓ Space PgDn — вперёд, ← ↑ PgUp — назад, Home / End, N — текст докладчика.
 *   Клик (тап) по странице — вперёд, если он не пришёлся на интерактив слайда.
 *   С касанием: свайп влево — вперёд, вправо — назад; тап заодно показывает панель.
 *   Телефон в портретной ориентации в публичной сборке открывается лентой обзора.
 * В обзоре: стрелки выбирают слайд, Home / End.
 *
 * API для parts/pNN.js (классический скрипт, без модулей — страница открывается с file://):
 *
 *   Deck.slide('04-10', (slide, ctx) => {
 *       // вызывается один раз при старте; slide — <section class="slide">
 *       ctx.onEnter(() => {            // слайд появился на экране
 *           ctx.every(1200, tick);     // таймеры ctx.after/ctx.every сами снимаются при уходе
 *           return () => {};           // необязательная уборка при уходе
 *       });
 *       ctx.onStep((step, total) => {}); // смена шага (и при входе)
 *       ctx.loop((time, dt) => {});      // кадр rAF — крутится, только пока слайд на экране
 *       ctx.steps;                        // сколько шагов (data-step / data-steps)
 *       ctx.step;                         // текущий шаг
 *       ctx.shot;                         // режим снимка: рисуйте итоговое статичное состояние
 *       ctx.reducedMotion;                // пользователь просил меньше движения
 *   });
 */
(() => {
    const WIDTH = 1920;
    const HEIGHT = 1080;
    const PUBLIC = document.body.dataset.edition === 'public';
    const MODES = PUBLIC ? ['present', 'overview'] : ['read', 'present', 'overview'];
    // Слайд 16:9 на телефоне «стоя» — узкая полоска; там удобнее лента обзора.
    // Тот же запрос стоит в раннем скрипте публичной страницы (build.mjs) — менять вместе.
    const PHONE_PORTRAIT = '(pointer: coarse) and (max-width: 600px) and (orientation: portrait)';
    const touchOnly = () => matchMedia('(hover: none) and (pointer: coarse)').matches;
    const canFullscreen = Boolean(document.documentElement.requestFullscreen);

    const params = new URLSearchParams(location.search);
    const SHOT = params.has('shot');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const body = document.body;
    const deckTitle = document.title;

    // Позицию восстанавливаем сами по #ID — иначе браузер вернёт старый scrollY.
    if ('scrollRestoration' in history) {
        history.scrollRestoration = 'manual';
    }

    const storage = {
        get(key) {
            try {
                return localStorage.getItem(key);
            } catch {
                return null;
            }
        },
        set(key, value) {
            try {
                localStorage.setItem(key, value);
            } catch {
                /* приватное окно — не страшно */
            }
        },
    };

    /// Реестр слайдов: части регистрируются до старта, движок запускается на DOMContentLoaded.

    const pending = [];
    let started = false;
    let api = null;

    window.Deck = {
        slide(id, setup) {
            if (started) {
                api.register(id, setup);
            } else {
                pending.push([id, setup]);
            }
        },
        go: (id, step) => api?.go(id, step),
        next: () => api?.next(),
        prev: () => api?.prev(),
        get mode() {
            return body.dataset.mode;
        },
        setMode: mode => api?.setMode(mode),
    };

    const start = () => {
        started = true;

        const viewport = document.querySelector('.viewport');
        const stage = document.querySelector('.stage');
        const notesPanel = document.querySelector('.notes-panel');
        const hud = document.querySelector('.hud');
        const topbar = document.querySelector('.topbar');
        const toc = document.querySelector('.topbar__toc');
        const toast = document.querySelector('.toast');
        const levelButtons = [...document.querySelectorAll('.modes [data-level]')];
        const barButton = document.querySelector('.tools [data-act="bar"]');

        const frames = [...stage.querySelectorAll('.frame')];
        const slides = frames.map(frame => frame.querySelector('.slide'));
        const indexById = new Map(slides.map((slide, index) => [slide.dataset.id, index]));

        /// Состояние слайда

        const states = slides.map(slide => {
            const stepEls = [...slide.querySelectorAll('[data-step]')];
            const declared = Number(slide.dataset.steps || 0);
            const steps = Math.max(declared, 0, ...stepEls.map(el => Number(el.dataset.step) || 0));
            return {
                slide,
                stepEls,
                steps,
                step: steps,
                active: false,
                entered: false,
                enter: [],
                leave: [],
                stepFns: [],
                loops: [],
                cleanups: [],
                timers: new Set(),
                errors: 0,
            };
        });

        const safe = (state, fn, ...args) => {
            try {
                return fn(...args);
            } catch (error) {
                state.errors += 1;
                console.error(`[deck] слайд ${state.slide.dataset.id}:`, error);
                return undefined;
            }
        };

        /// Подготовка разметки

        for (const state of states) {
            const { slide } = state;

            for (const group of slide.querySelectorAll('[data-stagger]')) {
                const items = group.dataset.staggerItems
                    ? group.querySelectorAll(group.dataset.staggerItems)
                    : group.children;
                [...items].forEach((child, index) => {
                    child.dataset.in ||= group.dataset.stagger || 'rise';
                    child.style.setProperty('--i', index);
                });
            }

            // Строка под слайдом в чтении: номер-ссылка и шаги.
            if (PUBLIC) {
                continue;
            }
            const frame = slide.closest('.frame');
            const bar = document.createElement('div');
            bar.className = 'frame__bar';
            bar.innerHTML = `<a class="frame__id" href="#${slide.dataset.id}">${slide.dataset.id}</a>`;
            if (state.steps > 0) {
                const steps = document.createElement('span');
                steps.className = 'frame__steps';
                steps.innerHTML =
                    '<button type="button" data-act="prev" aria-label="Шаг назад">‹</button>' +
                    '<span data-role="count"></span>' +
                    '<button type="button" data-act="next" aria-label="Шаг вперёд">›</button>' +
                    '<button type="button" data-act="replay" aria-label="Проиграть шаги">↺</button>';
                bar.append(steps);
                state.stepUi = steps;
            }
            frame.querySelector('.frame__screen').after(bar);
        }

        /// Шаги

        const renderStep = (state, step) => {
            state.step = Math.max(0, Math.min(state.steps, step));
            for (const el of state.stepEls) {
                el.classList.toggle('is-shown', Number(el.dataset.step) <= state.step);
            }
            state.slide.dataset.stepNow = String(state.step);
            if (state.stepUi) {
                state.stepUi.querySelector('[data-role="count"]').textContent =
                    `${state.step}/${state.steps}`;
                state.stepUi.querySelector('[data-act="prev"]').disabled = state.step === 0;
                state.stepUi.querySelector('[data-act="next"]').disabled =
                    state.step === state.steps;
            }
            for (const fn of state.stepFns) {
                safe(state, fn, state.step, state.steps);
            }
        };

        /// Активность: вход / уход

        let rafId = 0;
        let lastTime = 0;

        const frameLoop = time => {
            const dt = lastTime ? Math.min(100, time - lastTime) : 16;
            lastTime = time;
            let any = false;
            for (const state of states) {
                if (state.active && state.loops.length) {
                    any = true;
                    for (const fn of state.loops) {
                        safe(state, fn, time, dt);
                    }
                }
            }
            rafId = any ? requestAnimationFrame(frameLoop) : 0;
            if (!any) {
                lastTime = 0;
            }
        };

        const kickLoop = () => {
            if (!rafId && !SHOT) {
                rafId = requestAnimationFrame(frameLoop);
            }
        };

        const activate = state => {
            if (state.active) {
                return;
            }
            state.active = true;
            state.entered = true;
            state.slide.classList.add('is-active', 'is-entered');
            for (const fn of state.enter) {
                const cleanup = safe(state, fn, state.slide);
                if (typeof cleanup === 'function') {
                    state.cleanups.push(cleanup);
                }
            }
            for (const fn of state.stepFns) {
                safe(state, fn, state.step, state.steps);
            }
            if (state.loops.length) {
                kickLoop();
            }
        };

        const deactivate = (state, { keepEntered = false } = {}) => {
            if (state.active) {
                state.active = false;
                state.slide.classList.remove('is-active');
                for (const id of state.timers) {
                    clearTimeout(id);
                    clearInterval(id);
                }
                state.timers.clear();
                for (const cleanup of state.cleanups.splice(0)) {
                    safe(state, cleanup);
                }
                for (const fn of state.leave) {
                    safe(state, fn, state.slide);
                }
            }
            if (!keepEntered) {
                state.entered = false;
                state.slide.classList.remove('is-entered');
            }
        };

        /// Регистрация интерактива

        const register = (id, setup) => {
            const index = indexById.get(id);
            if (index === undefined) {
                console.warn(`[deck] Deck.slide: нет слайда ${id}`);
                return;
            }
            const state = states[index];
            const ctx = {
                get steps() {
                    return state.steps;
                },
                get step() {
                    return state.step;
                },
                get active() {
                    return state.active;
                },
                shot: SHOT,
                reducedMotion,
                onEnter: fn => state.enter.push(fn),
                onLeave: fn => state.leave.push(fn),
                onStep: fn => state.stepFns.push(fn),
                loop: fn => {
                    state.loops.push(fn);
                    if (state.active) {
                        kickLoop();
                    }
                },
                after: (ms, fn) => {
                    const timer = setTimeout(() => {
                        state.timers.delete(timer);
                        safe(state, fn);
                    }, ms);
                    state.timers.add(timer);
                    return timer;
                },
                every: (ms, fn) => {
                    const timer = setInterval(() => safe(state, fn), ms);
                    state.timers.add(timer);
                    return timer;
                },
                setStep: step => renderStep(state, step),
            };
            safe(state, setup, state.slide, ctx);
            if (state.active) {
                // Слайд уже на экране (регистрация после старта) — догоняем вход.
                state.active = false;
                activate(state);
            }
        };

        /// Режимы и навигация

        let current = 0;
        let mode = MODES[0];
        let readObserver = null;
        const visibleRatio = new Map();

        const markCurrent = index => {
            current = index;
            const slide = slides[index];
            const { id } = slide.dataset;
            if (location.hash !== `#${id}` && !SHOT) {
                history.replaceState(null, '', `#${id}`);
            }
            document.title = mode === 'present' ? `${id} · ${deckTitle}` : deckTitle;
            frames.forEach((frame, i) => frame.classList.toggle('is-current', i === index));

            const section = slide.closest('.section')?.dataset.section;
            for (const link of toc?.children ?? []) {
                link.classList.toggle('is-current', link.dataset.section === section);
            }

            if (mode === 'present') {
                const position = `${id} · ${index + 1} / ${slides.length}`;
                hud.textContent = position;
                if (notesPanel) {
                    const title = slide.closest('.section')?.dataset.title ?? '';
                    notesPanel.innerHTML =
                        `<div class="notes-panel__meta">${position} · ${title}</div>` +
                        (frames[index].querySelector('.frame__notes')?.innerHTML ?? '');
                    notesPanel.scrollTop = 0;
                }
            }
        };

        const show = (index, step = Infinity) => {
            index = Math.max(0, Math.min(slides.length - 1, index));
            const state = states[index];
            if (index !== current || !state.active) {
                states.forEach((other, i) => {
                    if (i !== index) {
                        deactivate(other);
                    }
                });
                // Шаги фиксируем до входа, чтобы они применились без перехода.
                renderStep(state, step);
                void state.slide.offsetWidth;
                activate(state);
            } else {
                renderStep(state, step);
            }
            markCurrent(index);
        };

        const next = () => {
            const state = states[current];
            if (state.step < state.steps) {
                show(current, state.step + 1);
            } else if (current < slides.length - 1) {
                show(current + 1, 0);
            }
        };

        const prev = () => {
            const state = states[current];
            if (state.step > 0) {
                show(current, state.step - 1);
            } else if (current > 0) {
                show(current - 1, Infinity);
            }
        };

        const fit = () => {
            if (mode !== 'present') {
                return;
            }
            const { width, height } = viewport.getBoundingClientRect();
            stage.style.setProperty('--scale', Math.min(width / WIDTH, height / HEIGHT));
        };

        // Масштаб слайда в чтении/обзоре — по ширине его рамки.
        const screenObserver = new ResizeObserver(entries => {
            for (const entry of entries) {
                const width = entry.contentBoxSize?.[0]?.inlineSize ?? entry.contentRect.width;
                if (width > 0) {
                    entry.target.style.setProperty('--k', width / WIDTH);
                }
            }
        });
        for (const frame of frames) {
            screenObserver.observe(frame.querySelector('.frame__screen'));
        }

        // Прокрутка к рамке с доводкой: рамки вне экрана имеют оценочную высоту
        // (content-visibility), после отрисовки соседей цель может уехать — поправляем,
        // пока пользователь сам не начал крутить.
        let settleToken = 0;
        const scrollToFrame = (index, block = 'start') => {
            const token = ++settleToken;
            const frame = frames[index];
            let tries = 0;
            const settle = () => {
                if (token !== settleToken || mode === 'present') {
                    return;
                }
                frame.scrollIntoView({ block });
                tries += 1;
                if (tries < 8) {
                    setTimeout(() => requestAnimationFrame(settle), tries < 3 ? 60 : 200);
                }
            };
            settle();
        };
        const stopSettling = () => {
            settleToken += 1;
        };
        for (const type of ['wheel', 'touchstart', 'mousedown', 'keydown']) {
            addEventListener(type, stopSettling, { passive: true, capture: true });
        }

        const pickCurrentInRead = () => {
            let best = -1;
            let bestScore = -Infinity;
            const mid = innerHeight / 2;
            for (const [index, ratio] of visibleRatio) {
                if (ratio <= 0) {
                    continue;
                }
                const rect = frames[index].getBoundingClientRect();
                const score = ratio - Math.abs(rect.top + rect.height / 2 - mid) / innerHeight;
                if (score > bestScore) {
                    bestScore = score;
                    best = index;
                }
            }
            if (best !== -1 && best !== current) {
                markCurrent(best);
            }
        };

        const startReadObserver = () => {
            readObserver?.disconnect();
            visibleRatio.clear();
            readObserver = new IntersectionObserver(
                entries => {
                    for (const entry of entries) {
                        const index = frames.indexOf(entry.target);
                        const state = states[index];
                        visibleRatio.set(index, entry.intersectionRatio);
                        if (entry.intersectionRatio >= 0.3) {
                            activate(state);
                        } else if (entry.intersectionRatio < 0.05) {
                            deactivate(state, { keepEntered: true });
                        }
                    }
                    pickCurrentInRead();
                },
                { threshold: [0, 0.05, 0.3, 0.6, 1] },
            );
            frames.forEach(frame => readObserver.observe(frame));
        };

        let scrollTick = 0;
        addEventListener(
            'scroll',
            () => {
                if (mode !== 'read' || scrollTick) {
                    return;
                }
                scrollTick = requestAnimationFrame(() => {
                    scrollTick = 0;
                    pickCurrentInRead();
                });
            },
            { passive: true },
        );

        const setMode = (nextMode, { scroll = true } = {}) => {
            if (!MODES.includes(nextMode)) {
                return;
            }
            mode = nextMode;
            body.dataset.mode = mode;
            if (!SHOT) {
                storage.set('ds-lecture-2026:mode', mode);
            }
            renderLevel();

            readObserver?.disconnect();
            readObserver = null;

            if (mode === 'present') {
                states.forEach(state => deactivate(state));
                fit();
                show(current, states[current].step);
                return;
            }

            // Чтение и обзор: все шаги собраны, слайд виден целиком.
            states.forEach(state => {
                deactivate(state, { keepEntered: mode === 'read' && state.entered });
                renderStep(state, state.steps);
            });
            markCurrent(current);
            if (scroll) {
                scrollToFrame(current, mode === 'read' ? 'start' : 'center');
            }
            if (mode === 'read') {
                startReadObserver();
            }
        };

        const go = (id, step = Infinity) => {
            const index = indexById.get(id);
            if (index === undefined) {
                return;
            }
            if (mode === 'present') {
                show(index, step);
            } else {
                markCurrent(index);
                scrollToFrame(index, mode === 'read' ? 'start' : 'center');
            }
        };

        const fromHash = () => {
            const id = decodeURIComponent(location.hash.slice(1));
            return indexById.has(id) ? indexById.get(id) : -1;
        };

        /// Хром: оглавление и переключатель режимов

        if (toc) {
            toc.innerHTML = [...stage.querySelectorAll('.section')]
                .map(section => {
                    const first = section.querySelector('.slide')?.dataset.id;
                    return `<a href="#${first}" data-section="${section.dataset.section}"><span>${section.dataset.section}</span>${section.dataset.title}</a>`;
                })
                .join('');
        }

        levelButtons.forEach(button =>
            button.addEventListener('click', () => goLevel(Number(button.dataset.level))),
        );
        if (!canFullscreen) {
            // iPhone: полного экрана для страниц нет — кнопку «Экран» не показываем
            for (const button of levelButtons.filter(item => item.dataset.level === '3')) {
                button.hidden = true;
                if (button.previousElementSibling?.matches('i')) {
                    button.previousElementSibling.hidden = true;
                }
            }
        }

        /// События

        const toggleNotes = () => {
            if (!notesPanel) {
                return;
            }
            notesPanel.hidden = !notesPanel.hidden;
            fit();
        };

        let toastTimer;
        const say = (text, { html = false } = {}) => {
            if (!toast) {
                return;
            }
            toast[html ? 'innerHTML' : 'textContent'] = text;
            toast.classList.add('is-on');
            clearTimeout(toastTimer);
            toastTimer = setTimeout(() => toast.classList.remove('is-on'), 2600);
        };

        /// Уровни: 0 обзор · 1 чтение · 2 показ · 3 показ во весь экран

        const LEVELS = [
            { mode: 'overview', name: 'Обзор' },
            { mode: 'read', name: 'Чтение' },
            { mode: 'present', name: 'Показ' },
            { mode: 'present', name: 'Экран' },
        ];
        const isFullscreen = () => Boolean(document.fullscreenElement);
        const levelNow = () =>
            mode === 'overview' ? 0 : mode === 'read' ? 1 : isFullscreen() ? 3 : 2;

        let levelBeforeOverview = PUBLIC ? 2 : 1;
        let exitingByLevel = false; // полный экран снимаем сами — не объявлять уровень дважды
        let fullscreenExitedAt = -Infinity;

        function renderLevel(level = levelNow()) {
            body.dataset.level = String(level);
            levelButtons.forEach(button =>
                button.setAttribute('aria-pressed', String(Number(button.dataset.level) === level)),
            );
        }

        const sayLevel = level => {
            const ladder = LEVELS.map((item, index) =>
                (PUBLIC && item.mode === 'read') || (index === 3 && !canFullscreen)
                    ? null
                    : `<b${index === level ? ' class="is-on"' : ''}>${item.name}</b>`,
            )
                .filter(Boolean)
                .join('<i>›</i>');
            const hint = touchOnly()
                ? level === 0
                    ? 'Тап по слайду — открыть'
                    : level === 1
                      ? 'Прокрутка — дальше'
                      : `Тап — дальше · свайп ← → — листать${matchMedia('(orientation: portrait)').matches ? ' · поверните экран — слайд станет крупнее' : ''}`
                : [level > 0 && 'Esc — выше', level < 3 && 'Enter — глубже'].filter(Boolean).join(' · ');
            say(`<span class="toast__ladder">${ladder}</span><span class="toast__hint">${hint}</span>`, {
                html: true,
            });
        };

        const enterFullscreen = () => {
            const request = document.documentElement.requestFullscreen?.();
            if (!request) {
                say('Полный экран здесь недоступен');
                renderLevel();
                return;
            }
            const refused = () => {
                if (!isFullscreen()) {
                    say('Браузер не дал включить полный экран');
                    renderLevel();
                }
            };
            request.catch(refused);
            // Бывает, что запрос не отвечает ни да, ни нет (встроенные окна) — не держим «Экран» зря.
            setTimeout(refused, 1000);
        };

        const goLevel = target => {
            target = Math.max(0, Math.min(LEVELS.length - 1, target));
            const from = levelNow();
            if (PUBLIC && LEVELS[target].mode === 'read') {
                // чтения нет — перешагиваем через него в ту же сторону
                target = target > from ? target + 1 : target - 1;
            }
            if (target === from) {
                return;
            }
            if (target === 0) {
                levelBeforeOverview = from;
            }
            if (target < 3 && isFullscreen()) {
                exitingByLevel = true;
                document.exitFullscreen();
            }
            if (LEVELS[target].mode !== mode) {
                setMode(LEVELS[target].mode);
            }
            if (target === 3) {
                enterFullscreen();
            }
            renderLevel(target);
            sayLevel(target);
        };

        const levelUp = () => {
            // Esc в полном экране браузер забирает себе и сам выходит из него;
            // если keydown всё же пришёл следом — это то же нажатие, второй раз не поднимаемся.
            if (performance.now() - fullscreenExitedAt < 400) {
                return;
            }
            goLevel(levelNow() - 1);
        };

        const levelDown = () => goLevel(levelNow() + 1);

        /// Курсор: в полном экране прячется, если не двигается

        const CURSOR_IDLE = 2000;
        let cursorTimer;
        const wakeCursor = () => {
            body.classList.remove('is-cursor-hidden');
            clearTimeout(cursorTimer);
            if (document.fullscreenElement) {
                cursorTimer = setTimeout(() => body.classList.add('is-cursor-hidden'), CURSOR_IDLE);
            }
        };

        document.addEventListener('fullscreenchange', () => {
            if (!isFullscreen()) {
                fullscreenExitedAt = performance.now();
                if (!exitingByLevel) {
                    sayLevel(levelNow()); // вышли по Esc браузера: 3 → 2
                }
                exitingByLevel = false;
            }
            renderLevel();
            wakeCursor();
            fit();
        });

        /// Верхняя панель: H прячет до следующего нажатия; встряхивание курсора — подглядеть

        const BAR_KEY = 'ds-lecture-2026:bar';
        const PEEK_MS = 2500;
        let peekTimer;

        const endPeek = () => {
            clearTimeout(peekTimer);
            body.classList.remove('is-bar-peek');
        };

        // Пока курсор над панелью или фокус внутри — не прячем.
        const schedulePeekEnd = () => {
            clearTimeout(peekTimer);
            peekTimer = setTimeout(() => {
                if (topbar?.matches(':hover, :focus-within')) {
                    schedulePeekEnd();
                } else {
                    body.classList.remove('is-bar-peek');
                }
            }, PEEK_MS);
        };

        const peekBar = () => {
            body.classList.add('is-bar-peek');
            schedulePeekEnd();
        };

        const setBarHidden = (hidden, { announce = true } = {}) => {
            body.classList.toggle('is-bar-hidden', hidden);
            endPeek();
            if (barButton) {
                barButton.firstChild.textContent = hidden ? 'Закрепить' : 'Скрыть';
                barButton.title = hidden
                    ? 'Вернуть панель насовсем'
                    : 'Скрыть панель — вернуть: H или встряхнуть курсор';
            }
            if (!SHOT) {
                storage.set(BAR_KEY, hidden ? 'hidden' : 'shown');
            }
            if (announce) {
                say(hidden ? 'Панель скрыта · H или встряхните курсор, чтобы вернуть' : 'Панель снова на месте');
            }
        };

        const toggleBar = () => setBarHidden(!body.classList.contains('is-bar-hidden'));

        barButton?.addEventListener('click', toggleBar);
        topbar?.addEventListener('mouseleave', () => {
            if (body.classList.contains('is-bar-peek')) {
                schedulePeekEnd();
            }
        });

        // Встряхивание, как «найти курсор» в macOS: частые смены направления
        // с заметным размахом. Оси считаются отдельно — подойдёт и вертикальная тряска.
        const SHAKE = { stroke: 30, reversals: 6, window: 1100 };
        const axes = ['clientX', 'clientY'].map(prop => ({
            prop,
            last: null,
            dir: 0,
            travel: 0,
            reversals: [],
        }));

        const isShake = event => {
            let shaken = false;
            for (const axis of axes) {
                const value = event[axis.prop];
                if (axis.last === null) {
                    axis.last = value;
                    continue;
                }
                const delta = value - axis.last;
                axis.last = value;
                if (Math.abs(delta) < 1) {
                    continue;
                }
                const dir = Math.sign(delta);
                const now = event.timeStamp;
                if (dir === axis.dir) {
                    axis.travel += Math.abs(delta);
                } else {
                    if (axis.travel >= SHAKE.stroke) {
                        axis.reversals.push(now);
                    }
                    axis.dir = dir;
                    axis.travel = Math.abs(delta);
                }
                axis.reversals = axis.reversals.filter(time => now - time <= SHAKE.window);
                if (axis.reversals.length >= SHAKE.reversals) {
                    axis.reversals = [];
                    shaken = true;
                }
            }
            return shaken;
        };

        const toOverview = () => goLevel(levelNow() === 0 ? levelBeforeOverview : 0);
        const toScreen = () => goLevel(levelNow() === 3 ? 2 : 3);

        const COMMON = {
            o: toOverview,
            щ: toOverview,
            ...(PUBLIC ? {} : { r: () => goLevel(1), к: () => goLevel(1) }),
            p: () => goLevel(2),
            з: () => goLevel(2),
            f: toScreen,
            а: toScreen,
            Escape: levelUp,
            Enter: levelDown,
            h: toggleBar,
            р: toggleBar,
        };

        // Обзор: стрелки выбирают слайд — по сетке, через границы разделов.
        const select = index => {
            index = Math.max(0, Math.min(slides.length - 1, index));
            markCurrent(index);
            frames[index].scrollIntoView({ block: 'nearest' });
        };

        const selectVertical = dir => {
            const here = frames[current].getBoundingClientRect();
            const cx = here.left + here.width / 2;
            let best = -1;
            let bestRow = dir > 0 ? Infinity : -Infinity;
            let bestDx = Infinity;
            frames.forEach((frame, index) => {
                const rect = frame.getBoundingClientRect();
                const inDirection = dir > 0 ? rect.top > here.top + 4 : rect.top < here.top - 4;
                if (!inDirection) {
                    return;
                }
                const nearerRow = dir > 0 ? rect.top < bestRow - 4 : rect.top > bestRow + 4;
                const sameRow = Math.abs(rect.top - bestRow) <= 4;
                const dx = Math.abs(rect.left + rect.width / 2 - cx);
                if (nearerRow || (sameRow && dx < bestDx)) {
                    best = index;
                    bestRow = rect.top;
                    bestDx = dx;
                }
            });
            if (best !== -1) {
                select(best);
            }
        };

        const OVERVIEW = {
            ArrowRight: () => select(current + 1),
            ArrowLeft: () => select(current - 1),
            ArrowDown: () => selectVertical(1),
            ArrowUp: () => selectVertical(-1),
            Home: () => select(0),
            End: () => select(slides.length - 1),
        };

        const PRESENT = {
            ArrowRight: next,
            ArrowDown: next,
            PageDown: next,
            ' ': next,
            ArrowLeft: prev,
            ArrowUp: prev,
            PageUp: prev,
            Home: () => show(0, 0),
            End: () => show(slides.length - 1),
            ...(PUBLIC ? {} : { n: toggleNotes, т: toggleNotes }),
        };

        document.addEventListener('keydown', event => {
            // Интерактив внутри слайда получает клавиши первым (preventDefault — и движок молчит).
            if (
                event.defaultPrevented ||
                event.metaKey ||
                event.ctrlKey ||
                event.altKey ||
                event.target.closest?.('input, textarea, select, [contenteditable]')
            ) {
                return;
            }
            const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
            // Enter и пробел на кнопке/ссылке — это нажатие на неё, а не навигация.
            if (
                (key === 'Enter' || key === ' ') &&
                event.target !== body &&
                event.target.closest?.('button, a[href], summary, [role="button"], [tabindex]')
            ) {
                return;
            }
            const handler =
                (mode === 'present' && PRESENT[key]) ||
                (mode === 'overview' && OVERVIEW[key]) ||
                COMMON[key];
            if (handler) {
                event.preventDefault();
                handler();
            }
        });

        stage.addEventListener('click', event => {
            const frame = event.target.closest('.frame');
            if (!frame) {
                return;
            }
            const index = frames.indexOf(frame);
            const state = states[index];

            if (mode === 'overview') {
                markCurrent(index);
                levelDown(); // провалиться в слайд: обзор → чтение (в публичной сборке — в показ)
                event.stopPropagation(); // этот же клик не должен ещё и пролистать показ
                return;
            }

            const act = event.target.closest('.frame__steps button')?.dataset.act;
            if (act === 'prev') {
                renderStep(state, state.step - 1);
            } else if (act === 'next') {
                renderStep(state, state.step + 1);
            } else if (act === 'replay') {
                renderStep(state, 0);
                let step = 0;
                const timer = setInterval(() => {
                    step += 1;
                    renderStep(state, step);
                    if (step >= state.steps) {
                        clearInterval(timer);
                    }
                }, 900);
            }
        });

        /// Клик по странице в показе — вперёд, как →

        // Клик остаётся слайду, если пришёлся на интерактив: ссылку, кнопку, поле, элемент
        // с ролью или tabindex, либо с «кликабельным» курсором (cursor наследуется — значит,
        // и всё внутри кликабельного блока). Элемент с обработчиком клика без всего этого
        // (div-«кнопка» на 05-16) помечается в разметке data-own-click.
        // Смотрим и цель события, и элемент под курсором: клик по заблокированной кнопке
        // Chrome отдаёт её родителю, а elementFromPoint всё равно находит кнопку.
        // Выделяли текст — тоже не листаем.
        const INTERACTIVE = [
            'a[href]', 'button', 'input', 'select', 'textarea', 'label', 'summary', '[data-own-click]',
            '[contenteditable]:not([contenteditable="false"])', '[tabindex]:not([tabindex="-1"])',
            ...['button', 'link', 'tab', 'slider', 'checkbox', 'switch', 'radio', 'option', 'menuitem']
                .map(role => `[role="${role}"]`),
        ].join(', ');
        const PASSIVE_CURSORS = new Set(['auto', 'default', 'none']);

        const ownsClick = el => {
            const control = el.closest(INTERACTIVE);
            if (control && viewport.contains(control)) {
                return true;
            }
            // элемента уже нет в документе — обработчик слайда его перерисовал
            return !el.isConnected || !PASSIVE_CURSORS.has(getComputedStyle(el).cursor);
        };

        const clickBelongsToSlide = event =>
            [event.target, document.elementFromPoint(event.clientX, event.clientY)].some(
                el => el instanceof Element && ownsClick(el),
            );

        viewport.addEventListener('click', event => {
            if (
                mode !== 'present' ||
                event.defaultPrevented ||
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey ||
                clickBelongsToSlide(event) ||
                String(getSelection?.() ?? '').length > 0
            ) {
                return;
            }
            next();
        });

        /// Касания: в показе свайп влево — вперёд, вправо — назад (с шагами)

        // Жест остаётся слайду, если начат на перетаскиваемом (touch-action: none — ползунок
        // 01-xx, шторка 04-18), в поле ввода или в блоке, который прокручивается вбок.
        const SWIPE = { distance: 40, ratio: 1.4, time: 800 };
        let swipe = null;

        const slideOwnsGesture = target => {
            for (let el = target; el && el !== viewport; el = el.parentElement) {
                if (el.matches('input, textarea, select, [contenteditable]')) {
                    return true;
                }
                const style = getComputedStyle(el);
                if (style.touchAction === 'none') {
                    return true;
                }
                if (/auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth) {
                    return true;
                }
            }
            return false;
        };

        viewport.addEventListener(
            'touchstart',
            event => {
                swipe = null;
                const zoomed = (window.visualViewport?.scale ?? 1) > 1.05; // щипком увеличили — пусть двигают
                if (mode !== 'present' || event.touches.length !== 1 || zoomed || slideOwnsGesture(event.target)) {
                    return;
                }
                const touch = event.touches[0];
                swipe = { x: touch.clientX, y: touch.clientY, time: event.timeStamp };
            },
            { passive: true },
        );
        viewport.addEventListener(
            'touchmove',
            event => {
                if (event.touches.length > 1) {
                    swipe = null;
                }
            },
            { passive: true },
        );
        viewport.addEventListener(
            'touchend',
            event => {
                if (!swipe || mode !== 'present') {
                    swipe = null;
                    return;
                }
                const touch = event.changedTouches[0];
                const dx = touch.clientX - swipe.x;
                const dy = touch.clientY - swipe.y;
                const quick = event.timeStamp - swipe.time < SWIPE.time;
                swipe = null;
                if (quick && Math.abs(dx) >= SWIPE.distance && Math.abs(dx) > SWIPE.ratio * Math.abs(dy)) {
                    if (dx < 0) {
                        next();
                    } else {
                        prev();
                    }
                }
            },
            { passive: true },
        );
        viewport.addEventListener('touchcancel', () => (swipe = null), { passive: true });

        let hudTimer;
        let hudReadyTimer;
        document.addEventListener('mousemove', event => {
            wakeCursor();
            if (body.classList.contains('is-bar-hidden')) {
                if (isShake(event)) {
                    peekBar();
                } else if (body.classList.contains('is-bar-peek')) {
                    schedulePeekEnd(); // пока курсор в движении — панель не исчезает
                }
            }
            if (!body.classList.contains('is-hud')) {
                body.classList.add('is-hud');
                // На касании тап сначала присылает mousemove, потом click — по той же точке.
                // Кнопки панели оживают с задержкой (is-hud-ready, deck.css), иначе тап,
                // который панель показал, тут же нажал бы кнопку под пальцем.
                clearTimeout(hudReadyTimer);
                hudReadyTimer = setTimeout(() => body.classList.add('is-hud-ready'), 350);
            }
            clearTimeout(hudTimer);
            // после тапа панели нужно чуть дольше: палец ещё только тянется к кнопке
            hudTimer = setTimeout(() => {
                clearTimeout(hudReadyTimer);
                body.classList.remove('is-hud', 'is-hud-ready');
            }, touchOnly() ? 4000 : 2200);
        });

        addEventListener('hashchange', () => {
            const index = fromHash();
            if (index !== -1 && index !== current) {
                go(slides[index].dataset.id);
            }
        });

        new ResizeObserver(fit).observe(viewport);

        /// Старт

        api = { register, go, next, prev, setMode };
        for (const [id, setup] of pending.splice(0)) {
            register(id, setup);
        }

        const initial = fromHash();
        current = initial === -1 ? 0 : initial;

        if (SHOT) {
            body.dataset.shot = '';
            const step = params.has('step') ? Number(params.get('step')) : Infinity;
            setMode('present');
            show(current, step);
            return;
        }

        // Без мыши спрятанную панель не вернуть (ни H, ни встряхивания) — на касании не прячем.
        setBarHidden(storage.get(BAR_KEY) === 'hidden' && !touchOnly(), { announce: false });

        const phoneFeed = PUBLIC && matchMedia(PHONE_PORTRAIT).matches;
        const saved =
            params.get('mode') || (phoneFeed ? 'overview' : storage.get('ds-lecture-2026:mode'));
        setMode(MODES.includes(saved) ? saved : MODES[0], { scroll: initial !== -1 });
        if (touchOnly()) {
            sayLevel(levelNow()); // с пальцем клавиши не помогут — сразу подсказываем жесты
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        queueMicrotask(start);
    }
})();
