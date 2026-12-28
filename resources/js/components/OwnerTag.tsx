import type { CSSProperties } from 'react';
import type { Member } from '@/api/session';
import { useTaskOwner } from '@/context/PersonFilterContext';

/** The initial that marks a task as the other person's. Nothing for your own, or one for both. */
export default function OwnerTag({ assignee }: { assignee?: Member }) {
    const owner = useTaskOwner(assignee);

    return (
        owner && (
            <span
                className="person-dot"
                style={{ '--person': owner.color } as CSSProperties}
                title={owner.name}
            >
                <span aria-hidden="true">{owner.name.charAt(0)}</span>
                <span className="visually-hidden">Assigned to {owner.name}</span>
            </span>
        )
    );
}
