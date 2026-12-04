import { useEffect, useState, type FormEvent } from "react"
import {
  fetchMatchDetails,
  type MatchPredictionSummary,
  type MatchEvent,
  type MatchDetails,
  type MatchLineupEntry,
  type MatchPlayer,
  type MatchStatistics,
} from "./api/matches"
import { EntityLink } from "./EntityNavigation"
import { ImageWithFallback } from "./utils/ImageWithFallback"
import { getSeasonLabel } from "./utils/seasonLabel"
import {
  deleteMatchPrediction,
  saveMatchPrediction,
} from "./api/predictions"
import type { AuthUser } from "./api/auth"

const statisticDefinitions: {
  key: keyof MatchStatistics
  label: string
  digits: number
  suffix?: string
}[] = [
  { key: "rendimiento_general", label: "Rendimiento general", digits: 2},
  { key: "rendimiento_ofensivo", label: "Rendimiento ofensivo", digits: 2},
  { key: "rendimiento_defensivo", label: "Rendimiento defensivo", digits: 2},
  { key: "xg", label: "Goles esperados (xG)", digits: 2 },
  { key: "xg_prematch", label: "xG previo al partido", digits: 2 },
  { key: "tiros_total", label: "Tiros totales", digits: 0 },
  { key: "tiros_a_puerta", label: "Tiros a puerta", digits: 0 },
  { key: "tiros_fuera", label: "Tiros fuera", digits: 0 },
  { key: "posesion", label: "Posesión", digits: 1, suffix: "%" },
  { key: "corners", label: "Córneres", digits: 0 },
  { key: "offsides", label: "Fueras de juego", digits: 0 },
  { key: "tarjetas_amarillas", label: "Tarjetas amarillas", digits: 0 },
  { key: "tarjetas_rojas", label: "Tarjetas rojas", digits: 0 },
  { key: "faltas", label: "Faltas", digits: 0 },
  { key: "ataques", label: "Ataques", digits: 0 },
  { key: "ataques_peligrosos", label: "Ataques peligrosos", digits: 0 },
]

type MatchSection = "alineacion" | "estadisticas" | "eventos" | "predicciones"

const matchSections: { id: MatchSection; label: string }[] = [
  { id: "alineacion", label: "Alineación" },
  { id: "estadisticas", label: "Estadísticas" },
  { id: "eventos", label: "Eventos" },
  { id: "predicciones", label: "Predicciones" },
]

const MAX_PREDICTED_GOALS = 32767

function formatStatistic(
  value: number | null,
  digits: number,
  suffix = "",
): string {
  if (value === null) return "—"
  return `${new Intl.NumberFormat("es-AR", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits
  }).format(value)}${suffix}`
}

function formatMatchDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("es-AR", {
        dateStyle: "full",
        timeStyle: "short",
      })
}

function statusLabel(match: MatchDetails): string {
  if (match.status === "EN_JUEGO") {
    return match.minute === null ? "EN VIVO" : `EN VIVO · ${match.minute_tag}`
  }
  return match.status.replace(/_/g, " ")
}

function TeamEmblem({
  name,
  image,
}: {
  name: string
  image: string
}) {
  return (
    <ImageWithFallback
      url={image}
      alt=""
      className="match-detail-team-emblem"
      fallback={<span className="match-detail-team-emblem-fallback">{name.slice(0, 1)}</span>}
    />
  )
}

function MatchContext({
  match,
  endpoint,
}: {
  match: MatchDetails
  endpoint: string
}) {
  const hasCoordinates =
    match.stadium.latitude !== null && match.stadium.longitude !== null

  return (
    <section className="match-detail-context" aria-label="Estadio y competición">
      <article className="match-detail-context-card">
        <div className="match-detail-context-heading">
          <span className="section-label">SEDE</span>
          <span aria-hidden="true">⌖</span>
        </div>
        <h2>{match.stadium.name || "Estadio no informado"}</h2>
        {hasCoordinates ? (
          <p>
            {match.stadium.latitude}, {match.stadium.longitude}
          </p>
        ) : (
          <p>El endpoint no informa coordenadas para este estadio.</p>
        )}
      </article>

      <article className="match-detail-context-card">
        <div className="match-detail-context-heading">
          <span className="section-label">COMPETICIÓN</span>
          <span aria-hidden="true">◈</span>
        </div>
        <div className="match-detail-competition">
          <ImageWithFallback
            url={match.competition.image}
            alt=""
            className="match-detail-competition-emblem"
            fallback={<span className="match-detail-competition-fallback">C</span>}
          />
          <div>
            <EntityLink
              kind="competicion"
              id={match.competition.id}
              className="match-detail-competition-link"
            >
              {match.competition.name}
            </EntityLink>
            <p>
              Temporada {getSeasonLabel(match.season.periodo)}
              {match.week !== null ? ` · Fecha ${match.week}` : ""}
            </p>
          </div>
        </div>
      </article>
    </section>
  )
}

