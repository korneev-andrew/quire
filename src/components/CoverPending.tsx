export function CoverPending() {
  return (
    <span className="cover-pending" aria-hidden="true">
      <span className="cover-pending-glow" />
      <span className="cover-pending-book">
        <span className="cover-pending-page is-left" />
        <span className="cover-pending-page is-right" />
      </span>
      <span className="cover-pending-sheen" />
    </span>
  );
}
