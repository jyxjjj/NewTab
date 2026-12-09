export default function blurElements() {
    const page = window as Window & { blurStatus?: boolean };
    document.dispatchEvent(new Event('newtab-blur-exit'));

    if (page.blurStatus) {
        document.querySelectorAll('.newtab-blurred').forEach(element => element.classList.remove('newtab-blurred'));
        document.getElementById('newtab-blur-style')?.remove();
        page.blurStatus = false;
        return;
    }

    page.blurStatus = true;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const style = document.createElement('style');
    style.id = 'newtab-blur-style';
    style.textContent = `
        .newtab-blurred {
            filter: blur(6px) !important;
        }
        .newtab-blur-outline {
            position: fixed;
            pointer-events: none;
            z-index: 2147483647;
            border: 2px solid red;
            box-sizing: border-box;
            display: none;
        }
        .newtab-blur-hint {
            position: fixed;
            top: 16px;
            right: 16px;
            pointer-events: none;
            z-index: 2147483647;
            padding: 8px 12px;
            background: #212121;
            color: white;
            border-radius: 4px;
            font: 14px/1.5 system-ui;
        }
    `;
    document.head.appendChild(style);

    const outline = document.createElement('div');
    outline.className = 'newtab-blur-outline';
    const hint = document.createElement('div');
    hint.textContent = 'B 模糊 / 恢复 · Esc 退出';
    hint.className = 'newtab-blur-hint';
    document.documentElement.append(outline, hint);
    let hovered: Element | null = null;

    function highlight() {
        if (!hovered) return;
        const rect = hovered.getBoundingClientRect();
        Object.assign(outline.style, {
            display: 'block',
            left: rect.left + 'px',
            top: rect.top + 'px',
            width: rect.width + 'px',
            height: rect.height + 'px',
        });
    }

    function exit() {
        controller.abort();
        outline.remove();
        hint.remove();
    }

    document.addEventListener('mouseover', event => {
        hovered = event.target as Element;
        highlight();
    }, options);
    document.addEventListener('keydown', event => {
        const key = event.key.toLowerCase();
        if (key === 'escape') {
            exit();
        } else if (hovered && key === 'b') {
            event.preventDefault();
            hovered.classList.toggle('newtab-blurred');
        }
    }, options);
    document.addEventListener('newtab-blur-exit', exit, options);
    window.addEventListener('scroll', highlight, { ...options, capture: true });
    window.addEventListener('resize', highlight, options);
}
