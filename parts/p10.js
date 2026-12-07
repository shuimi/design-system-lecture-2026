/* p10 · 08-01 … 08-09 — интерактив. Классический скрипт: всё внутри IIFE. */
(() => {
    /// 08-06 · граф пакетов: наведение / клик по слою легенды подсвечивает его пакеты и связи

    Deck.slide('08-06', slide => {
        const buttons = [...slide.querySelectorAll('.p10-legend__item')];
        let pinned = null;

        const show = layer => {
            if (layer) {
                slide.dataset.focus = layer;
            } else {
                delete slide.dataset.focus;
            }
        };

        for (const button of buttons) {
            const layer = button.dataset.layer;
            button.addEventListener('pointerenter', () => show(layer));
            button.addEventListener('pointerleave', () => show(pinned));
            button.addEventListener('focus', () => show(layer));
            button.addEventListener('blur', () => show(pinned));
            button.addEventListener('click', () => {
                pinned = pinned === layer ? null : layer;
                for (const other of buttons) {
                    other.setAttribute('aria-pressed', String(other.dataset.layer === pinned));
                }
                show(pinned ?? layer);
            });
        }
    });

    /// 08-07 · рой сессий: пока слайд на экране, случайный агент подпрыгивает — «сессии работают»

    Deck.slide('08-07', (slide, ctx) => {
        const agents = [...slide.querySelectorAll('.p10-swarm img')];
        if (ctx.shot || ctx.reducedMotion) {
            return;
        }
        let last = -1;
        const hop = () => {
            let index = Math.floor(Math.random() * agents.length);
            if (index === last) {
                index = (index + 1) % agents.length;
            }
            last = index;
            const agent = agents[index];
            agent.classList.remove('is-hop');
            void agent.offsetWidth; // перезапуск анимации
            agent.classList.add('is-hop');
        };
        ctx.onEnter(() => {
            ctx.after(2200, () => ctx.every(420, hop));
            return () => {
                for (const agent of agents) {
                    agent.classList.remove('is-hop');
                }
            };
        });
    });
})();
