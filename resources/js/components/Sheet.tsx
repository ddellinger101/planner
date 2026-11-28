import { X } from 'lucide-react';
import { useEffect, useId, type ReactNode } from 'react';

/** A dialog that slides up from the bottom of a phone, or sits mid-screen on a desktop. */
export default function Sheet({
    title,
    onClose,
    children,
}: {
    title: string;
    onClose: () => void;
    children: ReactNode;
}) {
    const id = useId();

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };

        document.addEventListener('keydown', onKeyDown);

        return () => document.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    return (
        <div
            className="sheet-backdrop"
            onMouseDown={(event) => event.target === event.currentTarget && onClose()}
        >
            <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={id}>
                <div className="d-flex align-items-center justify-content-between mb-2">
                    <h2 id={id} className="font-display h3 mb-0">
                        {title}
                    </h2>
                    <button
                        type="button"
                        className="icon-button"
                        aria-label="Close"
                        onClick={onClose}
                    >
                        <X aria-hidden="true" />
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
}
