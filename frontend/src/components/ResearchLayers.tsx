import { Box } from "@mui/material";

/** An exploded view of the three document layers in the inDoc mark. */
export default function ResearchLayers() {
  return (
    <Box
      component="svg"
      aria-hidden="true"
      viewBox="0 0 420 320"
      fill="none"
      sx={{
        position: "absolute",
        right: 0,
        top: "50%",
        transform: "translateY(-50%)",
        width: "33%",
        maxHeight: "100%",
        display: { xs: "none", md: "block" },
        pointerEvents: "none",
      }}
    >
      <g stroke="#5795cf" strokeOpacity=".24" strokeWidth=".8">
        <path d="M4 124 354 299M4 185 375 0M50 320 418 136M80 0 418 169M0 226 410 21M0 90 410 295M210 0V320" />
        <path d="M62 60V260M358 60V260M20 160H400" strokeDasharray="3 6" />
      </g>
      <g strokeLinejoin="round">
        {[2, 1, 0].map((layer) => (
          <g key={layer} transform={`translate(210 ${105 + 55 * layer})`}>
            <path
              d="M-148 0V8Q-148 12-139 16L-12 80Q0 86 12 80L139 16Q148 12 148 8V0"
              fill="#184379"
              stroke="#377fe2"
            />
            <path
              d="M-139 -7 -12 -71Q0 -77 12 -71L139 -7Q157 0 139 8L12 72Q0 78-12 72L-139 8Q-157 0-139-7Z"
              fill={layer ? "#102e53" : "#18487b"}
              fillOpacity=".88"
              stroke={layer ? "#4489f5" : "#71c9ff"}
              strokeWidth="1.6"
            />
            <path
              d="M-118 6 -10 60Q0 65 10 60L118 6"
              stroke="#72b9ff"
              strokeOpacity=".5"
            />
          </g>
        ))}
        <g transform="matrix(.92 .46 -.92 .46 210 105)" strokeLinecap="round">
          <path
            d="M-52 -46H22 M-52 -22H52 M-52 0H15 M-52 22H2 M-52 44H28"
            stroke="#9ddcff"
            strokeWidth="5"
          />
          <circle
            cx="36"
            cy="11"
            r="24"
            stroke="#65e1fc"
            strokeWidth="5"
            fill="#173f70"
          />
          <path d="m54 29 19 19" stroke="#65e1fc" strokeWidth="7" />
        </g>
        <path
          d="M62 105V215M358 105V215M210 180V290"
          stroke="#82c6ff"
          strokeDasharray="2 5"
        />
        <g fill="#83d6ff">
          <circle cx="62" cy="105" r="3" />
          <circle cx="358" cy="160" r="3" />
          <circle cx="210" cy="290" r="3" />
        </g>
      </g>
    </Box>
  );
}
