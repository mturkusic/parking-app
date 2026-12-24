// Na uskim ekranima (telefon) tabele se prikazuju kao kartice: svaki red je jedna kartica,
// a naziv kolone se ispisuje ispred vrijednosti. CSS za to treba atribut data-label na svakoj ćeliji,
// pa ga ovdje postavljamo jednom za sve tabele, bez izmjena na pojedinim ekranima.
function label(table: HTMLTableElement) {
  const heads = Array.from(table.querySelectorAll('thead th')).map((th) => (th.textContent ?? '').trim());
  if (heads.length === 0) return;
  table.querySelectorAll('tbody tr').forEach((tr) => {
    Array.from(tr.children).forEach((td, i) => {
      const want = heads[i] ?? '';
      if (td.getAttribute('data-label') !== want) td.setAttribute('data-label', want);
    });
  });
}

export function watchTables(root: HTMLElement): () => void {
  const run = () => root.querySelectorAll<HTMLTableElement>('table:not(.sheet-table)').forEach(label);
  run();
  const mo = new MutationObserver(run);
  mo.observe(root, { childList: true, subtree: true, characterData: true });
  return () => mo.disconnect();
}
