import { useState, type ReactNode } from "react";
import {
  Box,
  IconButton,
  InputAdornment,
  TextField,
  Typography,
  type TextFieldProps,
} from "@mui/material";
import { VisibilityOffOutlined, VisibilityOutlined } from "@mui/icons-material";

type AuthFieldProps = Pick<
  TextFieldProps,
  | "type"
  | "placeholder"
  | "autoComplete"
  | "value"
  | "onChange"
  | "children"
  | "required"
> & { name: string; label: string; icon?: ReactNode };

export default function AuthField({
  name,
  label,
  icon,
  type,
  children,
  ...props
}: AuthFieldProps) {
  const [visible, setVisible] = useState(false);
  const id = `auth-${name}`;
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography
        component="label"
        htmlFor={id}
        sx={{ display: "block", fontSize: 14, fontWeight: 570, mb: 0.75 }}
      >
        {label}
      </Typography>
      <TextField
        {...props}
        fullWidth
        variant="outlined"
        id={id}
        name={name}
        type={visible ? "text" : type}
        select={Boolean(children)}
        SelectProps={children ? { native: true } : undefined}
        InputProps={{
          startAdornment: icon && (
            <InputAdornment position="start">{icon}</InputAdornment>
          ),
          endAdornment: type === "password" && (
            <InputAdornment position="end">
              <IconButton
                edge="end"
                aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
                onClick={() => setVisible(!visible)}
                onMouseDown={(event) => event.preventDefault()}
              >
                {visible ? (
                  <VisibilityOffOutlined fontSize="small" />
                ) : (
                  <VisibilityOutlined fontSize="small" />
                )}
              </IconButton>
            </InputAdornment>
          ),
          sx: {
            height: 49,
            fontSize: { xs: 16, sm: 15 },
            "& .MuiInputAdornment-root, & .MuiIconButton-root": {
              color: "text.secondary",
            },
            "& input::placeholder": { color: "text.secondary", opacity: 0.84 },
          },
        }}
      >
        {children}
      </TextField>
    </Box>
  );
}
