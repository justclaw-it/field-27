/** The Field-27 mark: the 7 from the two7design logo (public/two7-mark.png, used as a mask). */
const MARK_RATIO = 108 / 144;
const WORD_RATIO = 667 / 156;

function masked(src: string, width: number, height: number, className?: string) {
  return (
    <span
      className={className}
      aria-hidden="true"
      style={{
        display: "inline-block",
        flex: "none",
        width,
        height,
        background: "var(--brand-ink, #182430)",
        WebkitMask: `url(${src}) center / contain no-repeat`,
        mask: `url(${src}) center / contain no-repeat`,
      }}
    />
  );
}

export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return masked("/two7-mark.png", Math.round(size * MARK_RATIO), size, className);
}

/** The two7design wordmark, for the sidebar and sign-in pages. */
export function BrandLockup({ size = 28 }: { size?: number }) {
  const h = Math.round(size * 0.8);
  return (
    <>
      {masked("/two7-wordmark.png", Math.round(h * WORD_RATIO), h)}
      <span className="brand-name" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Field-27</span>
    </>
  );
}