function LineupPlayer({ entry }: { entry: MatchLineupEntry }) {
  const player = entry.player
  const displayName = player?.nickname || player?.name || "Jugador no disponible"
  const appearance = (() => {
    if (entry.minuteIn !== null && entry.minuteOut !== null) {
      return `${entry.minuteIn}′–${entry.minuteOut}′`
    }
    if (entry.minuteIn !== null) return `Desde ${entry.minuteIn}′`
    if (entry.minuteOut !== null) return `Hasta ${entry.minuteOut}′`
    return null
  })()

  return (
    <li className="match-lineup-player">
      <span className="match-lineup-number">{entry.number ?? "—"}</span>
      {player?.image ? (
        <ImageWithFallback
          url={player.image}
          alt=""
          className="match-lineup-avatar"
          fallback={<span className="match-lineup-avatar-fallback">{displayName.slice(0, 1)}</span>}
        />
      ) : (
        <span className="match-lineup-avatar-fallback">{displayName.slice(0, 1)}</span>
      )}
      <div className="match-lineup-player-info">
        {player ? (
          <EntityLink kind="jugador" id={player.id}>
            {displayName}
          </EntityLink>
        ) : (
          <strong>{displayName}</strong>
        )}
        <small>
          {[entry.position || null, appearance].filter(Boolean).join(" · ") || "Datos adicionales no informados"}
        </small>
      </div>
    </li>
  )
}

function TeamLineup({
  teamName,
  entries,
}: {
  teamName: string
  entries: MatchLineupEntry[]
}) {
  const starters = entries.filter((entry) => entry.starter)
  const substitutes = entries.filter((entry) => !entry.starter)

  function roster(title: string, players: MatchLineupEntry[]) {
    return (
      <section className="match-lineup-roster">
        <h4>
          {title}
          <span>{players.length}</span>
        </h4>
        {players.length ? (
          <ol>
            {players.map((entry, index) => (
              <LineupPlayer
                entry={entry}
                key={`${entry.player?.id ?? "unknown"}-${index}`}
              />
            ))}
          </ol>
        ) : (
          <p className="match-detail-data-note">
            {title === "Alineación inicial"
              ? "La API no informa titulares para este equipo."
              : "La API no informa suplentes para este equipo."}
          </p>
        )}
      </section>
    )
  }

  return (
    <article className="match-lineup-team">
      <h3>{teamName}</h3>
      {roster("Alineación inicial", starters)}
      {roster("Suplentes", substitutes)}
    </article>
  )
}

function MatchLineups({ match, endpoint }: {
  match: MatchDetails
  endpoint: string
}) {
  const hasLineups = match.lineups.home.length > 0 || match.lineups.away.length > 0

  return (
    <section className="match-detail-panel match-detail-lineups">
      <header className="match-detail-panel-heading">
        <div>
          <span className="section-label">PLANTELES DEL ENCUENTRO</span>
          <h2>Alineación y suplentes</h2>
        </div>
      </header>
      {!hasLineups && (
        <p className="match-detail-data-note">
          La API no tiene convocatorias registradas para este partido.
        </p>
      )}
      <div className="match-lineup-teams">
        <TeamLineup teamName={match.home.name} entries={match.lineups.home} />
        <TeamLineup teamName={match.away.name} entries={match.lineups.away} />
      </div>
    </section>
  )
}

function eventKind(event: MatchEvent): string {
  switch (event.typeCode.toLowerCase()) {
    case "goal":
      return "goal"
    case "own goal":
      return "own-goal"
    case "yellow":
      return "yellow-card"
    case "second yellow":
      return "second-yellow"
    case "red":
      return "red-card"
    case "substitution":
      return "substitution"
    case "penalty":
      return "penalty"
    default:
      return "other"
  }
}

