import { useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, Link, Typography } from "@mui/material";
import { ArrowForward } from "@mui/icons-material";
import AuthField from "../components/AuthField";
import { useAppDispatch, useAppSelector } from "../hooks/redux";
import { register, clearError } from "../store/slices/authSlice";

export default function RegisterPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((state) => state.auth);
  const [formData, setFormData] = useState({
    email: "",
    username: "",
    full_name: "",
    password: "",
    confirmPassword: "",
    role: "Viewer",
  });
  const [validationError, setValidationError] = useState("");

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [event.target.name]: event.target.value });
    setValidationError("");
    if (error) dispatch(clearError());
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { confirmPassword, ...account } = formData;
    if (account.password !== confirmPassword) {
      setValidationError("Passwords do not match");
      return;
    }
    if (account.password.length < 8) {
      setValidationError("Password must be at least 8 characters");
      return;
    }
    const result = await dispatch(register(account));
    if (register.fulfilled.match(result)) navigate("/login");
  };

  return (
    <>
      <Typography variant="h1" sx={{ mb: 3 }}>
        Create account
      </Typography>
      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: "grid", gap: 1.75 }}
      >
        {(error || validationError) && (
          <Alert severity="error">{String(error || validationError)}</Alert>
        )}
        <AuthField
          label="Full name"
          name="full_name"
          autoComplete="name"
          required
          value={formData.full_name}
          onChange={handleChange}
        />
        <AuthField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={formData.email}
          onChange={handleChange}
        />
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "minmax(0, 1fr) 40%",
              sm: "repeat(2, minmax(0, 1fr))",
            },
            gap: 1.75,
          }}
        >
          <AuthField
            label="Username"
            name="username"
            autoComplete="username"
            required
            value={formData.username}
            onChange={handleChange}
          />
          <AuthField
            label="Role"
            name="role"
            value={formData.role}
            onChange={handleChange}
          >
            <option value="Viewer">Viewer</option>
            <option value="Uploader">Uploader</option>
          </AuthField>
        </Box>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { sm: "repeat(2, minmax(0, 1fr))" },
            gap: 1.75,
          }}
        >
          <AuthField
            label="Password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            placeholder="8+ characters"
            value={formData.password}
            onChange={handleChange}
          />
          <AuthField
            label="Confirm password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            value={formData.confirmPassword}
            onChange={handleChange}
          />
        </Box>
        <Button
          type="submit"
          variant="contained"
          size="large"
          disabled={isLoading}
          sx={{ mt: 1 }}
          endIcon={<ArrowForward />}
        >
          {isLoading ? "Creating account…" : "Sign up"}
        </Button>
      </Box>
      <Typography
        color="text.secondary"
        textAlign="center"
        sx={{ mt: 2.5, fontSize: 14 }}
      >
        Already have an account?{" "}
        <Link
          component={RouterLink}
          to="/login"
          underline="hover"
          fontWeight={620}
        >
          Sign in
        </Link>
      </Typography>
    </>
  );
}
