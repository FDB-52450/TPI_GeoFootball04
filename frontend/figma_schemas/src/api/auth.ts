const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"
).replace(/\/+$/, "")
const AUTH_ENDPOINT = `${API_BASE_URL}/api/usuarios`

export type AuthUser = {
  id: number
  username: string
  email: string
}

let csrfToken: string | null = null

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    if (!response.ok) {
      throw new Error(`El servidor respondió con HTTP ${response.status}.`)
    }
    throw new Error("El servidor devolvió una respuesta JSON no válida.")
  }

  if (!response.ok) {
    const detail = isRecord(payload) && typeof payload.detail === "string"
      ? payload.detail
      : null
    const errors =
      isRecord(payload) && Array.isArray(payload.errors)
        ? payload.errors.filter(
            (error): error is string => typeof error === "string",
          )
        : []
    const message =
      detail ||
      errors.join(" ") ||
      `El servidor respondió con HTTP ${response.status}.`
    throw new Error(message)
  }

  if (!isRecord(payload)) {
    throw new Error("El servidor devolvió una respuesta no válida.")
  }
  return payload
}

function parseUser(value: unknown): AuthUser {
  if (
    !isRecord(value) ||
    typeof value.id !== "number" ||
    typeof value.username !== "string" ||
    typeof value.email !== "string"
  ) {
    throw new Error("La respuesta del usuario no es válida.")
  }
  return { id: value.id, username: value.username, email: value.email }
}

async function fetchCsrfToken(): Promise<string> {
  const response = await fetch(`${AUTH_ENDPOINT}/csrf/`, {
    credentials: "include",
  })
  const payload = await readJson(response)
  if (typeof payload.csrfToken !== "string") {
    throw new Error("El servidor no devolvió un token CSRF.")
  }
  csrfToken = payload.csrfToken
  return csrfToken
}

async function postAuth(
  path: string,
  data?: Record<string, string>,
): Promise<Record<string, unknown>> {
  const token = csrfToken ?? (await fetchCsrfToken())
  const response = await fetch(`${AUTH_ENDPOINT}/${path}/`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRFToken": token,
    },
    ...(data ? { body: JSON.stringify(data) } : {}),
  })
  const payload = await readJson(response)
  if (typeof payload.csrfToken === "string") {
    csrfToken = payload.csrfToken
  }
  return payload
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  await fetchCsrfToken()
  const response = await fetch(`${AUTH_ENDPOINT}/session/`, {
    credentials: "include",
  })
  const payload = await readJson(response)

  if (payload.authenticated === false && payload.user === null) return null
  if (payload.authenticated !== true) {
    throw new Error("El estado de sesión devuelto por el servidor no es válido.")
  }
  return parseUser(payload.user)
}

export async function loginUser(
  username: string,
  password: string,
): Promise<AuthUser> {
  const payload = await postAuth("login", { username, password })
  return parseUser(payload.user)
}

export async function registerUser(
  username: string,
  email: string,
  password: string,
): Promise<AuthUser> {
  const payload = await postAuth("register", { username, email, password })
  return parseUser(payload.user)
}

export async function logoutUser(): Promise<void> {
  await postAuth("logout")
}
