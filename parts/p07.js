/* p07 · 06-01 … 06-20 — интерактив. Классический скрипт: всё внутри IIFE. */
(() => {
    /// Общее: наведение/фокус на элемент с data-<key> подсвечивает всю группу (атрибут на слайде).

    const linkGroups = (slide, key, slideAttr) => {
        const attr = `data-${key}`;
        let pinned = null;
        const set = value => {
            if (value) {
                slide.setAttribute(slideAttr, value);
            } else {
                slide.removeAttribute(slideAttr);
            }
        };
        for (const el of slide.querySelectorAll(`[${attr}]`)) {
            const value = el.getAttribute(attr);
            el.addEventListener('pointerenter', () => set(value));
            el.addEventListener('pointerleave', () => set(pinned));
            el.addEventListener('focus', () => {
                pinned = value;
                set(value);
            });
            el.addEventListener('blur', () => {
                pinned = null;
                set(null);
            });
        }
    };

    /// 06-03 · Storybook: истории в дереве переключают холст, кнопка открывает диалог

    Deck.slide('06-03', (slide, ctx) => {
        const stories = [...slide.querySelectorAll('[data-story]')];
        const article = slide.querySelector('.p07-sb__article');
        const canvas = slide.querySelector('.p07-sb__canvas');

        const show = name => {
            article.dataset.view = name;
            canvas.classList.remove('is-open');
            for (const story of stories) {
                const on = story.dataset.story === name;
                story.classList.toggle('is-on', on);
                story.setAttribute('aria-selected', String(on));
            }
        };

        for (const story of stories) {
            story.addEventListener('click', () => show(story.dataset.story));
        }
        for (const button of slide.querySelectorAll('[data-open]')) {
            button.addEventListener('click', () => canvas.classList.add('is-open'));
        }
        for (const button of slide.querySelectorAll('[data-close]')) {
            button.addEventListener('click', () => {
                if (article.dataset.view === 'header') {
                    show('docs');
                } else {
                    canvas.classList.remove('is-open');
                }
            });
        }

        // уход со слайда — вернуть кадр макета
        ctx.onEnter(() => () => show('docs'));
    });

    /// 06-09 · docgen: правка JSDoc-комментария сразу пересобирает строку таблицы

    Deck.slide('06-09', (slide, ctx) => {
        const edit = slide.querySelector('.p07-docgen__edit');
        const row = slide.querySelector('[data-prop="variant"]');
        const desc = row.querySelector('.p07-docgen__desc');
        const chip = slide.querySelector('.p07-docgen__chip');
        const ORIGINAL = edit.textContent;
        const MAX = 38;
        let timer = 0;

        const restart = (el, cls) => {
            el.classList.remove(cls);
            void el.offsetWidth; // перезапуск CSS-анимации
            el.classList.add(cls);
        };

        const regenerate = () => {
            const text = edit.textContent.replace(/\s+/g, ' ').trim();
            desc.textContent = text || '—';
            if (!ctx.reducedMotion) {
                restart(chip, 'is-busy');
                restart(row, 'is-fresh');
            }
        };

        edit.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                edit.blur();
            } else if (event.key === 'Escape') {
                edit.textContent = ORIGINAL;
                regenerate();
                edit.blur();
            }
        });

        edit.addEventListener('input', () => {
            if (edit.textContent.length > MAX) {
                edit.textContent = edit.textContent.slice(0, MAX);
                const range = document.createRange();
                range.selectNodeContents(edit);
                range.collapse(false);
                const selection = getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
            }
            // docgen «думает» чуть-чуть: таблица догоняет код после паузы в наборе
            clearTimeout(timer);
            timer = setTimeout(regenerate, 220);
        });

        // уход со слайда — вернуть исходный комментарий
        ctx.onEnter(() => () => {
            clearTimeout(timer);
            if (edit.textContent !== ORIGINAL) {
                edit.textContent = ORIGINAL;
                desc.textContent = ORIGINAL;
            }
        });
    });

    /// 06-12 · одна страница — два представления: наведение связывает части

    Deck.slide('06-12', slide => linkGroups(slide, 'part', 'data-p07-part'));

    /// 06-18 · техрадар: выноска подсвечивает своё кольцо

    Deck.slide('06-18', slide => linkGroups(slide, 'ring', 'data-p07-ring'));

    /// 06-20 · скелет: файл или подпись подсвечивает договорённость

    Deck.slide('06-20', slide => linkGroups(slide, 'group', 'data-p07-group'));
})();
