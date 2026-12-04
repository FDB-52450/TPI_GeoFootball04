const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"
).replace(/\/+$/, "")
const PREDICTIONS_ENDPOINT = `${API_BASE_URL}/api/usuarios/predicciones`
const CSRF_ENDPOINT = `${API_BASE_URL}/api/usuarios/csrf/`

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
    const detail =
      isRecord(payload) && typeof payload.detail === "string"
        ? payload.detail
        : `El servidor respondió con HTTP ${response.status}.`
    throw new Error(detail)
  }

  if (!isRecord(payload)) {
    throw new Error("El servidor devolvió una respuesta de predicciones no válida.")
  }
  return payload
}

async function fetchCsrfToken(): Promise<string> {
  const response = await fetch(CSRF_ENDPOINT, { credentials: "include" })
  const payload = await readJson(response)
  if (typeof payload.csrfToken !== "string") {
    throw new Error("El servidor no devolvió un token CSRF.")
  }
  return payload.csrfToken
}

export async function saveMatchPrediction(
  matchId: number,
  homeScore: number,
  awayScore: number,
): Promise<void> {
  if (
    !Number.isSafeInteger(homeScore) ||
    homeScore < 0 ||
    !Number.isSafeInteger(awayScore) ||
    awayScore < 0
  ) {
    throw new Error("Los goles deben ser números enteros no negativos.")
  }

  const params = new URLSearchParams({
    goles_local: String(homeScore),
    goles_vis: String(awayScore),
  })
  const response = await fetch(
    `${PREDICTIONS_ENDPOINT}/partido/${matchId}/?${params.toString()}`,
    {
      method: "PUT",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": await fetchCsrfToken(),
      },
      body: "{}",
    },
  )
  await readJson(response)
}

export async function deleteMatchPrediction(predictionId: number): Promise<void> {
  const response = await fetch(
    `${PREDICTIONS_ENDPOINT}/${predictionId}/`,
    {
      method: "DELETE",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": await fetchCsrfToken(),
      },
      body: "{}",
    },
  )
  await readJson(response)
}
