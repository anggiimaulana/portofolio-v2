import React from 'react';

/**
 * Shared Theme-Aware Tooltip styling for Recharts (crisp contrast in BOTH Light & Dark mode).
 */
export const BRUTAL_TOOLTIP_STYLE: React.CSSProperties = {
    backgroundColor: 'var(--am-surface)',
    color: 'var(--am-ink)',
    border: '2px solid var(--am-border-hard)',
    boxShadow: '3px 3px 0px var(--am-shadow-color)',
    borderRadius: 0,
    fontWeight: 700,
    fontSize: '12px',
    padding: '8px 10px',
};

export const BRUTAL_TOOLTIP_LABEL_STYLE: React.CSSProperties = {
    color: 'var(--am-brand-blue)',
    fontWeight: 800,
    marginBottom: '4px',
};

function wrapLabel(text: string, maxCharsPerLine: number, maxLines = 2): string[] {
    const words = String(text || '').trim().split(/\s+/);
    if (words.length === 0) return [''];
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (candidate.length <= maxCharsPerLine) {
            current = candidate;
        } else {
            if (current) lines.push(current);
            current = word;
            if (lines.length === maxLines - 1) break;
        }
    }
    if (current) lines.push(current);

    // If text still overflowed maxLines, cleanly append ellipsis to last line
    const joined = lines.join(' ');
    if (joined.length < text.trim().length && lines.length > 0) {
        const last = lines[lines.length - 1];
        lines[lines.length - 1] =
            last.length > maxCharsPerLine - 2
                ? `${last.slice(0, maxCharsPerLine - 2)}...`
                : `${last}...`;
    }

    return lines.slice(0, maxLines);
}

/**
 * Custom RadarChart PolarAngleAxis Tick — wraps long domain labels into 2 crisp lines
 * and anchors cleanly toward the center so left/right labels NEVER clip outside the SVG!
 */
export function WrappedRadarTick(props: {
    x?: number;
    y?: number;
    cx?: number;
    cy?: number;
    payload?: { value?: string };
}) {
    const { x = 0, y = 0, cx = 0, cy = 0, payload } = props;
    const raw = String(payload?.value || '');
    const lines = wrapLabel(raw, 13, 2);

    const dx = x - cx;
    const dy = y - cy;
    const textAnchor: 'start' | 'middle' | 'end' =
        Math.abs(dx) < 12 ? 'middle' : dx > 0 ? 'start' : 'end';

    // Pull left/right labels slightly inward or keep vertical alignment centered
    const adjustedX = Math.abs(dx) < 12 ? x : dx > 0 ? x + 2 : x - 2;
    const startDy = dy < -10 ? -((lines.length - 1) * 11) : dy > 10 ? 6 : -((lines.length - 1) * 5);

    return (
        <g transform={`translate(${adjustedX},${y})`}>
            <text
                x={0}
                y={0}
                textAnchor={textAnchor}
                fill="var(--am-ink)"
                fontSize={10}
                fontWeight={700}
                fontFamily="var(--font-sans)"
            >
                {lines.map((line, idx) => (
                    <tspan key={idx} x={0} dy={idx === 0 ? startDy : 12}>
                        {line}
                    </tspan>
                ))}
            </text>
        </g>
    );
}

/**
 * Custom BarChart XAxis Tick — wraps multi-word category names onto 2 clean lines
 * so adjacent bars never overlap or truncate!
 */
export function WrappedXAxisTick(props: {
    x?: number;
    y?: number;
    payload?: { value?: string };
}) {
    const { x = 0, y = 0, payload } = props;
    const raw = String(payload?.value || '');
    const lines = wrapLabel(raw, 12, 2);

    return (
        <g transform={`translate(${x},${y + 6})`}>
            <text
                x={0}
                y={0}
                textAnchor="middle"
                fill="var(--am-ink)"
                fontSize={10}
                fontWeight={700}
                fontFamily="var(--font-sans)"
            >
                {lines.map((line, idx) => (
                    <tspan key={idx} x={0} dy={idx === 0 ? 8 : 12}>
                        {line}
                    </tspan>
                ))}
            </text>
        </g>
    );
}

/**
 * Geometric Square Chart Legend (Zero Dots!) so visitors understand every series at a glance.
 */
export function BrutalChartLegend({
    items,
}: {
    items: { label: string; color: string }[];
}) {
    return (
        <div className="flex flex-wrap items-center gap-3 pt-2 mt-1 border-t border-border-hard/25 text-[11px] font-mono font-bold text-ink">
            {items.map((it) => (
                <span key={it.label} className="inline-flex items-center gap-1.5">
                    <span
                        className="w-3 h-3 border border-border-hard inline-block shrink-0"
                        style={{ backgroundColor: it.color }}
                    />
                    <span>{it.label}</span>
                </span>
            ))}
        </div>
    );
}
