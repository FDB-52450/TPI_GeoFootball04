const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"
).replace(/\/+$/, "")
const PREDICTIONS_ENDPOINT = `${API_BASE_URL}/api/usuarios/predicciones`
const CSRF_ENDPOINT = `${API_BASE_URL}/api/usuarios/csrf/`

export type UserPrediction = {
  id: number
  match: {
    id: number
    homeTeam: {
      id: number
      name: string
      image: string | null
    }
    awayTeam: {
      id: number
      name: string
      image: string | null
    }
    homeScore: number | null
    awayScore: number | null
    status: string
    date: string
  }
  homeScore: number | null
  awayScore: number | null
  points: number | null
}

export type UserPredictions = {
  totalPredictions: number
  totalPoints: number
  recentPredictions: UserPrediction[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function requiredRecord(value: unknown, field: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`El campo "${field}" de predicciones no es válido.`)
  }
  return value
}

function requiredNumber(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`El campo "${field}" de predicciones no es válido.`)
  }
  return value
}

function nullableNumber(value: unknown, field: string): number | null {
  return value === null ? null : requiredNumber(value, field)
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string") {
    throw new Error(`El campo "${field}" de predicciones no es válido.`)
  }
  return value
}

function nullableString(value: unknown, field: string): string | null {
  return value === null ? null : requiredString(value, field)
}

function parseUserPrediction(value: unknown): UserPrediction {
  const prediction = requiredRecord(value, "ultimas_predicciones[]")
  const match = requiredRecord(prediction.partido, "partido")
  const homeTeam = requiredRecord(match.equipo_local, "partido.equipo_local")
  const awayTeam = requiredRecord(
    match.equipo_visitante,
    "partido.equipo_visitante",
  )

  return {
    id: requiredNumber(prediction.id, "id"),
    match: {
      id: requiredNumber(match.id, "partido.id"),
      homeTeam: {
        id: requiredNumber(homeTeam.id, "partido.equipo_local.id"),
        name: requiredString(homeTeam.nombre, "partido.equipo_local.nombre"),
        image: nullableString(
          homeTeam.imagen,
          "partido.equipo_local.imagen",
        ),
      },
      awayTeam: {
        id: requiredNumber(awayTeam.id, "partido.equipo_visitante.id"),
        name: requiredString(
          awayTeam.nombre,
          "partido.equipo_visitante.nombre",
        ),
        image: nullableString(
          awayTeam.imagen,
          "partido.equipo_visitante.imagen",
        ),
      },
      homeScore: nullableNumber(match.goles_local, "partido.goles_local"),
      awayScore: nullableNumber(
        match.goles_visitante,
        "partido.goles_visitante",
      ),
      status: requiredString(match.estado, "partido.estado"),
      date: requiredString(match.fecha, "partido.fecha"),
    },
    homeScore: nullableNumber(prediction.goles_local, "goles_local"),
    awayScore: nullableNumber(
      prediction.goles_visitante,
      "goles_visitante",
    ),
    points: nullableNumber(prediction.puntos, "puntos"),
  }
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

export async function fetchUserPredictions(
  count = 20,
): Promise<UserPredictions> {
  const params = new URLSearchParams({ count: String(count) })
  const response = await fetch(`${PREDICTIONS_ENDPOINT}/?${params}`, {
    credentials: "include",
  })
  const payload = await readJson(response)
  const data = requiredRecord(payload.predicciones, "predicciones")
  if (!Array.isArray(data.ultimas_predicciones)) {
    throw new Error("La lista de predicciones no es válida.")
  }

  return {
    totalPredictions: requiredNumber(
      data.total_predicciones,
      "total_predicciones",
    ),
    totalPoints: requiredNumber(data.total_puntos, "total_puntos"),
    recentPredictions: data.ultimas_predicciones.map(parseUserPrediction),
  }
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
