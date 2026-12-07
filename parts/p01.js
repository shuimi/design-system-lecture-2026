/* p01 · 01-01 … 01-23 — анимации и интерактив. Классический скрипт: всё внутри IIFE. */
(() => {
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    const lerp = (a, b, t) => a + (b - a) * t;

    /// 01-01 · «сингулярность»: хаос падает в ядро, ядро выпускает порядок
    //
    // Пока обложка на экране (статичный кадр ?shot и reduced motion = макет):
    //  - галактика: наклонный звёздный диск в плоскости орбит, два спиральных рукава (волна плотности:
    //    звёзды летят каждая со своей скоростью, а яркий узор рукавов вращается целиком и не закручивается);
    //  - пакеты летят по своим орбитам (внутренние быстрее), на дальней половине мельче и тусклее,
    //    проходят за ядром и «ныряют» под текст заголовка и авторов;
    //  - осколки по пути к ядру успокаиваются: перестают кувыркаться, ложатся по потоку, скругляются
    //    и зеленеют; у ядра их затягивает по спирали со следом — и они исчезают со вспышкой;
    //  - каждые несколько поглощённых осколков ядро пускает волну «релиза»: по плоскости бежит кольцо,
    //    орбиты вздрагивают, пакеты по очереди подсвечиваются — «получили новую версию»;
    //  - изредка «chaotic-evil» в заголовке сбоит глитчем.

    Deck.slide('01-01', (slide, ctx) => {
        if (ctx.shot || ctx.reducedMotion) {
            return;
        }
        const W = 1920;
        const H = 1080;
        const TAU = Math.PI * 2;
        const ORDER = 'rgb(151, 196, 89)'; // #97c459 — зелёный ядра
        const smooth = value => {
            const k = clamp(value, 0, 1);
            return k * k * (3 - 2 * k);
        };
        const read = (el, name) => parseFloat(el.style.getPropertyValue(name));

        /// Плоскость орбит из макета: центр ядра, наклон группы rotate(-16), сплющенность ry/rx

        const CX = 1600;
        const CY = 660;
        const TILT = (-16 * Math.PI) / 180;
        const COS = Math.cos(TILT);
        const SIN = Math.sin(TILT);
        const FLAT = 216.6 / 639;
        // r — радиус орбиты (её rx), phi убывает — движение против часовой; sin(phi) > 0 — ближняя половина
        const toPlane = (x, y) => {
            const dx = x - CX;
            const dy = y - CY;
            const u = dx * COS + dy * SIN;
            const w = (-dx * SIN + dy * COS) / FLAT;
            return { r: Math.hypot(u, w), phi: Math.atan2(w, u) };
        };
        const toScreen = (r, phi) => {
            const u = r * Math.cos(phi);
            const v = r * Math.sin(phi) * FLAT;
            return { x: CX + u * COS - v * SIN, y: CY + u * SIN + v * COS };
        };

        const GALAXY = {
            count: 2400,
            inner: 72,
            outer: 860,
            pitch: 0.42, // наклон рукавов: меньше — туже закручены
            pattern: 0.035, // скорость узора рукавов, рад/с
            intro: 2600, // «сборка» галактики после входа, мс
        };
        const ORBIT = { period: 120, at: 300, power: 1.3, min: 65, max: 600 }; // период орбиты пакета, с
        const WAVE = { every: 6, gap: 6000, speed: 240, from: 64, to: 920, width: 70, push: 0.025 };
        const FALL = { capture: 230, swallow: 16, spin: 0.25, maxSpin: 9, trail: 14 };

        const cover = slide.querySelector('.p01-cover');
        const core = slide.querySelector('.p01-cover__core');
        const plane = slide.querySelector('.p01-cover__orbits g');
        const orbits = [...plane.querySelectorAll('ellipse')].map(el => ({
            el,
            rx: Number(el.getAttribute('rx')),
            ry: Number(el.getAttribute('ry')),
        }));

        /// Небо: галактика, звёзды фона, сияние ядра, следы осколков

        const sky = document.createElement('canvas');
        sky.className = 'p01-cover__sky';
        sky.width = W;
        sky.height = H;
        cover.prepend(sky);
        const g = sky.getContext('2d');

        const TONES = ['#ecebe7', '#97c459', '#ff5c9d'];
        const stars = Array.from({ length: GALAXY.count }, () => {
            const r = GALAXY.inner + (GALAXY.outer - GALAXY.inner) * Math.random() ** 1.5;
            const k = (r - GALAXY.inner) / (GALAXY.outer - GALAXY.inner);
            const roll = Math.random();
            return {
                r,
                phi: Math.random() * TAU,
                // ω ~ 1/r: у ядра — быстрый водоворот, на краю — едва ползёт
                omega: 0.3 * (r / 150) ** -1.1,
                arm: Math.log(r / GALAXY.inner) / GALAXY.pitch,
                size: 0.9 + Math.random() ** 3 * 2,
                // у ядра больше зелёных, на краю изредка — розовые искры хаоса
                tone: k > 0.4 && roll < 0.04 ? 2 : roll < (1 - k) ** 2 * 0.8 ? 1 : 0,
                twinkle: Math.random() * TAU,
                fade: smooth((r - GALAXY.inner) / 70) * (1 - smooth((r - 480) / (GALAXY.outer - 480))),
            };
        }).sort((a, b) => a.tone - b.tone);
        // россыпь неподвижных звёзд, гуще справа — у галактики
        const dust = Array.from({ length: 150 }, () => ({
            x: W * Math.random() ** 0.55,
            y: H * Math.random(),
            size: 0.8 + Math.random() * 0.9,
            alpha: 0.05 + Math.random() ** 2 * 0.22,
            twinkle: Math.random() * TAU,
            rate: 0.4 + Math.random() * 1.2,
        }));
        const glow = g.createRadialGradient(CX, CY, 48, CX, CY, 210);
        glow.addColorStop(0, 'rgba(151, 196, 89, 0.5)');
        glow.addColorStop(0.3, 'rgba(151, 196, 89, 0.16)');
        glow.addColorStop(1, 'rgba(151, 196, 89, 0)');

        // Туманность рукавов: рисуем один раз в плоскости орбит (вид сверху), дальше только поворачиваем.
        // Рукав — цепочка мягких пятен с шагом меньше их радиуса: складываясь, они дают ровную полосу.
        const NEBULA = 0.5; // текстура в половинном разрешении — всё равно размыта
        const nebula = document.createElement('canvas');
        nebula.width = nebula.height = Math.ceil(GALAXY.outer * 2 * NEBULA);
        {
            const blob = rgb => {
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = 64;
                const b = canvas.getContext('2d');
                const gradient = b.createRadialGradient(32, 32, 0, 32, 32, 32);
                gradient.addColorStop(0, `rgba(${rgb}, 1)`);
                gradient.addColorStop(0.4, `rgba(${rgb}, 0.45)`);
                gradient.addColorStop(1, `rgba(${rgb}, 0)`);
                b.fillStyle = gradient;
                b.fillRect(0, 0, 64, 64);
                return canvas;
            };
            const green = blob('151, 196, 89');
            const warm = blob('236, 235, 231');
            const n = nebula.getContext('2d');
            const mid = nebula.width / 2;
            n.translate(mid, mid);
            n.scale(NEBULA, NEBULA);
            n.globalCompositeOperation = 'lighter';
            for (const arm of [0, Math.PI]) {
                for (let r = 80; r < GALAXY.outer - 40; ) {
                    const k = (r - 80) / (GALAXY.outer - 120);
                    const phi = Math.log(r / GALAXY.inner) / GALAXY.pitch + arm;
                    const size = 30 + r * 0.16; // радиус пятна: рукав к краю шире
                    const fade = smooth(k * 5) * (1 - smooth((k - 0.35) / 0.65)) * 0.04;
                    const x = r * Math.cos(phi);
                    const y = r * Math.sin(phi);
                    n.globalAlpha = fade * (1 - k);
                    n.drawImage(green, x - size, y - size, size * 2, size * 2);
                    n.globalAlpha = fade * k;
                    n.drawImage(warm, x - size, y - size, size * 2, size * 2);
                    // шаг по дуге спирали ~ треть радиуса пятна
                    r += (size / 3) * GALAXY.pitch;
                }
            }
        }
        const drawNebula = (t, intro, swirl) => {
            g.save();
            g.globalAlpha = intro;
            g.translate(CX, CY);
            g.rotate(TILT);
            g.scale(1, FLAT);
            g.rotate(-GALAXY.pattern * t + swirl);
            g.drawImage(nebula, -GALAXY.outer, -GALAXY.outer, GALAXY.outer * 2, GALAXY.outer * 2);
            g.restore();
        };

        const drawSky = (t, intro) => {
            g.clearRect(0, 0, W, H);

            g.fillStyle = TONES[0];
            for (const star of dust) {
                g.globalAlpha = star.alpha * intro * (0.6 + 0.4 * Math.sin(t * star.rate + star.twinkle));
                g.fillRect(star.x, star.y, star.size, star.size);
            }

            // при входе диск «собирается»: звёзды стягиваются и докручиваются на место
            const spread = 1 + 0.7 * (1 - intro);
            const swirl = 1.4 * (1 - intro);
            const pattern = GALAXY.pattern * t;
            drawNebula(t, intro, swirl);
            let tone = -1;
            for (const star of stars) {
                if (star.tone !== tone) {
                    tone = star.tone;
                    g.fillStyle = TONES[tone];
                }
                const phi = star.phi - star.omega * t + swirl;
                const wave = (1 + Math.cos(2 * (phi - star.arm + pattern))) / 2;
                const depth = (1 + Math.sin(phi)) / 2;
                g.globalAlpha =
                    (0.035 + 0.65 * wave ** 3) *
                    star.fade *
                    (0.65 + 0.35 * depth) *
                    (0.75 + 0.25 * Math.sin(t * 1.7 + star.twinkle)) *
                    intro;
                const { x, y } = toScreen(star.r * spread, phi);
                const size = star.size * (0.85 + 0.3 * depth);
                g.fillRect(x - size / 2, y - size / 2, size, size);
            }

            g.globalAlpha = (0.22 + 0.78 * flash) * intro;
            g.fillStyle = glow;
            g.fillRect(CX - 210, CY - 210, 420, 420);
            g.globalAlpha = 1;
        };

        /// Пакеты на орбитах

        const pills = [...slide.querySelectorAll('.p01-pkg')].map(el => ({
            el,
            x: read(el, '--x'),
            y: read(el, '--y'),
            base: el.closest('.p01-cover__pkgs--far') ? 0.55 : 1, // в движении прозрачность — у каждого своя
        }));
        const period = r => clamp(ORBIT.period * (r / ORBIT.at) ** ORBIT.power, ORBIT.min, ORBIT.max);
        const depthScale = depth => 1 + 0.06 * depth;
        const depthAlpha = depth => 0.7 + 0.15 * (depth + 1);
        // порядок по глубине: дальняя половина орбит — 11…19, ядро — 20, ближняя — 21…29 (текст — 40)
        const depthZ = depth => String(depth > 0 ? 21 + Math.round(depth * 8) : 11 + Math.round((depth + 1) * 8));

        // текст, под который пакеты «ныряют»: строки заголовка, черта и подписи авторов (в px холста)
        let blockers = [];
        const measureBlockers = () => {
            const box = slide.getBoundingClientRect();
            const k = box.width / W;
            const range = document.createRange();
            blockers = [...slide.querySelectorAll('.p01-cover__title > *, .p01-authors .divider, .p01-authors__row p')].map(el => {
                range.selectNodeContents(el);
                const rect = el.childNodes.length ? range.getBoundingClientRect() : el.getBoundingClientRect();
                return {
                    x0: (rect.left - box.left) / k,
                    y0: (rect.top - box.top) / k,
                    x1: (rect.right - box.left) / k,
                    y1: (rect.bottom - box.top) / k,
                };
            });
            for (const pill of pills) {
                pill.occ0 = occlusion(pill.cx, pill.cy, pill);
            }
        };
        const occlusion = (x, y, pill) => {
            let hidden = 0;
            for (const rect of blockers) {
                const dx = Math.max(rect.x0 - x - pill.hw, 0, x - rect.x1 - pill.hw);
                const dy = Math.max(rect.y0 - y - pill.hh, 0, y - rect.y1 - pill.hh);
                hidden = Math.max(hidden, 1 - smooth(Math.hypot(dx, dy) / 40));
            }
            return 1 - 0.82 * hidden;
        };

        /// Осколки хаоса

        const END = 1530; // край «горизонта событий» (ядро — 1600, 660; радиус 64)
        // ось потока: по ней осколки из макета летят к центру (x → y)
        const AXIS = [
            [-80, 800],
            [0, 794],
            [250, 784],
            [450, 762],
            [600, 738],
            [750, 716],
            [900, 702],
            [1100, 689],
            [1300, 667],
            [1450, 658],
            [1600, 660],
        ];
        const axisY = x => {
            for (let i = 1; i < AXIS.length; i += 1) {
                const [x1, y1] = AXIS[i];
                if (x <= x1) {
                    const [x0, y0] = AXIS[i - 1];
                    return lerp(y0, y1, clamp((x - x0) / (x1 - x0), 0, 1));
                }
            }
            return AXIS[AXIS.length - 1][1];
        };
        const axisAngle = x => (Math.atan2(axisY(x + 6) - axisY(x - 6), 12) * 180) / Math.PI;
        // px/с: почти постоянная скорость держит плотность потока как в макете, у центра — чуть быстрее
        const speed = x => 24 + 18 * clamp(x / END, 0, 1) ** 2;
        const size = x => lerp(1, 0.4, clamp(x / END, 0, 1) ** 1.4);
        const alpha = x => lerp(0.32, 0.83, clamp(x / END, 0, 1));
        // кратчайший поворот для прямоугольника (симметричен через 180°)
        const turn = (from, to) => ((((to - from) % 180) + 270) % 180) - 90;

        const shards = [...slide.querySelectorAll('.p01-cover__shards i')].map((el, index) => {
            const w = read(el, '--w');
            const h = read(el, '--h');
            return {
                el,
                cx: read(el, '--x') + w / 2,
                cy: read(el, '--y') + h / 2,
                rot: read(el, '--r'),
                op: read(el, '--o'),
                // скорость вращения: детерминированный «разброс» по индексу
                spin: ((index * 37) % 23) - 11,
                index,
                trail: [],
            };
        });

        const resetShard = shard => {
            Object.assign(shard, {
                mode: 'flow',
                x: shard.cx,
                x0: shard.cx,
                off0: shard.cy - axisY(shard.cx),
                s0: size(shard.cx),
                a0: alpha(shard.cx),
                angle: shard.rot,
                lap: 0,
                order: -1,
                z: '',
            });
            shard.trail.length = 0;
            shard.el.style.transform = '';
            shard.el.style.opacity = '';
            shard.el.style.zIndex = '';
            shard.el.style.removeProperty('--g');
        };

        const setOrder = (shard, order) => {
            const value = Math.round(order * 50) / 50;
            if (value !== shard.order) {
                shard.order = value;
                shard.el.style.setProperty('--g', value);
            }
        };
        const setZ = (shard, z) => {
            if (z !== shard.z) {
                shard.z = z;
                shard.el.style.zIndex = z;
            }
        };

        const respawn = shard => {
            // осколок провалился в ядро — возвращаем его на левый край, вразнобой
            shard.lap += 1;
            shard.mode = 'flow';
            shard.x = -40 - ((shard.index * 137) % 560);
            shard.x0 = shard.x;
            shard.off0 = (((shard.cx * 7) % 90) - 45) * 0.9;
            shard.trail.length = 0;
            setZ(shard, '');
        };

        const flow = (shard, step) => {
            const { x } = shard;
            // порядок: с середины пути осколок перестаёт кувыркаться, ложится по потоку, скругляется, зеленеет
            const from = shard.lap ? 600 : shard.x0;
            const order = smooth((x - from) / Math.max(120, 1420 - from));
            shard.angle += shard.spin * (1 + 1.5 * clamp(x / END, 0, 1)) * (1 - order) * step;
            const angle = shard.angle + turn(shard.angle, axisAngle(x)) * order;
            shard.x += speed(x) * step;

            const squeeze = clamp((END + 40 - x) / (END + 40 - shard.x0), 0, 1);
            const y = axisY(x) + shard.off0 * squeeze;
            const scale = size(x) / shard.s0;
            const fadeIn = shard.lap ? clamp((x + 60) / 90, 0, 1) : 1;
            const opacity = Math.min(1, ((shard.op * alpha(x)) / shard.a0) * fadeIn * (1 + 0.25 * order));
            shard.el.style.transform = `translate(${(x - shard.cx).toFixed(2)}px, ${(y - shard.cy).toFixed(2)}px) rotate(${angle.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
            shard.el.style.opacity = opacity.toFixed(3);
            setOrder(shard, order);

            const { r, phi } = toPlane(x, y);
            if ((r < FALL.capture && x < CX) || x > END) {
                // захват: дальше — спираль в плоскости орбит (момент импульса сохраняется: ближе — быстрее)
                Object.assign(shard, {
                    mode: 'fall',
                    r,
                    phi,
                    r0: r,
                    fell: 0,
                    vr: speed(x) * 1.25,
                    scale0: scale,
                    op0: opacity,
                    px: x,
                    py: y,
                    angle,
                });
            }
        };

        const fall = (shard, step, time) => {
            shard.fell += step;
            const spin = Math.min(FALL.maxSpin, (FALL.spin * smooth(shard.fell / 0.8) * shard.r0 ** 2) / shard.r ** 2);
            shard.phi -= spin * step;
            shard.r -= shard.vr * Math.sqrt(shard.r0 / Math.max(shard.r, 1)) * step;
            if (shard.r <= FALL.swallow) {
                swallow(time);
                respawn(shard);
                return;
            }
            const { x, y } = toScreen(shard.r, shard.phi);
            const depth = Math.sin(shard.phi);
            const left = (shard.r - FALL.swallow) / (shard.r0 - FALL.swallow);
            const scale = shard.scale0 * (0.3 + 0.7 * left) * (1 + 0.15 * depth);
            const opacity = shard.op0 * smooth((shard.r - FALL.swallow) / 26) * (0.8 + 0.2 * depth);
            // ложится по касательной к своей спирали
            const dx = x - shard.px;
            const dy = y - shard.py;
            if (dx * dx + dy * dy > 0.01) {
                shard.angle = shard.angle + turn(shard.angle, (Math.atan2(dy, dx) * 180) / Math.PI) * Math.min(1, step * 8);
            }
            shard.px = x;
            shard.py = y;
            shard.el.style.transform = `translate(${(x - shard.cx).toFixed(2)}px, ${(y - shard.cy).toFixed(2)}px) rotate(${shard.angle.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
            shard.el.style.opacity = opacity.toFixed(3);
            setOrder(shard, 1);
            setZ(shard, depthZ(depth)); // ближняя половина витка — перед ядром

            shard.trail.push(x, y);
            if (shard.trail.length > FALL.trail * 2) {
                shard.trail.splice(0, 2);
            }
        };

        const drawTrails = () => {
            g.lineCap = 'round';
            g.strokeStyle = ORDER;
            for (const shard of shards) {
                const { trail } = shard;
                if (shard.mode !== 'fall' || trail.length < 4) {
                    continue;
                }
                const count = trail.length / 2;
                for (let i = 1; i < count; i += 1) {
                    const k = i / count;
                    g.globalAlpha = 0.45 * k * k * shard.op0;
                    g.lineWidth = 0.6 + 2.2 * k;
                    g.beginPath();
                    g.moveTo(trail[i * 2 - 2], trail[i * 2 - 1]);
                    g.lineTo(trail[i * 2], trail[i * 2 + 1]);
                    g.stroke();
                }
            }
            g.globalAlpha = 1;
        };

        /// Ядро: вспышки и волны «релиза»

        let flash = 0;
        let mass = 0;
        let lastWave = 0;
        let rippling = false;
        const waves = [];

        const emitWave = time => {
            const make = (width, opacity) => {
                const el = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
                el.setAttribute('cx', CX);
                el.setAttribute('cy', CY);
                el.setAttribute('fill', 'none');
                el.setAttribute('stroke', ORDER);
                el.setAttribute('stroke-width', width);
                el.dataset.opacity = opacity;
                plane.append(el);
                return el;
            };
            waves.push({ start: time, R: WAVE.from, els: [make(16, 0.08), make(2, 0.6)] });
            lastWave = time;
            flash = 1;
        };

        const swallow = time => {
            flash = Math.min(1, flash + 0.35);
            mass += 1;
            if (mass >= WAVE.every && time - lastWave > WAVE.gap) {
                mass = 0;
                emitWave(time);
            }
        };

        const hit = r => {
            let value = 0;
            for (const wave of waves) {
                const fade = 1 - (0.6 * (wave.R - WAVE.from)) / (WAVE.to - WAVE.from);
                value = Math.max(value, fade * Math.exp(-(((r - wave.R) / WAVE.width) ** 2)));
            }
            return value;
        };

        const updateWaves = time => {
            for (let i = waves.length - 1; i >= 0; i -= 1) {
                const wave = waves[i];
                wave.R = WAVE.from + (WAVE.speed * (time - wave.start)) / 1000;
                if (wave.R > WAVE.to) {
                    wave.els.forEach(el => el.remove());
                    waves.splice(i, 1);
                    continue;
                }
                const k = (wave.R - WAVE.from) / (WAVE.to - WAVE.from);
                const strength = (1 - k) ** 1.4 * smooth((wave.R - WAVE.from) / 50);
                for (const el of wave.els) {
                    el.setAttribute('rx', wave.R.toFixed(1));
                    el.setAttribute('ry', (wave.R * FLAT).toFixed(1));
                    el.setAttribute('stroke-opacity', (strength * el.dataset.opacity).toFixed(3));
                }
            }
            // орбиты вздрагивают, когда через них проходит кольцо (без волн атрибуты не трогаем)
            if (!waves.length && !rippling) {
                return;
            }
            rippling = waves.length > 0;
            for (const orbit of orbits) {
                const s = 1 + 0.012 * hit(orbit.rx);
                orbit.el.setAttribute('rx', (orbit.rx * s).toFixed(2));
                orbit.el.setAttribute('ry', (orbit.ry * s).toFixed(2));
            }
        };

        /// Глитч заголовка: хаос иногда прорывается

        const chaosLine = slide.querySelector('.p01-cover__title > :first-child');
        chaosLine.dataset.text = chaosLine.textContent.trim();
        let nextGlitch = 0;
        let glitchUntil = 0;

        /// Жизненный цикл

        let enteredAt = 0;
        let clock = 0;
        let measured = false;

        ctx.onEnter(() => {
            enteredAt = performance.now();
            clock = 0;
            flash = 0;
            mass = 0;
            lastWave = enteredAt;
            measured = false;
            blockers = [];
            nextGlitch = enteredAt + 4500;
            glitchUntil = 0;
            for (const pill of pills) {
                pill.hw = pill.el.offsetWidth / 2;
                pill.hh = pill.el.offsetHeight / 2;
                pill.cx = pill.x + pill.hw;
                pill.cy = pill.y + pill.hh;
                const { r, phi } = toPlane(pill.cx, pill.cy);
                pill.r = r;
                pill.phi0 = phi;
                pill.d0 = Math.sin(phi);
                pill.omega = TAU / period(r);
                pill.occ0 = 1;
                pill.z = '';
                pill.glows = false;
            }
            shards.forEach(resetShard);
            slide.classList.add('p01-live');
            chaosLine.classList.add('p01-glitch');

            return () => {
                slide.classList.remove('p01-live');
                chaosLine.classList.remove('p01-glitch', 'is-glitch');
                for (const pill of pills) {
                    pill.el.style.transform = '';
                    pill.el.style.opacity = '';
                    pill.el.style.zIndex = '';
                    pill.el.style.removeProperty('--hit');
                }
                shards.forEach(resetShard);
                for (const wave of waves.splice(0)) {
                    wave.els.forEach(el => el.remove());
                }
                for (const orbit of orbits) {
                    orbit.el.setAttribute('rx', orbit.rx);
                    orbit.el.setAttribute('ry', orbit.ry);
                }
                rippling = false;
                core.style.removeProperty('--flash');
                g.clearRect(0, 0, W, H);
            };
        });

        ctx.loop((time, dt) => {
            const step = dt / 1000;
            clock += step;
            const t = clock;
            const intro = smooth((time - enteredAt) / GALAXY.intro);
            flash *= Math.exp(-step / 0.45);

            if (!measured && time - enteredAt > 1600) {
                // заголовок уже доехал — меряем строки, под которые ныряют пакеты
                measured = true;
                measureBlockers();
            }

            updateWaves(time);
            drawSky(t, intro);

            for (const pill of pills) {
                const phi = pill.phi0 - pill.omega * t;
                pill.lit = hit(pill.r);
                const { x, y } = toScreen(pill.r * (1 + WAVE.push * pill.lit), phi);
                pill.px = x;
                pill.py = y;
                pill.depth = Math.sin(phi);
                pill.scale = depthScale(pill.depth) / depthScale(pill.d0);
                pill.alpha =
                    ((pill.base * depthAlpha(pill.depth)) / depthAlpha(pill.d0)) * (occlusion(x, y, pill) / pill.occ0);
            }
            // пакеты на соседних орбитах в проекции наезжают друг на друга — задний притухает
            for (let i = 0; i < pills.length; i += 1) {
                for (let j = i + 1; j < pills.length; j += 1) {
                    const a = pills[i];
                    const b = pills[j];
                    const ox = a.hw * a.scale + b.hw * b.scale - Math.abs(a.px - b.px);
                    const oy = a.hh * a.scale + b.hh * b.scale - Math.abs(a.py - b.py);
                    if (ox > 0 && oy > 0) {
                        const back = a.depth < b.depth ? a : b;
                        const cover = Math.min(1, (ox * oy) / (4 * back.hw * back.hh * back.scale ** 2));
                        back.alpha *= 1 - 0.6 * smooth(cover * 3);
                    }
                }
            }
            for (const pill of pills) {
                pill.el.style.transform = `translate(${(pill.px - pill.cx).toFixed(2)}px, ${(pill.py - pill.cy).toFixed(2)}px) scale(${pill.scale.toFixed(4)})`;
                pill.el.style.opacity = Math.min(1, pill.alpha).toFixed(3);
                const z = depthZ(pill.depth);
                if (z !== pill.z) {
                    pill.z = z;
                    pill.el.style.zIndex = z;
                }
                if (pill.lit > 0.01 || pill.glows) {
                    pill.glows = pill.lit > 0.01;
                    pill.el.style.setProperty('--hit', pill.glows ? pill.lit.toFixed(3) : '0');
                }
            }

            for (const shard of shards) {
                if (shard.mode === 'flow') {
                    flow(shard, step);
                } else {
                    fall(shard, step, time);
                }
            }
            drawTrails();
            core.style.setProperty('--flash', flash.toFixed(3));

            if (time > nextGlitch) {
                chaosLine.classList.add('is-glitch');
                glitchUntil = time + 420;
                nextGlitch = time + 7000 + Math.random() * 8000;
            }
            if (glitchUntil && time > glitchUntil) {
                chaosLine.classList.remove('is-glitch');
                glitchUntil = 0;
            }
        });
    });

    /// 01-18 · дерево компонентов ↔ схема страницы

    Deck.slide('01-18', (slide, ctx) => {
        const LINE = 44;
        const TOP = 382;
        // строки дерева, которые занимает узел: [первая, последняя]
        const RANGES = {
            page: [0, 12],
            header: [1, 1],
            search: [2, 7],
            dest1: [3, 3],
            dest2: [4, 4],
            date: [5, 5],
            button: [6, 6],
            offer1: [8, 8],
            offer2: [9, 9],
            offer3: [10, 10],
            footer: [11, 11],
        };
        const lines = [...slide.querySelectorAll('.p01-tree__line')];
        const nodes = [...slide.querySelectorAll('[data-node]')];
        const bar = slide.querySelector('.p01-tree__bar');

        const pick = name => {
            const [first, last] = RANGES[name] ?? RANGES.search;
            lines.forEach((line, index) => line.classList.toggle('is-on', index >= first && index <= last));
            nodes.forEach(node => node.classList.toggle('is-picked', node.dataset.node === name));
            bar.style.top = `${TOP + first * LINE + 8}px`;
            bar.style.height = `${(last - first + 1) * LINE - 16}px`;
        };

        for (const line of lines) {
            const choose = () => pick(line.dataset.pick);
            line.addEventListener('pointerenter', choose);
            line.addEventListener('focus', choose);
            line.addEventListener('click', choose);
        }
        slide.querySelector('.p01-page').addEventListener('pointerover', event => {
            const node = event.target.closest('[data-node]');
            if (node) {
                pick(node.dataset.node);
            }
        });

        ctx.onEnter(() => pick('search'));
    });

    /// 01-19 · живые образцы @s7/ui

    Deck.slide('01-19', slide => {
        // Button умеет только менять цвет и обрабатывать клик — клик и меняет цвет (палитра @s7/styles)
        const COLORS = ['#82ac40', '#5686e6', '#7e57c2', '#00a4ba', '#d97757', '#f04f51'];
        let color = 0;

        const setOn = (el, on) => {
            el.classList.toggle('is-on', on);
            for (const attr of ['aria-pressed', 'aria-checked', 'aria-selected']) {
                if (el.hasAttribute(attr)) {
                    el.setAttribute(attr, String(on));
                }
            }
        };

        const counter = slide.querySelector('.p01-kit__counter output');
        const dec = slide.querySelector('[data-kit="dec"]');
        const setCount = value => {
            const next = clamp(value, 0, 9);
            counter.textContent = String(next);
            dec.disabled = next === 0;
        };

        const tabsMark = slide.querySelector('.p01-kit__tabs i');

        slide.querySelector('.p01-kit').addEventListener('click', event => {
            const el = event.target.closest('[data-kit]');
            if (!el) {
                return;
            }
            const kind = el.dataset.kit;
            if (kind === 'button') {
                color = (color + 1) % COLORS.length;
                el.style.setProperty('--kit-color', COLORS[color]);
            } else if (kind === 'chip' || kind === 'toggle') {
                setOn(el, !el.classList.contains('is-on'));
            } else if (kind === 'radio' || kind === 'segment' || kind === 'tab') {
                const group = [...el.parentElement.querySelectorAll(`[data-kit="${kind}"]`)];
                group.forEach(item => setOn(item, item === el));
                if (kind === 'segment') {
                    el.parentElement.classList.toggle('is-second', group.indexOf(el) === 1);
                }
                if (kind === 'tab') {
                    tabsMark.style.left = `${el.offsetLeft}px`;
                    tabsMark.style.width = `${el.offsetWidth}px`;
                }
            } else if (kind === 'dec' || kind === 'inc') {
                setCount(Number(counter.textContent) + (kind === 'inc' ? 1 : -1));
            }
        });

        // Slider: тянем мышью/пальцем (стрелки не перехватываем — они листают слайды)
        const slider = slide.querySelector('.p01-kit__slider');
        const setValue = event => {
            const rect = slider.getBoundingClientRect();
            const value = clamp((event.clientX - rect.left) / rect.width, 0, 1);
            slider.style.setProperty('--v', value.toFixed(3));
            slider.setAttribute('aria-valuenow', String(Math.round(value * 100)));
        };
        slider.addEventListener('pointerdown', event => {
            slider.setPointerCapture(event.pointerId);
            setValue(event);
        });
        slider.addEventListener('pointermove', event => {
            if (slider.hasPointerCapture(event.pointerId)) {
                setValue(event);
            }
        });
    });

    /// 01-21 · строка ответа CMS ↔ блок витрины; вариант code=default_webapp

    Deck.slide('01-21', (slide, ctx) => {
        const parts = [...slide.querySelectorAll('[data-block]')];
        const code = slide.querySelector('.p01-cms__code');
        const variant = slide.querySelector('.p01-cms__variant');

        const heat = name => {
            for (const part of parts) {
                part.classList.toggle('is-hot', part.dataset.block === name);
            }
        };

        for (const part of parts) {
            if (part.closest('.p01-cms__links')) {
                continue;
            }
            part.addEventListener('pointerenter', () => heat(part.dataset.block));
            part.addEventListener('pointerleave', () => heat(null));
            part.addEventListener('focus', () => heat(part.dataset.block));
            part.addEventListener('blur', () => heat(null));
        }

        const setWebapp = on => {
            slide.classList.toggle('p01-cms--webapp', on);
            variant.setAttribute('aria-pressed', String(on));
            code.textContent = on ? 'default_webapp' : 'default';
        };
        variant.addEventListener('click', () => setWebapp(!slide.classList.contains('p01-cms--webapp')));

        ctx.onEnter(() => {
            setWebapp(false);
            heat(null);
        });
    });

    /// 01-22 · подсветка колонки-слоя

    Deck.slide('01-22', (slide, ctx) => {
        const PITCH = 248;
        const glow = slide.querySelector('.p01-matrix__glow');
        const heads = [...slide.querySelectorAll('.p01-matrix__head')];

        const pick = col => {
            glow.style.translate = `${col * PITCH}px 0`;
            heads.forEach((head, index) => {
                head.classList.toggle('is-on', index === col);
                head.setAttribute('aria-pressed', String(index === col));
            });
        };

        heads.forEach((head, index) => {
            head.addEventListener('click', () => pick(index));
            head.addEventListener('pointerenter', () => pick(index));
            head.addEventListener('focus', () => pick(index));
        });

        ctx.onEnter(() => pick(0));
    });

    /// 01-23 · пара base → preset подсвечивается при наведении

    Deck.slide('01-23', slide => {
        const parts = [...slide.querySelectorAll('[data-pair]')];
        const heat = pair => {
            for (const part of parts) {
                part.classList.toggle('is-hot', part.dataset.pair === pair);
            }
        };
        for (const part of parts) {
            part.addEventListener('pointerenter', () => heat(part.dataset.pair));
            part.addEventListener('pointerleave', () => heat(null));
        }
    });
})();
