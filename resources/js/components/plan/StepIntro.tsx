/** A planning step's title and what to do in it. */
export default function StepIntro({ title, children }: { title: string; children: string }) {
    return (
        <>
            <h2 className="font-display h3 mb-1">{title}</h2>
            <p className="text-soft">{children}</p>
        </>
    );
}
