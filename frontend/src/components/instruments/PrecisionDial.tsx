import { Box, Typography, useTheme } from "@mui/material";
import { InstrumentTooltip } from "./InstrumentHelp";
import { buildTicks, describeArc, scaleLimit } from "./instrumentGeometry";
import type { InstrumentBaseProps } from "./types";
import {
  clampRatio,
  formatInstrumentValue,
  useInstrumentColor,
} from "./useInstrumentColor";

interface DialProps extends InstrumentBaseProps {
  layout?: "stack" | "inline";
  displayValue?: string;
  subtitle?: string;
  showScaleNumbers?: boolean;
}

const start = -115;
const sweep = 230;
const track = describeArc(100, 97, 72, start, start + sweep);

function scaleLabel(n: number) {
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumSignificantDigits: 3,
  }).format(n);
}

/** The scale, needle and readout share the same range and source sample. */
export function PrecisionDial({
  value,
  min = 0,
  max = 100,
  label,
  unit = "%",
  precision = 1,
  size = 160,
  status = "idle",
  color,
  help,
  displayValue,
  subtitle,
  showScaleNumbers = true,
  layout = "stack",
}: DialProps) {
  const theme = useTheme();
  const accent = useInstrumentColor(status, color);
  const measured =
    value != null && Number.isFinite(value) && value >= min && max > min;
  const limit = measured && value > max ? scaleLimit(value, max) : max;
  const ratio = measured ? clampRatio(value, min, limit) : 0;
  const reading = measured
    ? (displayValue ?? formatInstrumentValue(value, precision, unit))
    : "—";
  const inline = layout === "inline";
  const small = size < 100;
  const major = size >= 140 ? 10 : 5;
  const ticks = buildTicks({
    cx: 100,
    cy: 97,
    r: 62,
    startAngle: start,
    sweep,
    count: 4 * major,
    majorEvery: major,
    labelMin: min,
    labelMax: limit,
    labelR: 87,
    labelEveryMajors: size < 150 || limit > 100 || limit % 4 !== 0 ? 2 : 1,
  });

  return (
    <InstrumentTooltip help={help}>
      <Box
        role={measured ? "meter" : "img"}
        aria-label={`${label || "Progress"}${measured ? "" : " unavailable"}`}
        aria-valuenow={measured ? value : undefined}
        aria-valuemin={measured ? min : undefined}
        aria-valuemax={measured ? limit : undefined}
        aria-valuetext={measured ? reading : undefined}
        sx={{
          display: "flex",
          flexDirection: inline ? "row" : "column",
          alignItems: "center",
          gap: inline ? 1.5 : 0.25,
          justifyContent: "center",
          textAlign: inline ? "left" : "center",
          minWidth: 0,
          maxWidth: "100%",
          cursor: help ? "help" : undefined,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <Box
          component="svg"
          viewBox="-5 -2 210 155"
          aria-hidden="true"
          fill="none"
          sx={{
            width: size,
            maxWidth: inline ? "48%" : "100%",
            display: "block",
            flexShrink: 0,
          }}
        >
          <path
            d={track}
            stroke={theme.palette.divider}
            strokeWidth={small ? 8 : 6}
          />
          {ratio > 0 && (
            <path
              d={describeArc(100, 97, 72, start, start + ratio * sweep)}
              stroke={accent}
              strokeWidth={small ? 8 : 6}
            />
          )}
          {ticks.map((tick, index) => (
            <g key={index}>
              <line
                x1={tick.x1}
                y1={tick.y1}
                x2={tick.x2}
                y2={tick.y2}
                stroke={theme.palette.text.secondary}
                strokeWidth={tick.major ? 2.2 : 1.3}
                opacity={tick.major ? 1 : 0.65}
              />
              {tick.label && showScaleNumbers && !small && (
                <text
                  x={tick.lx}
                  y={index === 0 || index === 4 * major ? 141 : tick.ly}
                  textAnchor={
                    index === 0
                      ? "start"
                      : index === 4 * major
                        ? "end"
                        : "middle"
                  }
                  dominantBaseline="central"
                  fill={theme.palette.text.secondary}
                  fontSize={size < 150 ? 18 : 15}
                  fontWeight={550}
                >
                  {scaleLabel(min + ((limit - min) * index) / (4 * major))}
                </text>
              )}
            </g>
          ))}
          {measured && (
            <g transform={`rotate(${start + ratio * sweep} 100 97)`}>
              <path
                d="M99 29H101L103 98H97Z"
                fill={theme.palette.text.primary}
              />
              <circle
                cx="100"
                cy="97"
                r="6"
                fill={theme.palette.text.primary}
              />
              <circle
                cx="100"
                cy="97"
                r="2.6"
                fill={theme.palette.background.paper}
              />
            </g>
          )}
        </Box>
        <Box sx={{ minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere" }}>
          {label && (
            <Typography
              sx={{
                fontSize: small ? 13 : 14,
                fontWeight: 570,
                color: "text.secondary",
                lineHeight: 1.4,
              }}
            >
              {label}
            </Typography>
          )}
          <Typography
            sx={{
              mt: 0.25,
              fontSize: small ? 15 : inline ? 22 : 25,
              fontWeight: 660,
              lineHeight: 1.25,
              letterSpacing: "-0.035em",
              color: !measured
                ? "text.secondary"
                : status === "warn" || status === "error"
                  ? accent
                  : "text.primary",
            }}
          >
            {reading}
          </Typography>
          {subtitle && (
            <Typography
              sx={{ color: "text.secondary", fontSize: 13, mt: 0.25 }}
            >
              {subtitle}
            </Typography>
          )}
        </Box>
      </Box>
    </InstrumentTooltip>
  );
}

export default PrecisionDial;
