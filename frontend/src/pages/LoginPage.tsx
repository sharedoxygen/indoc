import { useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, Link, Typography } from "@mui/material";
import { ArrowForward, LockOutlined, MailOutline } from "@mui/icons-material";
import AuthField from "../components/AuthField";
import { useAppDispatch, useAppSelector } from "../hooks/redux";
import { login, clearError } from "../store/slices/authSlice";

export default function LoginPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((state) => state.auth);
  const [formData, setFormData] = useState({ username: "", password: "" });

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [event.target.name]: event.target.value });
    if (error) dispatch(clearError());
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = await dispatch(login(formData));
    if (login.fulfilled.match(result)) navigate("/dashboard");
  };

  return (
    <>
      <Typography variant="h1">Sign in</Typography>
      <Typography color="text.secondary" sx={{ mt: 0.75, mb: 3.5 }}>
        Welcome back to your workspace.
      </Typography>
      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: "grid", gap: 2.5 }}
      >
        {error && <Alert severity="error">{String(error)}</Alert>}
        <AuthField
          label="Email or username"
          name="username"
          autoComplete="username"
          required
          placeholder="Email or username"
          icon={<MailOutline fontSize="small" />}
          value={formData.username}
          onChange={handleChange}
        />
        <AuthField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="Enter your password"
          icon={<LockOutlined fontSize="small" />}
          value={formData.password}
          onChange={handleChange}
        />
        <Button
          type="submit"
          variant="contained"
          size="large"
          disabled={isLoading}
          sx={{ mt: 0.75 }}
          endIcon={<ArrowForward />}
        >
          {isLoading ? "Signing in…" : "Sign in"}
        </Button>
      </Box>
      <Typography
        color="text.secondary"
        textAlign="center"
        sx={{ mt: 3, fontSize: 14 }}
      >
        New to inDoc?{" "}
        <Link
          component={RouterLink}
          to="/register"
          underline="hover"
          fontWeight={620}
        >
          Sign up
        </Link>
      </Typography>
      <Typography
        variant="caption"
        component="p"
        color="text.secondary"
        textAlign="center"
        sx={{ mt: 3.5, pt: 2.5, borderTop: 1, borderColor: "divider" }}
      >
        By signing in, you agree to our terms.
      </Typography>
    </>
  );
}