function eventTitle(event: MatchEvent): string {
  switch (eventKind(event)) {
    case "goal":
      return "Gol"
    case "own-goal":
      return "Gol en contra"
    case "yellow-card":
      return "Tarjeta amarilla"
    case "second-yellow":
      return "Segunda tarjeta amarilla"
    case "red-card":
      return "Tarjeta roja"
    case "substitution":
      return "Sustitución"
    case "penalty":
      return "Penal"
    default:
      return event.type
  }
}

function EventPlayer({ player }: { player: MatchPlayer }) {
  return (
    <EntityLink kind="jugador" id={player.id} className="match-event-player">
      {player.nickname || player.name}
    </EntityLink>
  )
}

function MatchEventRow({ event }: { event: MatchEvent }) {
  const kind = eventKind(event)
  const isSubstitution = kind === "substitution"

  return (
    <li className={`match-event-row match-event-${kind}`}>
      <time className="match-event-minute">{event.minute}′</time>
      <span className="match-event-marker" aria-hidden="true">
        {kind === "goal" || kind === "own-goal"
          ? "GOL"
          : kind === "yellow-card"
            ? "A"
            : kind === "second-yellow"
              ? "2A"
              : kind === "red-card"
                ? "R"
                : kind === "substitution"
                  ? "↔"
                  : kind === "penalty"
                    ? "P"
                    : "·"}
      </span>
      <div className="match-event-description">
        <strong>{eventTitle(event).toUpperCase()}</strong>
        {isSubstitution ? (
          <p>
            {event.player ? (
              <>
                Entró <EventPlayer player={event.player} />
              </>
            ) : (
              "Jugador entrante no informado"
            )}
            {event.playerOut && (
              <>
                {" · salió "}
                <EventPlayer player={event.playerOut} />
              </>
            )}
          </p>
        ) : event.player ? (
          <p>
            <EventPlayer player={event.player} />
            {event.player.nickname && event.player.nickname !== event.player.name && (
              <span> · {event.player.name}</span>
            )}
          </p>
        ) : (
          <p>La API no informa el jugador asociado al evento.</p>
        )}
      </div>
    </li>
  )
}

function MatchEvents({ match, endpoint }: {
  match: MatchDetails
  endpoint: string
}) {
  const events = [...match.events].sort(
    (first, second) => first.minute - second.minute || first.id - second.id,
  )

  return (
    <section className="match-detail-panel match-detail-events">
      <header className="match-detail-panel-heading">
        <div>
          <span className="section-label">CRONOLOGÍA</span>
          <h2>Eventos del partido</h2>
        </div>
      </header>
      {events.length ? (
        <ol className="match-event-list">
          {events.reverse().map((event) => (
            <MatchEventRow event={event} key={event.id} />
          ))}
        </ol>
      ) : (
        <p className="match-detail-data-note">
          La API no tiene eventos registrados para este partido.
        </p>
      )}
    </section>
  )
}

function StatisticsComparison({ match, endpoint }: {
  match: MatchDetails
  endpoint: string
}) {
  const hasAnyStatistics = match.statistics.home !== null || match.statistics.away !== null

  return (
    <section className="match-detail-panel match-detail-statistics">
      <header className="match-detail-panel-heading">
        <div>
          <span className="section-label">COMPARATIVA</span>
          <h2>Estadísticas del partido</h2>
        </div>
      </header>

      {!hasAnyStatistics && (
        <p className="match-detail-data-note">
          La API no tiene estadísticas registradas para este partido.
        </p>
      )}

      <div className="match-stat-column-headings" aria-hidden="true">
        <strong>{match.home.name}</strong>
        <span>ESTADÍSTICA</span>
        <strong>{match.away.name}</strong>
      </div>

      <div className="match-stat-list">
        {statisticDefinitions.map(({ key, label, digits, suffix }) => {    
          const bigStat = key.includes('rendimiento_') ? (key.includes("general") ? '-bigger' : '-big') : ''

          const homeValue = match.statistics.home?.[key] ?? null
          const awayValue = match.statistics.away?.[key] ?? null
          const comparable = homeValue !== null && awayValue !== null && bigStat == ''
          let homeShare = 50
          if (homeValue !== null && awayValue !== null) {
            const total = homeValue + awayValue
            if (total > 0) homeShare = (homeValue / total) * 100
          }

          return (
            <div className="match-stat-row" key={key}>
              <strong className={`match-stat-home-value${bigStat}`}>
                {formatStatistic(homeValue, digits, suffix)}
              </strong>
              <div className="match-stat-middle">
                <span>{label}</span>
                <div
                  className={`match-stat-track${comparable ? "" : " match-stat-track-unavailable"}`}
                  aria-hidden="true"
                >
                  {comparable && (
                    <>
                      <i style={{ width: `${homeShare}%` }} />
                      <i style={{ width: `${100 - homeShare}%` }} />
                    </>
                  )}
                </div>
              </div>
              <strong className={`match-stat-away-value${bigStat}`}>
                {formatStatistic(awayValue, digits, suffix)}
              </strong>
            </div>
          )
        })}
      </div>
      <p className="match-detail-data-note">
        Las estadisticas de rendimiento son calculadas a base de porcentiles de
        la temporada, por lo que es posible que los valores no sean precisos
        si se aun jugado pocos partidos.
      </p>
    </section>
  )
}

