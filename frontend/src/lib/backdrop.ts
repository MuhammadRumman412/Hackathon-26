// While a full-screen 3D view covers the page, the moving terrain background behind it stops drawing,
// so the GPU goes to the view on top.
let covers = 0;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

/** Marks the page background as covered; call the returned function once it shows again. */
export function coverBackdrop() {
  covers += 1;
  emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    covers -= 1;
    emit();
  };
}

export function subscribeBackdrop(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const backdropCovered = () => covers > 0;
