import { useState, type FormEvent } from "react"
import {
  loginUser,
  registerUser,
  type AuthUser,
} from "./api/auth"

type AuthPageProps = {
  onAuthenticated: (user: AuthUser) => void
}

type AuthMode = "login" | "register"

export default function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>("login")
  const [username, setUsername] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      const user =
        mode === "login"
          ? await loginUser(username, password)
          : await registerUser(username, email, password)
      onAuthenticated(user)
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "No se pudo completar la solicitud.",
      )
    } finally {
      setSubmitting(false)
    }
  }

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode)
    setError(null)
  }

  return (
    <section className="auth-page">
      <div className="auth-card">
        <span className="section-label">GEOFOOTBALL</span>
        <h1>{mode === "login" ? "Iniciar sesión" : "Crear cuenta"}</h1>
        <p className="auth-intro">
          {mode === "login"
            ? "Inicia sesión para continuar."
            : "Regístrate para crear tu cuenta."}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Usuario
            <input
              autoComplete="username"
              name="username"
              onChange={(event) => setUsername(event.target.value)}
              required
              value={username}
            />
          </label>

          {mode === "register" && (
            <label>
              Correo electrónico (opcional)
              <input
                autoComplete="email"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                value={email}
              />
            </label>
          )}

          <label>
            Contraseña
            <input
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              name="password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <button className="auth-submit" disabled={submitting} type="submit">
            {submitting
              ? "Procesando..."
              : mode === "login"
                ? "Iniciar sesión"
                : "Registrarse"}
          </button>
        </form>

        <p className="auth-switch">
          {mode === "login" ? "¿No tienes una cuenta?" : "¿Ya tienes cuenta?"}
          <button
            onClick={() => changeMode(mode === "login" ? "register" : "login")}
            type="button"
          >
            {mode === "login" ? "Regístrate" : "Inicia sesión"}
          </button>
        </p>
      </div>
    </section>
  )
}
