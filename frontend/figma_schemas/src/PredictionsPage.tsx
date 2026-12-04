import { useEffect, useState } from "react"
import {
  fetchUserPredictions,
  type UserPredictions,
  type UserPrediction,
} from "./api/predictions"
import { EntityLink } from "./EntityNavigation"
import { ImageWithFallback } from "./utils/ImageWithFallback"

function formatMatchDate(value: string): { date: string; time: string } {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return { date: value, time: "" }

  return {
    date: date.toLocaleDateString("es-ES", {
      day: "numeric",
      month: "numeric",
      year: "numeric",
    }),
    time: date.toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  }
}

function formatMatchStatus(value: string): string {
  return value.replace(/_/g, " ")
}

function PredictionMatch({ prediction }: { prediction: UserPrediction }) {
  const { match } = prediction
  const hasScore = match.homeScore !== null && match.awayScore !== null
  const matchDate = formatMatchDate(match.date)
  const isUpcoming = match.status === "PROGRAMADO"

  return (
    <div className="user-prediction-match">
      <div className="user-prediction-fixture">
        <div className="fixture-date">
          <strong>{matchDate.date}</strong>
          <span>{matchDate.time}</span>
        </div>
        <EntityLink
          className="fixture-team fixture-home user-prediction-team-link"
          kind="equipo"
          id={match.homeTeam.id}
        >
          <ImageWithFallback
            alt=""
            className="user-prediction-team-image"
            url={match.homeTeam.image}
            fallback={
              <span className="user-prediction-team-fallback">
                {match.homeTeam.name.slice(0, 1)}
              </span>
            }
          />
          <strong>{match.homeTeam.name}</strong>
        </EntityLink>
        <div className={`fixture-result user-prediction-match-detail${isUpcoming ? " fixture-upcoming" : ""}`}>
          <strong>
            {hasScore && !isUpcoming
              ? `${match.homeScore} — ${match.awayScore}`
              : "vs"}
          </strong>
          <span>{formatMatchStatus(match.status)}</span>
            <EntityLink
          className={'fixture-details-link predictions-match-link'}
          kind="partido"
          id={match.id}
          title="Ver detalle del partido"
        > 
          Ver detalle
        </EntityLink>
        </div>
        <EntityLink
          className="fixture-team fixture-away user-prediction-team-link"
          kind="equipo"
          id={match.awayTeam.id}
        >
          <ImageWithFallback
            alt=""
            className="user-prediction-team-image"
            url={match.awayTeam.image}
            fallback={
              <span className="user-prediction-team-fallback">
                {match.awayTeam.name.slice(0, 1)}
              </span>
            }
          />
          <strong>{match.awayTeam.name}</strong>
        </EntityLink>
      </div>
    </div>
  )
}

export default function PredictionsPage() {
  const [data, setData] = useState<UserPredictions | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetchUserPredictions()
      .then((result) => {
        if (active) setData(result)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "No se pudieron cargar tus predicciones.",
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  return (
    <section className="user-predictions-page">
      <div className="content">
        <header className="user-predictions-heading">
          <p className="eyebrow">TU ACTIVIDAD</p>
          <h1>Mis predicciones</h1>
          <p>Revisa tus pronósticos y los puntos que has obtenido.</p>
        </header>

        {error && <p className="user-predictions-error" role="alert">{error}</p>}
        {loading && (
          <p className="user-predictions-message" aria-live="polite">
            Cargando tus predicciones…
          </p>
        )}

        {data && (
          <>
            <section className="user-predictions-stats" aria-label="Resumen">
              <article>
                <span>Predicciones</span>
                <strong>{data.totalPredictions}</strong>
              </article>
              <article>
                <span>Puntos totales</span>
                <strong>{data.totalPoints}</strong>
              </article>
            </section>

            <section className="user-predictions-list">
              <div className="user-predictions-list-heading">
                <div>
                  <p className="section-label">HISTORIAL</p>
                  <h2>Últimas predicciones</h2>
                </div>
                <span>{data.recentPredictions.length} mostradas</span>
              </div>

              {data.recentPredictions.length === 0 ? (
                <p className="user-predictions-message">
                  Todavía no has realizado predicciones.
                </p>
              ) : (
                <div className="user-predictions-table-wrap">
                  <table className="user-predictions-table">
                    <thead>
                      <tr>
                        <th scope="col">Partido</th>
                        <th scope="col">Tu predicción</th>
                        <th scope="col">Puntos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentPredictions.map((prediction) => (
                        <tr key={prediction.id}>
                          <td>
                            <PredictionMatch prediction={prediction} />
                          </td>
                          <td className="user-prediction-score">
                            {prediction.homeScore ?? "—"} –{" "}
                            {prediction.awayScore ?? "—"}
                          </td>
                          <td className="user-prediction-points">
                            {prediction.points ?? "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <p className="user-predictions-disclaimer">
              Adivinar el resultado del partido otorga 1 punto; adivinar el
              marcador exacto otorga 3 puntos.
            </p>
          </>
        )}
      </div>
    </section>
  )
}
