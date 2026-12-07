/*
 * «Подводная съёмка» на титулах разделов (.slide--chapter: 02-01 … 08-01).
 *
 * Пока слайд на экране, поверх неподвижного кадра из Figma оживают слои:
 *  1. рефракция — SVG-фильтр на фоне: два бесшовных шума (feTurbulence + stitchTiles → feTile)
 *     плывут в разные стороны (feOffset), их сумма через feDisplacementMap колышет картинку —
 *     картинка не «едет», а медленно «кипит», как сквозь толщу воды;
 *  2. камера — фон еле заметно дрейфует, покачивается и «дышит» масштабом, как в руках оператора;
 *  3. каустика — световая сетка от поверхности (свой фильтр, overlay поверх фона), сама колышется;
 *  4. взвесь — частицы на <canvas>, плывут по течению с параллаксом;
 *  5. лучи — мягкие полосы света сверху (CSS, .chapter__rays).
 *
 * Глубина: титулы идут от дна к поверхности (уровень -1 … 5), поэтому света — каустики и лучей —
 * с каждым разделом больше (--light от 0.15 до 1 по порядку титулов).
 * Над ватерлинией (data-waterline="570" на слайде, px холста) фон не искажается, каустики и
 * взвеси нет. В снимке ?shot и при prefers-reduced-motion эффект не включается: кадр = макет.
 * Классический скрипт, подключается после deck/deck.js.
 */
