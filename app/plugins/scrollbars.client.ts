const SCROLL_VARIABLES = [
    '--scroll-top-alpha',
    '--scroll-bottom-alpha',
    '--scroll-left-alpha',
    '--scroll-right-alpha',
] as const;

export default defineNuxtPlugin((nuxtApp) => {
    if (!import.meta.client || typeof document === 'undefined') return;

    // Wait until Vue has completed SSR hydration before adding inline fade variables.
    // Mutating Element Plus' server-rendered style before this point causes hydration warnings.
    nuxtApp.hook('app:mounted', () => {
    const scrollables = new Set<HTMLElement>();
    const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) updateThumbFade(entry.target as HTMLElement);
    });

    function isScrollable(element: HTMLElement) {
        if (element === document.documentElement) return true;
        const style = getComputedStyle(element);
        const permitsScroll = (value: string) => value === 'auto' || value === 'scroll' || value === 'overlay';
        return permitsScroll(style.overflowX) || permitsScroll(style.overflowY);
    }

    function writeFadeVariables(element: HTMLElement, values: Record<(typeof SCROLL_VARIABLES)[number], string>) {
        SCROLL_VARIABLES.forEach((property) => element.style.setProperty(property, values[property]));
        const elementPlusRoot = element.closest('.el-scrollbar') as HTMLElement | null;
        if (elementPlusRoot && elementPlusRoot !== element) {
            SCROLL_VARIABLES.forEach((property) => elementPlusRoot.style.setProperty(property, values[property]));
        }
        if (element === document.documentElement || element === document.body || element === document.scrollingElement) {
            [document.documentElement, document.body].forEach((viewportElement) => {
                SCROLL_VARIABLES.forEach((property) => viewportElement.style.setProperty(property, values[property]));
            });
        }
    }

    function updateThumbFade(element: HTMLElement) {
        if (!element.isConnected) return;
        const maxTop = Math.max(0, element.scrollHeight - element.clientHeight);
        const maxLeft = Math.max(0, element.scrollWidth - element.clientWidth);
        const values = {
            '--scroll-top-alpha': maxTop <= 1 || element.scrollTop <= 1 ? '1' : '0',
            '--scroll-bottom-alpha': maxTop <= 1 || maxTop - element.scrollTop <= 1 ? '1' : '0',
            '--scroll-left-alpha': maxLeft <= 1 || Math.abs(element.scrollLeft) <= 1 ? '1' : '0',
            '--scroll-right-alpha': maxLeft <= 1 || maxLeft - Math.abs(element.scrollLeft) <= 1 ? '1' : '0',
        };
        writeFadeVariables(element, values);
    }

    function register(element: HTMLElement) {
        if (scrollables.has(element) || !isScrollable(element)) return;
        scrollables.add(element);
        resizeObserver.observe(element);
        updateThumbFade(element);
    }

    function reconcile(element: HTMLElement) {
        if (isScrollable(element)) {
            register(element);
        } else if (scrollables.delete(element)) {
            resizeObserver.unobserve(element);
        }
    }

    function scan(root: Node) {
        if (!(root instanceof Element || root instanceof Document || root instanceof DocumentFragment)) return;
        if (root instanceof HTMLElement) register(root);
        root.querySelectorAll<HTMLElement>('*').forEach(register);
    }

    function updateScrollAncestors(start: Node | null) {
        let element = start instanceof HTMLElement ? start : start?.parentElement ?? null;
        while (element) {
            if (scrollables.has(element)) updateThumbFade(element);
            element = element.parentElement;
        }
    }

    function forgetTree(node: Node) {
        if (node instanceof HTMLElement && scrollables.delete(node)) resizeObserver.unobserve(node);
        const element = node instanceof Element ? node : null;
        element?.querySelectorAll('*').forEach((child) => {
            if (child instanceof HTMLElement && scrollables.delete(child)) resizeObserver.unobserve(child);
        });
    }

    function scrollTarget(target: EventTarget | null) {
        if (target === document || target === window || !(target instanceof HTMLElement)) {
            return document.scrollingElement as HTMLElement | null;
        }
        return target;
    }

    function onScroll(event: Event) {
        const target = scrollTarget(event.target);
        if (target) {
            register(target);
            updateThumbFade(target);
        }
    }

    const mutationObserver = new MutationObserver((records) => {
        for (const record of records) {
            record.removedNodes.forEach(forgetTree);
            record.addedNodes.forEach((node) => scan(node));
            if (record.type === 'attributes' && record.target instanceof HTMLElement) {
                reconcile(record.target);
                // 只有真正登记过的滚动容器才写渐隐变量。
                // Element Plus 滚动条显隐时会切换 class（过渡动画），若对任意 class 变更都写变量，
                // 会把 1/1 写到 .el-scrollbar__bar 上，覆盖外层容器算好的正确端点渐隐。
                if (scrollables.has(record.target)) updateThumbFade(record.target);
            }
            updateScrollAncestors(record.target);
        }
    });

    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', () => {
        scan(document.documentElement);
        scrollables.forEach(updateThumbFade);
    }, { passive: true });

    mutationObserver.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['class', 'hidden'],
    });
    scan(document.documentElement);
    if (document.scrollingElement instanceof HTMLElement) register(document.scrollingElement);
    });
});
