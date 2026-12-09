import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import tmdbLogo from './tmdb.svg';

async function responseJson(path, options) {
  const response = await fetch(path, { ...options, signal: AbortSignal.timeout(11000) });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(typeof data.detail === 'string' ? data.detail : 'Check your request and try again.');
  }
  return { data, mode: response.headers.get('x-game-mode') };
}

function Game() {
  const [connection, setConnection] = useState({ status: 'checking', mode: null });
  const [movieId, setMovieId] = useState('42');
  const [clue, setClue] = useState(null);
  const [guess, setGuess] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const checkConnection = useCallback(async () => {
    setConnection(previous => ({ ...previous, status: 'checking' }));
    try {
      const { data, mode } = await responseJson('/status');
      if (data.checks?.backend === 'up') {
        setConnection({ status: 'available', mode });
        if (mode === 'live') setMovieId(previous => previous === '42' ? '550' : previous);
      } else {
        setConnection(previous => ({ ...previous, status: 'unavailable' }));
      }
    } catch {
      setConnection(previous => ({ ...previous, status: 'unavailable' }));
    }
  }, []);
  useEffect(() => { void checkConnection(); }, [checkConnection]);

  const canPlay = connection.status === 'available' && !busy;

  async function loadClue(event) {
    event.preventDefault();
    setBusy(true);
    setClue(null);
    setGuess('');
    setFeedback('Loading your clue…');
    try {
      const { data } = await responseJson('/game-api/games/' + encodeURIComponent(movieId) + '/clue');
      setClue(data);
      setFeedback('Clue loaded. Enter a movie title.');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'The clue could not be loaded.');
    } finally {
      setBusy(false);
    }
  }

  async function sendGuess(event) {
    event.preventDefault();
    setBusy(true);
    setFeedback('Checking your guess…');
    try {
      const { data } = await responseJson('/game-api/games/' + clue.movie_id + '/guess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ movie_title: guess }),
      });
      setFeedback(data.correct ? 'Correct! You solved the clue.' : 'Incorrect. Use the clue and try again.');
      if (data.correct) setGuess('');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'The guess could not be checked.');
    } finally {
      setBusy(false);
    }
  }

  const statusText = {
    checking: 'Checking backend…',
    available: 'Backend available',
    unavailable: 'Backend unavailable',
  };

  return (
    <div className="game">
      <header>
        <h1>Movie Guessing Game</h1>
        <p className="intro">Load a clue and guess the film from its release year and running time.</p>
      </header>
      <section className="connection" aria-label="Service connection">
        <div role="status">
          <strong className={connection.status}>{statusText[connection.status]}</strong>
          {connection.status === 'unavailable' && (
            <p>Check that the backend is running, then retry the connection.</p>
          )}
          {connection.mode === 'fixture' && <p>Fixture mode · synthetic movies 42 and 7</p>}
          {connection.mode === 'live' && <p>Live mode · The Movie Database</p>}
        </div>
        <button type="button" className="secondary" onClick={checkConnection}
          disabled={connection.status === 'checking' || busy}>Retry connection</button>
      </section>
      <section className="panel" aria-label="Play">
        <form onSubmit={loadClue}>
          <div>
            <label htmlFor="movie-id">Movie ID</label>
            <input id="movie-id" type="number" min="1" max="999999999999999" step="1" required
              value={movieId} onChange={event => setMovieId(event.target.value)} />
          </div>
          <button type="submit" disabled={!canPlay}>Load clue</button>
        </form>
        {clue && (
          <dl className="clue" aria-label="Movie clue">
            <div><dt>Release year</dt><dd>{clue.release_year}</dd></div>
            <div><dt>Running time</dt><dd>{clue.duration.value} minutes</dd></div>
          </dl>
        )}
        <form onSubmit={sendGuess}>
          <div>
            <label htmlFor="guess">Your movie title</label>
            <input id="guess" type="text" maxLength="100" required value={guess}
              onChange={event => setGuess(event.target.value)} disabled={!clue || !canPlay} />
          </div>
          <button type="submit" disabled={!canPlay || !clue || !guess.trim()}>Check guess</button>
        </form>
        <p className="feedback" role="status">{feedback}</p>
      </section>
      {connection.mode === 'live' && (
        <footer aria-label="Credits">
          <a href="https://www.themoviedb.org"><img src={tmdbLogo} alt="The Movie Database" /></a>
          <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        </footer>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<Game />);
