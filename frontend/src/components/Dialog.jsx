import { useEffect, useRef } from "react";

export default function Dialog({ titleId, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} className="small-dialog" aria-labelledby={titleId} onCancel={onClose} onClick={event => { if (event.target === ref.current) onClose(); }}>{children}</dialog>;
}
