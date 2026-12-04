import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function Modal({ title, children, onClose }) {
  const element = useRef();
  useEffect(() => { element.current.showModal(); }, []);
  return <dialog ref={element} onCancel={onClose} onClick={event => { if (event.target === element.current) onClose(); }}>
    <div className="modal-inner">
      <div className="modal-heading">
        <h2>{title}</h2>
        <button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={20} /></button>
      </div>
      {children}
    </div>
  </dialog>;
}