(() => {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const W = 1920;
    const H = 1080;
    const TILE = 512; // бесшовная плитка шума, px
    const PAD = 64; // запас области фильтра под смещение

    // Рефракция: два слоя шума и их скорости, px/с.
    const WARP = {
        scale: 30, // сила смещения, px (±15)
        layers: [
            { frequency: '0.0026 0.0042', seed: 3, vx: 22, vy: 9 },
            { frequency: '0.0038 0.0024', seed: 8, vx: -16, vy: 14 },
        ],
    };
    // Каустика: сетка линий и медленный шум, который её колышет.
    const CAUSTICS = {
        frequency: '0.0062 0.0047', // крупные ячейки, как у глубинных бликов
        speed: [14, 10],
        wobbleFrequency: '0.004 0.004',
        wobbleSpeed: [-11, 7],
        wobbleScale: 60,
    };
    const SNOW = { count: 120 };
    const RAMP_MS = 1800; // плавный разгон после входа, чтобы первый кадр совпадал с макетом

    const wrap = value => ((value % TILE) + TILE) % TILE;

    // Плитка шума, размноженная на всю область, со сдвигом — общий кусок обоих фильтров.
    const noise = (name, { type = 'fractalNoise', frequency, seed, octaves = 2 }) => `
        <feTurbulence type="${type}" baseFrequency="${frequency}" numOctaves="${octaves}" seed="${seed}"
                      stitchTiles="stitch" x="0" y="0" width="${TILE}" height="${TILE}" result="${name}-tile" />
        <feTile in="${name}-tile" result="${name}-field" />
        <feOffset in="${name}-field" dx="0" dy="0" data-move="${name}" result="${name}" />`;

    const region = `filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse"
        x="${-TILE}" y="${-TILE}" width="${W + TILE + PAD}" height="${H + TILE + PAD}"
        color-interpolation-filters="sRGB"`;

    // Спрайт мягкой частицы: рисуем один раз, дальше только drawImage.
    const sprite = (() => {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const g = canvas.getContext('2d');
        const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        gradient.addColorStop(0, 'rgba(236, 235, 231, 1)');
        gradient.addColorStop(0.35, 'rgba(236, 235, 231, 0.55)');
        gradient.addColorStop(1, 'rgba(236, 235, 231, 0)');
        g.fillStyle = gradient;
        g.fillRect(0, 0, size, size);
        return canvas;
    })();

    const chapters = [...document.querySelectorAll('.slide--chapter[data-id]')];

    const setup = (slide, ctx) => {
        // Свет по глубине задаём и для статичного вида — он влияет только на слои эффекта.
        const depthIndex = chapters.indexOf(slide);
        const light = chapters.length > 1 ? 0.15 + (0.85 * depthIndex) / (chapters.length - 1) : 1;
        slide.style.setProperty('--light', light.toFixed(3));

        if (ctx.shot || ctx.reducedMotion) {
            return;
        }
        const bg = slide.querySelector('.chapter__bg');
        if (!bg) {
            return;
        }
        const { id } = slide.dataset;
        const waterline = Math.max(0, Math.min(H, Number(slide.dataset.waterline) || 0));

        /// Фильтры

        const warpId = `deck-warp-${id}`;
        const causticsId = `deck-caustics-${id}`;
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', 'chapter__fx');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('width', '0');
        svg.setAttribute('height', '0');
        svg.innerHTML = `
            <filter id="${warpId}" ${region}>
                ${noise('a', WARP.layers[0])}
                ${noise('b', WARP.layers[1])}
                <feComposite in="a" in2="b" operator="arithmetic" k1="0" k2="0.5" k3="0.5" k4="0" result="warp" />
                <feDisplacementMap in="SourceGraphic" in2="warp" scale="0"
                                   xChannelSelector="R" yChannelSelector="G" />
            </filter>
            <filter id="${causticsId}" ${region}>
                ${noise('c', { type: 'turbulence', frequency: CAUSTICS.frequency, seed: 23, octaves: 1 })}
                <!-- белый цвет, непрозрачность = тонкие «впадины» шума → световая сетка -->
                <feColorMatrix in="c" type="matrix" result="lines"
                               values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -2.1 0 0 0 1" />
                <feComponentTransfer in="lines" result="sharp">
                    <feFuncA type="gamma" amplitude="1" exponent="1.3" offset="0" />
                </feComponentTransfer>
                <!-- лёгкое свечение: блики мягкие, без «бассейновой» резкости -->
                <feGaussianBlur in="sharp" stdDeviation="2.5" result="soft" />
                <feComposite in="sharp" in2="soft" operator="arithmetic" k1="0" k2="0.6" k3="0.9" k4="0" result="glow" />
                ${noise('d', { frequency: CAUSTICS.wobbleFrequency, seed: 31 })}
                <feDisplacementMap in="glow" in2="d" scale="${CAUSTICS.wobbleScale}"
                                   xChannelSelector="R" yChannelSelector="G" />
            </filter>`;
        slide.append(svg);
        const moves = Object.fromEntries(
            [...svg.querySelectorAll('[data-move]')].map(el => [el.dataset.move, el]),
        );
        const displacement = svg.querySelector(`#${CSS.escape(warpId)} feDisplacementMap`);

        /// Слои

        // Над ватерлинией — неискажённая копия фона (двигается вместе с «камерой»).
        let still = null;
        if (waterline > 0) {
            still = bg.cloneNode(); // data-in остаётся: копия проявляется вместе с фоном
            still.classList.add('chapter__still');
            still.style.setProperty('--waterline', `${waterline}px`);
            bg.after(still);
        }

        const caustics = document.createElement('div');
        caustics.className = 'chapter__caustics';
        caustics.setAttribute('aria-hidden', 'true');
        caustics.style.setProperty('--waterline', `${waterline}px`);
        (still ?? bg).after(caustics);

        const canvas = document.createElement('canvas');
        canvas.className = 'chapter__snow';
        canvas.width = W;
        canvas.height = H;
        caustics.after(canvas);
        const g = canvas.getContext('2d');

        const rays = document.createElement('div');
        rays.className = 'chapter__rays';
        rays.setAttribute('aria-hidden', 'true');
        rays.style.setProperty('--waterline', `${waterline}px`);
        canvas.after(rays);

        const camera = [bg, still, caustics].filter(Boolean);

        /// Взвесь

        const top = waterline + 8;
        const spawn = (anywhere = false) => {
            const z = Math.random() ** 1.6; // больше дальних, мелких
            return {
                x: anywhere ? Math.random() * W : -20 - Math.random() * 120,
                y: top + Math.random() * (H - top),
                z,
                r: 1.2 + z * 4.8,
                speed: 10 + z * 46,
                rise: -(2 + Math.random() * 6),
                wobble: Math.random() * Math.PI * 2,
                alpha: 0.12 + z * 0.4,
            };
        };
        let particles = [];

        /// Жизненный цикл

        let enteredAt = 0;
        let clock = 0;

        const resetCamera = () => {
            for (const el of camera) {
                el.style.transform = '';
            }
        };

        ctx.onEnter(() => {
            enteredAt = performance.now();
            clock = Math.random() * 100; // каждый вход — с другой фазы
            particles = Array.from({ length: SNOW.count }, () => spawn(true));
            bg.style.filter = `url(#${warpId})`;
            caustics.style.filter = `url(#${causticsId})`;
            slide.classList.add('is-underwater');
            return () => {
                slide.classList.remove('is-underwater');
                bg.style.filter = '';
                caustics.style.filter = '';
                displacement.setAttribute('scale', '0');
                resetCamera();
                g.clearRect(0, 0, W, H);
            };
        });

        const move = (name, x, y) => {
            moves[name].setAttribute('dx', wrap(x).toFixed(2));
            moves[name].setAttribute('dy', wrap(y).toFixed(2));
        };

        ctx.loop((time, dt) => {
            const ramp = Math.min(1, (time - enteredAt) / RAMP_MS);
            const ease = ramp * ramp * (3 - 2 * ramp);
            const seconds = dt / 1000;
            clock += seconds;
            const t = clock;

            // 1. рефракция
            const [a, b] = WARP.layers;
            move('a', a.vx * t, a.vy * t);
            move('b', b.vx * t, b.vy * t);
            displacement.setAttribute('scale', (WARP.scale * ease).toFixed(2));

            // 3. каустика
            move('c', CAUSTICS.speed[0] * t, CAUSTICS.speed[1] * t);
            move('d', CAUSTICS.wobbleSpeed[0] * t, CAUSTICS.wobbleSpeed[1] * t);

            // 2. камера: медленные несоизмеримые синусы — движение не повторяется
            const tx = (7 * Math.sin(t * 0.21) + 3 * Math.sin(t * 0.53 + 1.3)) * ease;
            const ty = (5 * Math.sin(t * 0.17 + 0.7) + 2.5 * Math.sin(t * 0.41 + 2.1)) * ease;
            const rot = 0.35 * Math.sin(t * 0.13 + 0.4) * ease;
            const zoom = 1 + (0.025 + 0.006 * Math.sin(t * 0.11)) * ease;
            const transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) rotate(${rot.toFixed(3)}deg) scale(${zoom.toFixed(4)})`;
            for (const el of camera) {
                el.style.transform = transform;
            }

            // 4. взвесь — с параллаксом относительно камеры
            g.clearRect(0, 0, W, H);
            for (const p of particles) {
                p.wobble += seconds * (0.6 + p.z);
                p.x += p.speed * seconds;
                p.y += (p.rise + Math.sin(p.wobble) * 8) * seconds;
                if (p.x > W + 40 || p.y < top - 20) {
                    Object.assign(p, spawn());
                }
                const parallax = 0.4 + p.z * 1.4;
                const size = p.r * 2;
                g.globalAlpha = p.alpha * ease;
                g.drawImage(sprite, p.x + tx * parallax - p.r, p.y + ty * parallax - p.r, size, size);
            }
        });
    };

    for (const slide of chapters) {
        Deck.slide(slide.dataset.id, setup);
    }
})();
