/** After a whole new view replaces the old one in place: back to the top, with the keyboard and screen readers on its heading. */
export function startOfPage() {
  requestAnimationFrame(() => {
    const main = document.getElementById('content');
    main?.scrollTo({ top: 0 });
    const heading = main?.querySelector('h1');
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  });
}
