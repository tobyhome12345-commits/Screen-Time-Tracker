import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const open: { close: () => void }[] = [];

/** For Android's back button: closes the sheet on top. False if none is open. */
export function closeTopSheet(): boolean {
  const top = open.at(-1);
  top?.close();
  return !!top;
}

/** While `on`, Android's back button calls `onClose`. */
export function useBackCloses(on: boolean, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!on) return;
    const me = { close: () => close.current() };
    open.push(me);
    return () => void open.splice(open.indexOf(me), 1);
  }, [on]);
}

/** Slides up from the bottom. Pair with useLeaving so it can slide back down. */
export function Sheet({ label, leaving, onClose, icon, children }: { label: string; icon?: ReactNode; leaving: boolean; onClose: () => void; children: ReactNode }) {
  useBackCloses(!leaving, onClose);
  return createPortal(
    <>
      <div className={`scrim${leaving ? ' leaving' : ''}`} onClick={onClose} />
      <div className={`sheet${leaving ? ' leaving' : ''}`} role="dialog" aria-label={label} inert={leaving}>
        <h2>
          {icon}
          {label}
        </h2>
        {children}
      </div>
    </>,
    document.body,
  );
}