function PredictionSummaryPanel({
  match,
  currentUser,
  authLoading,
  onRequestLogin,
  onPredictionChanged,
}: {
  match: MatchDetails
  currentUser: AuthUser | null
  authLoading: boolean
  onRequestLogin: () => void
  onPredictionChanged: () => Promise<void>
}) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [homeScore, setHomeScore] = useState("")
  const [awayScore, setAwayScore] = useState("")
  const isOpen = match.status === "PROGRAMADO"
  const isFinished =
    match.status === "FINALIZADO" &&
    match.score.home !== null &&
    match.score.away !== null

  useEffect(() => {
    const prediction = match.predictions.userPrediction
    setHomeScore(prediction ? String(prediction.homeScore) : "")
    setAwayScore(prediction ? String(prediction.awayScore) : "")
  }, [
    match.predictions.userPrediction?.id,
    match.predictions.userPrediction?.homeScore,
    match.predictions.userPrediction?.awayScore,
  ])

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (
      !/^\d+$/.test(homeScore) ||
      !/^\d+$/.test(awayScore) ||
      !Number.isSafeInteger(Number(homeScore)) ||
      !Number.isSafeInteger(Number(awayScore)) ||
      Number(homeScore) > MAX_PREDICTED_GOALS ||
      Number(awayScore) > MAX_PREDICTED_GOALS
    ) {
      setError("Ingresa goles enteros entre 0 y 32767 para ambos equipos.")
      return
    }

    setSubmitting(true)
    try {
      await saveMatchPrediction(
        match.id,
        Number(homeScore),
        Number(awayScore),
      )
      await onPredictionChanged()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "No se pudo guardar la predicción.",
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete() {
    const predictionId = match.predictions.userPrediction?.id
    if (predictionId === undefined) return

    setError(null)
    setSubmitting(true)
    try {
      await deleteMatchPrediction(predictionId)
      await onPredictionChanged()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "No se pudo eliminar la predicción.",
      )
    } finally {
      setSubmitting(false)
    }
  }

  const summary: MatchPredictionSummary = match.predictions
  const prediction = summary.userPrediction
  const distribution = summary.distribution
  const total = summary.totalPredictions
  const share = (value: number) => total ? (value / total) * 100 : 0
  const resultLabels: Record<"homeWin" | "draw" | "awayWin", string> = {
    homeWin: `Victoria de ${match.home.name}`,
    draw: "Empate",
    awayWin: `Victoria de ${match.away.name}`,
  }

  return (
    <section className="match-detail-panel match-predictions-panel">
      <header className="match-detail-panel-heading">
        <div>
          <span className="section-label">PRONÓSTICOS DEL ENCUENTRO</span>
          <h2>Predicciones</h2>
        </div>
      </header>

      <div className={`match-prediction-user${currentUser ? "" : " match-prediction-user-locked"}`}>
        <div className="match-prediction-user-content" aria-hidden={!currentUser}>
          <h2>Tu predicción</h2>
          {!isOpen && prediction ? (
            <p className="match-prediction-score-readonly">
              {match.home.name} <strong>{prediction.homeScore}</strong>
              <span>—</span>
              <strong>{prediction.awayScore}</strong> {match.away.name}
            </p>
          ) : !isOpen && !prediction ? (
            <p className="match-detail-data-note">
              No enviaste una predicción antes del cierre.
            </p>
          ) : null}

          {isOpen && (
            <form
              className="match-prediction-form"
              id="match-prediction-form"
              onSubmit={handleSave}
            >
              <label>
                {match.home.name}
                <input
                  aria-label={`Goles de ${match.home.name}`}
                  disabled={!currentUser || submitting}
                  inputMode="numeric"
                  max={MAX_PREDICTED_GOALS}
                  min={0}
                  onChange={(event) => setHomeScore(event.target.value)}
                  required
                  step={1}
                  type="number"
                  value={homeScore}
                />
              </label>
              <span aria-hidden="true">—</span>
              <label>
                {match.away.name}
                <input
                  aria-label={`Goles de ${match.away.name}`}
                  disabled={!currentUser || submitting}
                  inputMode="numeric"
                  max={MAX_PREDICTED_GOALS}
                  min={0}
                  onChange={(event) => setAwayScore(event.target.value)}
                  required
                  step={1}
                  type="number"
                  value={awayScore}
                />
              </label>
              {currentUser && (
                <div className="match-prediction-actions">
                  <button
                    className="match-prediction-save"
                    disabled={submitting}
                    type="submit"
                  >
                    {submitting
                      ? "Guardando..."
                      : prediction
                        ? "Actualizar predicción"
                        : "Guardar predicción"}
                  </button>
                  {prediction && (
                    <button
                      className="match-prediction-delete"
                      disabled={submitting}
                      onClick={(event) => {
                        event.preventDefault()
                        void handleDelete()
                      }}
                      type="button"
                    >
                      Eliminar
                    </button>
                  )}
                </div>
              )}
            </form>
          )}

          {isFinished && prediction && (
            <div className="match-prediction-outcome" aria-live="polite">
              <p>
                Resultado:{" "}
                <strong className={prediction.resultCorrect ? "prediction-correct" : "prediction-incorrect"}>
                  {prediction.resultCorrect ? "Correcto" : "Incorrecto"}
                </strong>
              </p>
              <p>
                Marcador:{" "}
                <strong className={prediction.scorelineCorrect ? "prediction-correct" : "prediction-incorrect"}>
                  {prediction.scorelineCorrect ? "Correcto" : "Incorrecto"}
                </strong>
              </p>
              <p>
                Puntos obtenidos: <strong>{prediction.points ?? "Pendientes"}</strong>
              </p>
            </div>
          )}

        </div>
        {!currentUser && (
          <button
            className="match-prediction-login-prompt"
            disabled={authLoading}
            onClick={onRequestLogin}
            type="button"
          >
            {authLoading
              ? "Comprobando sesión..."
              : "Inicia sesión para hacer tu predicción"}
          </button>
        )}
      </div>

      {error && <p className="match-prediction-error" role="alert">{error}</p>}
      <section className="match-prediction-overview" aria-label="Resumen de predicciones">
        <div className="match-prediction-overview-heading">
          <h3>Predicciones de la comunidad</h3>
          <strong>{total} {total === 1 ? "predicción" : "predicciones"}</strong>
        </div>
        {distribution && (
          <>
            <div
              className="match-prediction-distribution-bar"
              role="img"
              aria-label={`${distribution.homeWin} victorias locales, ${distribution.draw} empates, ${distribution.awayWin} victorias visitantes`}
            >
              <i className="prediction-home-share" style={{ width: `${share(distribution.homeWin)}%` }} />
              <i className="prediction-draw-share" style={{ width: `${share(distribution.draw)}%` }} />
              <i className="prediction-away-share" style={{ width: `${share(distribution.awayWin)}%` }} />
            </div>
            <div className="match-prediction-distribution-legend">
              {(["homeWin", "draw", "awayWin"] as const).map((outcome) => (
                <p key={outcome}>
                  <span className={`prediction-legend-dot prediction-legend-${outcome}`} />
                  <span>{resultLabels[outcome]}</span>
                  <strong>
                    {distribution[outcome]} ({share(distribution[outcome]).toFixed(0)}%)
                  </strong>
                </p>
              ))}
            </div>
          </>
        )}
        {isFinished && summary && (
          <div className="match-prediction-correct-counts">
            <p>
              Resultado correcto: <strong>{summary.correctResults}</strong>
            </p>
            <p>
              Marcador exacto: <strong>{summary.correctScorelines}</strong>
            </p>
          </div>
        )}
      </section>
    </section>
  )
}

