/** The Field27 logo: the blue tile with the 7 and the tick (public/field27-mark.svg, from brand/field27/Field27-Adaptive.svg). */
const MARK_RATIO = 258 / 244;
const NAME = "Field"; // i18n-ignore: the product name, not a word to translate

export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <img
      src="/field27-mark.svg"
      alt=""
      aria-hidden="true"
      className={className}
      width={Math.round(size * MARK_RATIO)}
      height={size}
      style={{ display: "inline-block", flex: "none" }}
    />
  );
}

/** The mark and the Field27 name, for the sidebar and sign-in pages. "Field" takes the theme's ink colour, "27" the logo blue. */
export function BrandLockup({ size = 28 }: { size?: number }) {
  return (
    <>
      <BrandMark size={size} />
      <span className="brand-name" style={{ whiteSpace: "nowrap" }}>
        {NAME}<span style={{ color: "#2F74FF" }}>27</span>
      </span>
    </>
  );
}
