// Callback ref estable: enfoca el contenedor del diálogo al montarse para que
// su onKeyDown de React reciba el teclado (Escape) sin listeners en window.
export function enfocarAlMontar(elemento: HTMLElement | null): void {
  elemento?.focus();
}