export default function MatchDetailsPage({
  matchId,
  currentUser,
  authLoading,
  onRequestLogin,
}: {
  matchId: number
  currentUser: AuthUser | null
  authLoading: boolean
  onRequestLogin: (matchId: number) => void
}) {
  const [match, setMatch] = useState<MatchDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedSection, setSelectedSection] =
    useState<MatchSection>("estadisticas")
  const endpoint = `/api/partidos/partidos/${matchId}`

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setMatch(null)

    fetchMatchDetails(matchId)
      .then((result) => {
        if (!cancelled) setMatch(result)
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "No se pudo cargar el detalle del partido.",
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [matchId, currentUser?.id])

  async function refreshMatchDetails() {
    const updatedMatch = await fetchMatchDetails(matchId)
    setMatch(updatedMatch)
  }

  return (
    <div className="match-detail-page">
      <section className="match-detail-hero">
        <div className="content">
          <nav className="match-detail-breadcrumb" aria-label="Ruta de navegación">
            <EntityLink kind="partido">PARTIDOS</EntityLink>
            <span>/</span>
            <span>DETALLE</span>
          </nav>

          {loading ? (
            <p className="match-detail-loading" aria-live="polite">
              Cargando detalle del partido…
            </p>
          ) : error ? (
            <div className="match-detail-error" role="alert">
              <strong>No se pudo cargar el partido #{matchId}.</strong>
              <span>{error}</span>
            </div>
          ) : match ? (
            <>
              <div className="match-detail-title-row">
                <div>
                  <span className="section-label">DETALLE DEL ENCUENTRO</span>
                  <h1>{match.competition.name}</h1>
                </div>
              </div>

              <div className="match-detail-scoreboard">
                <div className="match-detail-team">
                  <TeamEmblem name={match.home.name} image={match.home.image} />
                  <span>LOCAL</span>
                  <EntityLink kind="equipo" id={match.home.id}>
                    {match.home.name}
                  </EntityLink>
                </div>

                <div className="match-detail-score">
                  <span className={`match-detail-status match-detail-status-${match.status.toLowerCase()}`}>
                    {statusLabel(match)}
                  </span>
                  <strong>
                    {match.score.home !== null && match.score.away !== null
                      ? `${match.score.home} — ${match.score.away}`
                      : "VS"}
                  </strong>
                  <time dateTime={match.date}>{formatMatchDate(match.date)}</time>
                </div>

                <div className="match-detail-team match-detail-team-away">
                  <TeamEmblem name={match.away.name} image={match.away.image} />
                  <span>VISITANTE</span>
                  <EntityLink kind="equipo" id={match.away.id}>
                    {match.away.name}
                  </EntityLink>
                </div>
              </div>
              <button
                className={`match-prediction-status ${match.status === "PROGRAMADO" ? "match-prediction-status-open" : ""}`}
                onClick={() => setSelectedSection("predicciones")}
                type="button"
              >
                {match.status === "PROGRAMADO"
                  ? "Predicciones abiertas · Haz tu pronóstico"
                  : "Predicciones cerradas"}
              </button>
            </>
          ) : null}
        </div>
      </section>

      {match && (
        <div className="content match-detail-content">
          <div
            className="match-detail-tabs"
            role="group"
            aria-label="Secciones del partido"
          >
            {matchSections.map(({ id, label }) => (
              <button
                aria-controls={`match-detail-panel-${match.id}`}
                aria-pressed={selectedSection === id}
                className={selectedSection === id ? "selected" : ""}
                key={id}
                onClick={() => setSelectedSection(id)}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
          <div
            aria-label={matchSections.find(({ id }) => id === selectedSection)?.label}
            className="match-detail-selected-panel"
            id={`match-detail-panel-${match.id}`}
          >
            {selectedSection === "alineacion" ? (
              <MatchLineups match={match} endpoint={endpoint} />
            ) : selectedSection === "eventos" ? (
              <MatchEvents match={match} endpoint={endpoint} />
            ) : selectedSection === "predicciones" ? (
              <PredictionSummaryPanel
                authLoading={authLoading}
                currentUser={currentUser}
                match={match}
                onRequestLogin={() => onRequestLogin(match.id)}
                onPredictionChanged={refreshMatchDetails}
              />
            ) : (
              <StatisticsComparison match={match} endpoint={endpoint} />
            )}
          </div>
          <MatchContext match={match} endpoint={endpoint} />
        </div>
      )}
    </div>
  )
}
