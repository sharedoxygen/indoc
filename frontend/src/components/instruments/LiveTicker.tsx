import { Box, Typography } from "@mui/material";
import { InstrumentTooltip, type InstrumentHelpProp } from "./InstrumentHelp";

interface LiveTickerProps {
  value: string | number;
  label?: string;
  accent?: string;
  live?: boolean;
  help?: InstrumentHelpProp;
}

export function LiveTicker({
  value,
  label,
  accent,
  live = true,
  help,
}: LiveTickerProps) {
  return (
    <InstrumentTooltip help={help} placement="bottom">
      <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
        {live && (
          <Box
            sx={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              bgcolor: accent ?? "success.main",
            }}
          />
        )}
        <Box>
          {label && (
            <Typography
              sx={{ fontSize: 13, fontWeight: 530, color: "text.secondary" }}
            >
              {label}
            </Typography>
          )}
          <Typography
            sx={{
              fontSize: 18,
              fontVariantNumeric: "tabular-nums",
              fontWeight: 650,
              lineHeight: 1.35,
            }}
          >
            {value}
          </Typography>
        </Box>
      </Box>
    </InstrumentTooltip>
  );
}

export default LiveTicker;
