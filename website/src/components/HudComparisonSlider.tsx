import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { GripVertical } from 'lucide-react';

export function HudComparisonSlider() {
  const stageRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  /** Where a touch began, until it proves to be a sideways drag. Null once the slider follows it. */
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const [percent, setPercent] = useState(50);

  const updateFromClientX = (clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    setPercent(Math.min(92, Math.max(8, raw)));
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== null) return; // Multi-touch guard (Emil §Gestures)
    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    // A finger landing here may be starting to scroll the page, so touch waits for a sideways move or a tap.
    touchStart.current = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null;
    if (!touchStart.current) updateFromClientX(e.clientX);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    if (touchStart.current) {
      const dx = Math.abs(e.clientX - touchStart.current.x);
      const dy = Math.abs(e.clientY - touchStart.current.y);
      if (dx < 4 || dx <= dy) return;
      touchStart.current = null;
    }
    updateFromClientX(e.clientX);
  };

  const onPointerUpOrCancel = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    if (e.type === 'pointerup') updateFromClientX(e.clientX);
    activePointerId.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setPercent((p) => Math.max(8, p - 5));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setPercent((p) => Math.min(92, p + 5));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setPercent(8);
    } else if (e.key === 'End') {
      e.preventDefault();
      setPercent(92);
    }
  };

  return (
    <div
      ref={stageRef}
      className="compare-stage"
      role="slider"
      tabIndex={0}
      aria-label="Compare 100% Full HUD vs 65% Vibrant Ghost HUD"
      aria-valuemin={8}
      aria-valuemax={92}
      aria-valuenow={Math.round(percent)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUpOrCancel}
      onPointerCancel={onPointerUpOrCancel}
      onKeyDown={onKeyDown}
    >
      {/* Right / base layer: 65% Vibrant Ghost HUD */}
      <div className="compare-layer">
        <img src="/images/swingverse-bg.webp" alt="" className="compare-bg" width={1280} height={720} decoding="async" />
        <img
          src="/images/hud-65.webp?v=2"
          alt="CAPSLOCK floating HUD at 65% ghost vibrancy over Swingverse Manhattan gameplay"
          className="compare-hud-img"
          width={584}
          height={520}
          decoding="async"
        />
      </div>

      {/* Left / clipped layer: 100% Full HUD (hardware-accelerated clip-path) */}
      <div
        className="compare-layer"
        style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
        aria-hidden="true"
      >
        <img src="/images/swingverse-bg.webp" alt="" className="compare-bg" width={1280} height={720} decoding="async" />
        <img
          src="/images/hud-100.webp?v=2"
          alt=""
          className="compare-hud-img"
          width={584}
          height={520}
          decoding="async"
        />
      </div>

      <span className="compare-tag compare-tag-left">100% FULL</span>
      <span className="compare-tag compare-tag-right">65% GHOST</span>

      <div className="compare-divider" style={{ left: `${percent}%` }}>
        <div className="compare-knob" aria-hidden="true">
          <GripVertical size={15} strokeWidth={2.2} />
        </div>
      </div>
    </div>
  );
}
