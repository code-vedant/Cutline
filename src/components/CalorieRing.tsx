interface CalorieRingProps {
  consumed: number;
  target: number;
  size?: number;
}

export function CalorieRing({ consumed, target, size = 216 }: CalorieRingProps) {
  const safeTarget = Math.max(target, 1);
  const ratio = consumed / safeTarget;
  const clamped = Math.min(Math.max(ratio, 0), 1);
  const remaining = Math.round(safeTarget - consumed);
  const isOver = remaining < 0;

  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clamped);

  const ringColor = isOver ? '#fb7185' : '#a3e635';

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-label={`${Math.abs(remaining)} calories ${isOver ? 'over' : 'remaining'}`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#222222"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{
            transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1), stroke 200ms ease',
            filter: isOver ? 'none' : 'drop-shadow(0 0 10px rgba(163, 230, 53, 0.28))',
          }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
        <span className="text-xs font-medium text-[#9ca3af] tracking-wide">
          {isOver ? 'Over target' : 'Remaining'}
        </span>
        <span
          className={`font-num text-4xl sm:text-[42px] font-bold tracking-tight leading-none mt-1.5 ${
            isOver ? 'text-[#fb7185]' : 'text-[#f5f5f5]'
          }`}
        >
          {Math.abs(remaining).toLocaleString()}
        </span>
        <span className="font-num text-xs text-[#9ca3af] mt-2">
          {Math.round(consumed).toLocaleString()} / {safeTarget.toLocaleString()} kcal
        </span>
      </div>
    </div>
  );
}
