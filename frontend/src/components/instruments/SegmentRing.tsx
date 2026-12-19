import { Box, Typography, useTheme } from "@mui/material";
import { describeArc } from "./instrumentGeometry";
import { InstrumentTooltip, type InstrumentHelpProp } from "./InstrumentHelp";

export type SegmentStatus = "pending" | "active" | "complete" | "failed";
export interface RingSegment {
  key: string;
  label: string;
  status: SegmentStatus;
  value?: number;
  help?: InstrumentHelpProp;
}

interface SegmentRingProps {
  segments: RingSegment[];
  size?: number;
  centerLabel?: string;
  centerValue?: string;
  showLegend?: boolean;
  help?: InstrumentHelpProp;
}

export function SegmentRing({
  segments,
  size = 160,
  centerLabel,
  centerValue,
  showLegend = true,
  help,
}: SegmentRingProps) {
  const { palette } = useTheme();
  const colors = {
    complete: palette.success.main,
    active: palette.primary.main,
    failed: palette.error.main,
    pending: palette.divider,
  };
  const sweep = 360 / Math.max(segments.length, 1);
  return (
    <Box sx={{ width: "100%", maxWidth: size + 90 }}>
      <InstrumentTooltip help={help}>
        <Box
          sx={{
            position: "relative",
            width: size,
            maxWidth: "100%",
            mx: "auto",
          }}
        >
          <svg
            viewBox="0 0 120 120"
            width="100%"
            aria-hidden="true"
            style={{ display: "block" }}
          >
            {segments.map((segment, index) => (
              <path
                key={segment.key}
                d={describeArc(
                  60,
                  60,
                  53,
                  index * sweep + 1.5,
                  (index + 1) * sweep - 1.5,
                )}
                stroke={colors[segment.status]}
                strokeWidth={7}
                fill="none"
              />
            ))}
          </svg>
          <Box
            sx={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeContent: "center",
              textAlign: "center",
            }}
          >
            <Typography
              sx={{
                fontSize: 24,
                fontWeight: 660,
                fontVariantNumeric: "tabular-nums",
                lineHeight: 1.2,
              }}
            >
              {centerValue}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {centerLabel}
            </Typography>
          </Box>
        </Box>
      </InstrumentTooltip>
      {showLegend &&
        segments.map((segment) => (
          <InstrumentTooltip
            key={segment.key}
            help={segment.help}
            placement="left"
          >
            <Box
              sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.6 }}
            >
              <Box
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  bgcolor: colors[segment.status],
                }}
              />
              <Typography variant="body2" sx={{ flex: 1 }}>
                {segment.label}
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                  textTransform: "capitalize",
                }}
              >
                {segment.value ?? segment.status}
              </Typography>
            </Box>
          </InstrumentTooltip>
        ))}
    </Box>
  );
}

export default SegmentRing;
