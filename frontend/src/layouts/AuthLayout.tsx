import { Outlet } from "react-router-dom";
import { Box, Typography } from "@mui/material";
import ColorModeButton from "../components/ColorModeButton";
import Logo, { SharedOxygen } from "../components/Logo";

export default function AuthLayout() {
  return (
    <Box
      sx={{
        width: "100%",
        minHeight: "100dvh",
        bgcolor: "background.paper",
        display: "grid",
        gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
        gridTemplateRows: { xs: "auto 1fr", md: "1fr" },
      }}
    >
      <Box
        component="aside"
        sx={{
          position: "relative",
          display: "grid",
          alignItems: "center",
          color: "#f8fbff",
          background:
            "radial-gradient(ellipse at 55% 45%, #113e89 0%, #0a2252 43%, #06152f 82%)",
          "&::before": {
            content: '""',
            position: "absolute",
            inset: 0,
            backgroundImage:
              "radial-gradient(#8bc4ff35 0.8px, transparent 1px)",
            backgroundSize: "22px 22px",
            maskImage:
              "linear-gradient(transparent, black 30%, black 62%, transparent)",
          },
        }}
      >
        <Box
          sx={{
            position: { xs: "relative", md: "absolute" },
            top: 0,
            left: 0,
            right: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            px: { xs: 3, md: 5 },
            py: { xs: 2, md: 4 },
          }}
        >
          <SharedOxygen />
          <Box sx={{ display: { md: "none" } }}>
            <ColorModeButton />
          </Box>
        </Box>
        <Box
          sx={{
            display: { xs: "none", md: "flex" },
            position: "relative",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            pt: 12,
            pb: 9,
          }}
        >
          <Box
            aria-hidden="true"
            sx={{
              width: "min(96%, 76vh, 720px)",
              aspectRatio: "640 / 450",
              display: "grid",
              placeItems: "center",
              background: "url(/document-orbit.svg) center / contain no-repeat",
            }}
          >
            <Box
              component="img"
              src="/favicon.svg"
              alt=""
              sx={{
                width: "46%",
                filter:
                  "drop-shadow(0 25px 18px #010f48a6) drop-shadow(0 0 28px #227eff66)",
              }}
            />
          </Box>
          <Typography
            component="p"
            sx={{
              mt: 3,
              px: 2,
              fontSize: "clamp(1.8rem, 2.75vw, 2.85rem)",
              fontWeight: 650,
              letterSpacing: "-0.045em",
              lineHeight: 1.17,
            }}
          >
            Answers you can{" "}
            <Box component="span" sx={{ color: "#83d7ff" }}>
              trace.
            </Box>
          </Typography>
          <Typography
            sx={{
              mt: 1.75,
              px: 3,
              color: "#bdcfea",
              maxWidth: 470,
              fontSize: "1.025rem",
              textWrap: "balance",
            }}
          >
            Ask questions across your documents and see the sources behind each
            answer.
          </Typography>
        </Box>
      </Box>

      <Box
        component="main"
        sx={{
          display: "flex",
          flexDirection: "column",
          minWidth: 0,
          px: { xs: 3, sm: 5 },
          pt: { xs: 2, md: 3 },
          pb: 2,
          "@media (max-height: 680px)": { pt: 1, pb: 1 },
        }}
      >
        <Box
          sx={{
            display: { xs: "none", md: "block" },
            alignSelf: "flex-end",
            color: "text.secondary",
          }}
        >
          <ColorModeButton />
        </Box>
        <Box sx={{ width: "100%", maxWidth: 406, m: "auto", py: 1.5 }}>
          <Box sx={{ mb: { xs: 3, md: 4 }, display: "flex" }}>
            <Logo size="large" />
          </Box>
          <Outlet />
        </Box>
        <Typography
          component="footer"
          variant="caption"
          color="text.secondary"
          textAlign="center"
          sx={{ pt: 2 }}
        >
          © {new Date().getFullYear()} Shared Oxygen, LLC.
        </Typography>
      </Box>
    </Box>
  );
}
