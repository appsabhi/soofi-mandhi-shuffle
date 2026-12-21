import clocheAsset from "../assets/cloche.png";

/**
 * Independent silver cloche component.
 *
 * Uses pure GPU `transform: translate3d(x, y, 0) scale(s)` updated imperatively
 * at 60 FPS by ShuffleSequence.jsx.
 *
 * `displayNumber` (1..25) is assigned strictly by final resting 5x5 grid slot
 * during the customer guessing period.
 */
export default function Cloche({
  id,
  label,
  gridSlot,
  hasFood,
  displayNumber = null,
  registerRef,
}) {
  return (
    <>
      <div
        ref={(node) => registerRef?.(id, "shadow", node)}
        className="cloche-shadow-anchor"
        style={{ zIndex: 4 }}
        aria-hidden="true"
        data-shadow-for={id}
      >
        <div className="cloche-shadow-box">
          <div className="cloche-shadow-ellipse" />
        </div>
      </div>

      <div
        ref={(node) => registerRef?.(id, "dome", node)}
        className="cloche-anchor"
        style={{ zIndex: 20 }}
        data-cloche-id={id}
        data-cloche-label={label}
        data-grid-slot={gridSlot}
        data-has-food={hasFood ? "true" : "false"}
        data-display-number={displayNumber ?? ""}
      >
        <div className="cloche-inner">
          <img
            className="cloche-image"
            src={clocheAsset}
            alt={label}
            draggable="false"
          />
          {displayNumber !== null && (
            <span className="cloche-number-badge" aria-hidden="true">
              {displayNumber}
            </span>
          )}
        </div>
      </div>
    </>
  );
}
