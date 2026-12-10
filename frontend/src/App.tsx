import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  choose,
  getGameState,
  getReflection,
  getSession,
  isPublicGameState,
  loginOrRegister,
  logout,
  restart,
  type AuthSession,
  type PublicGameState,
  type PublicJournalEntry,
  type PublicReflection
} from "./api.js";

type Page = "loading" | "login" | "intro" | "game" | "waiting" | "journal" | "ending" | "error";
type ReflectionView = { entryId: string; reflection: PublicReflection | null; message?: string };
type PendingChoice = {
  eventId: string;
  choiceId: string;
  idempotencyKey: string;
};

const routeForState = (state: PublicGameState): Page => {
  if (state.status === "ready") return "game";
  if (state.status === "waiting") return "waiting";
  return "ending";
};

function isInitialJourney(state: PublicGameState): boolean {
  return state.journal.length === 0 && state.save.lifeIntroduction !== null;
}

function getApiMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401 && error.code === "INVALID_CREDENTIALS") {
      return "Số điện thoại hoặc mã PIN không hợp lệ.";
    }
    if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
    if (error.status === 403) return "Phiên xác thực cần được làm mới. Hãy thử lại thao tác.";
    if (error.status === 404) return "Không tìm thấy dữ liệu cuộc đời. Hãy thử tải lại.";
    if (error.status === 409) {
      const messages: Record<string, string> = {
        COOLDOWN_ACTIVE: "Lượt tiếp theo chưa sẵn sàng.",
        EVENT_MISMATCH: "Cuộc đời đã thay đổi ở một phiên khác. Đã tải lại trạng thái.",
        CHOICE_NOT_AVAILABLE: "Lựa chọn này hiện không khả dụng. Đã tải lại trạng thái.",
        GAME_ALREADY_ENDED: "Cuộc đời đã kết thúc. Đã tải lại phần kết.",
        RESTART_NOT_ALLOWED: "Chỉ có thể bắt đầu đời mới sau khi đời hiện tại kết thúc.",
        CONCURRENT_MODIFICATION: "Một phiên khác vừa cập nhật cuộc đời. Đã tải lại trạng thái.",
        IDEMPOTENCY_KEY_REUSED: "Không thể xác nhận thao tác này. Hãy kiểm tra trạng thái trước khi tiếp tục."
      };
      return messages[error.code] ?? error.message;
    }
    if (error.status === 429) return "Bạn đã thử quá nhiều lần. Vui lòng chờ rồi thử lại.";
    if (error.status === 503) return "Dịch vụ đang tạm thời không khả dụng. Hãy thử lại sau.";
    if (error.status >= 500) return "Đã xảy ra lỗi máy chủ. Hãy thử lại sau.";
    return error.message;
  }
  return "Không thể kết nối máy chủ. Kiểm tra mạng rồi thử lại.";
}

function routePath(page: Page): string {
  if (page === "login") return "/login";
  if (page === "journal") return "/journal";
  if (page === "ending") return "/ending";
  if (page === "waiting") return "/waiting";
  return "/game";
}

function ageLabel(age: number): string {
  return `${age} tuổi`;
}

function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  const clock = [hours, minutes, seconds].map((part) => String(part).padStart(2, "0")).join(":");
  return days > 0 ? `${days} ngày ${clock}` : clock;
}

function StatPanel({ state }: { state: PublicGameState }) {
  const stats = [
    { key: "health", label: "Sức khỏe", value: state.save.health, color: "health" },
    { key: "money", label: "Tài chính", value: state.save.money, color: "money" },
    { key: "mind", label: "Tâm trí", value: state.save.mind, color: "mind" },
    { key: "social", label: "Mối quan hệ", value: state.save.social, color: "social" }
  ] as const;

  return (
    <section className="stats" aria-label="Chỉ số cuộc đời">
      {stats.map((stat) => (
        <div className={`stat stat--${stat.color}`} key={stat.key}>
          <div className="stat__heading">
            <span>{stat.label}</span>
            <strong>{stat.value}{stat.key === "money" ? " điểm" : " / 100"}</strong>
          </div>
          {stat.key !== "money" && (
            <div
              className="stat__track"
              role="progressbar"
              aria-label={stat.label}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={stat.value}
            >
              <span style={{ width: `${stat.value}%` }} />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

export function App() {
  const [page, setPage] = useState<Page>("loading");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [gameState, setGameState] = useState<PublicGameState | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [showConsequence, setShowConsequence] = useState(false);
  const [reflectionView, setReflectionView] = useState<ReflectionView | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [pendingChoice, setPendingChoice] = useState<PendingChoice | null>(null);
  const [syncing, setSyncing] = useState(false);
  const remainingBaseline = useRef({ remainingMs: 0, receivedAt: 0 });
  const refreshStateRef = useRef<() => Promise<void>>(async () => undefined);

  const moveTo = useCallback((nextPage: Page, replace = false) => {
    const path = routePath(nextPage);
    if (replace) window.history.replaceState(null, "", path);
    else if (window.location.pathname !== path) window.history.pushState(null, "", path);
    setPage(nextPage);
  }, []);

  const applyGameState = useCallback((nextState: PublicGameState, initial = false) => {
    setGameState(nextState);
    setRemainingMs(nextState.remainingMs);
    remainingBaseline.current = {
      remainingMs: nextState.remainingMs,
      receivedAt: performance.now()
    };
    if (initial && isInitialJourney(nextState)) {
      moveTo("intro", true);
    } else {
      moveTo(routeForState(nextState), true);
    }
  }, [moveTo]);

  const fetchCurrentState = useCallback(async () => {
    const value: unknown = await getGameState();
    if (!isPublicGameState(value)) {
      throw new ApiError(502, "INVALID_RESPONSE", "Dữ liệu trạng thái cuộc đời không hợp lệ.");
    }
    return value;
  }, []);

  const loadCurrentState = useCallback(async (initial = false) => {
    setSyncing(true);
    try {
      const state = await fetchCurrentState();
      applyGameState(state, initial);
      setErrorMessage("");
    } finally {
      setSyncing(false);
    }
  }, [applyGameState, fetchCurrentState]);

  refreshStateRef.current = async () => {
    if (!session) return;
    try {
      await loadCurrentState();
    } catch (error) {
      setErrorMessage(getApiMessage(error));
    }
  };

  const restoreSession = useCallback(async () => {
    setPage("loading");
    try {
      const restored = await getSession();
      setSession(restored);
      const stateValue: unknown = await getGameState();
      if (!isPublicGameState(stateValue)) {
        throw new ApiError(502, "INVALID_RESPONSE", "Dữ liệu trạng thái cuộc đời không hợp lệ.");
      }
      const requestedPath = window.location.pathname;
      if (requestedPath === "/journal") {
        setGameState(stateValue);
        setRemainingMs(stateValue.remainingMs);
        remainingBaseline.current = {
          remainingMs: stateValue.remainingMs,
          receivedAt: performance.now()
        };
        moveTo("journal", true);
      } else {
        applyGameState(stateValue, true);
      }
      setErrorMessage("");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSession(null);
        setGameState(null);
        moveTo("login", true);
      } else {
        setErrorMessage(getApiMessage(error));
        setPage("error");
      }
    }
  }, [applyGameState, moveTo]);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    const onPopState = () => {
      if (!session || !gameState) return;
      if (window.location.pathname === "/journal") setPage("journal");
      else if (window.location.pathname === "/login") moveTo(routeForState(gameState), true);
      else setPage(routeForState(gameState));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [session, gameState, moveTo]);

  useEffect(() => {
    if (page !== "waiting" || !gameState || gameState.status !== "waiting") return;
    const updateRemaining = () => {
      const elapsed = performance.now() - remainingBaseline.current.receivedAt;
      const next = Math.max(0, remainingBaseline.current.remainingMs - elapsed);
      setRemainingMs(next);
      if (next === 0) {
        window.clearInterval(timer);
        void refreshStateRef.current();
      }
    };
    const timer = window.setInterval(updateRemaining, 1000);
    const onFocus = () => {
      if (document.visibilityState === "visible") void refreshStateRef.current();
    };
    const onOnline = () => void refreshStateRef.current();
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("online", onOnline);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("online", onOnline);
    };
  }, [page, gameState]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    if (!phone.trim()) {
      setErrorMessage("Nhập số điện thoại để tiếp tục.");
      return;
    }
    if (!/^[0-9]{4,6}$/.test(pin)) {
      setErrorMessage("Mã PIN cần có 4–6 chữ số.");
      return;
    }
    setBusy(true);
    try {
      const authenticated = await loginOrRegister(phone.trim(), pin);
      setSession(authenticated);
      setPin("");
      const state = await fetchCurrentState();
      applyGameState(state, true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && error.code === "UNAUTHORIZED") {
        setErrorMessage("Đăng nhập đã hết hạn. Hãy thử lại.");
      } else {
        setErrorMessage(getApiMessage(error));
      }
    } finally {
      setBusy(false);
    }
  };

  const recoverFromApiError = async (error: unknown) => {
    setErrorMessage(getApiMessage(error));
    if (error instanceof ApiError && error.status === 401) {
      setSession(null);
      setGameState(null);
      moveTo("login");
      return;
    }
    if (error instanceof ApiError && error.status === 403 && session) {
      try {
        setSession(await getSession());
      } catch (sessionError) {
        if (sessionError instanceof ApiError && sessionError.status === 401) {
          setSession(null);
          setGameState(null);
          moveTo("login");
        }
      }
      return;
    }
    if (error instanceof ApiError && error.status === 409) {
      try {
        await loadCurrentState();
      } catch (refreshError) {
        setErrorMessage(getApiMessage(refreshError));
      }
    }
  };

  const handleChoice = async (choiceId: string, retry = false) => {
    if (!session || busy) return;
    const pending = retry ? pendingChoice : null;
    const eventId = pending?.eventId ?? gameState?.event?.id;
    if (!eventId || (!retry && pendingChoice)) return;
    const action: PendingChoice = pending ?? {
      eventId,
      choiceId,
      idempotencyKey: crypto.randomUUID()
    };
    if (action.choiceId !== choiceId) return;
    setPendingChoice(action);
    setBusy(true);
    setErrorMessage("");
    try {
      const nextState = await choose(
        session.csrfToken,
        action.eventId,
        action.choiceId,
        action.idempotencyKey
      );
      if (!isPublicGameState(nextState)) {
        throw new ApiError(502, "INVALID_RESPONSE", "Máy chủ trả về trạng thái không hợp lệ.");
      }
      setPendingChoice(null);
      setReflectionView(null);
      setConfirmRestart(false);
      setGameState(nextState);
      setRemainingMs(nextState.remainingMs);
      remainingBaseline.current = {
        remainingMs: nextState.remainingMs,
        receivedAt: performance.now()
      };
      setShowConsequence(nextState.status === "ready");
      moveTo(routeForState(nextState));
    } catch (error) {
      if (error instanceof ApiError && error.status < 500) setPendingChoice(null);
      await recoverFromApiError(error);
      if (!(error instanceof ApiError) || error.status !== 409) {
        try {
          await loadCurrentState();
        } catch {
          // Keep the original error visible when the network is unavailable.
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    if (!session || busy) return;
    setBusy(true);
    try {
      await logout(session.csrfToken);
      setSession(null);
      setGameState(null);
      setReflectionView(null);
      setShowConsequence(false);
      moveTo("login");
    } catch (error) {
      await recoverFromApiError(error);
    } finally {
      setBusy(false);
    }
  };

  const openReflection = async (entry: PublicJournalEntry) => {
    if (entry.reflectionStatus === "locked") {
      setReflectionView({
        entryId: entry.id,
        reflection: null,
        message: "Chiêm nghiệm này sẽ mở khi cuộc đời chạm đến thời điểm thích hợp."
      });
      return;
    }
    if (
      (entry.reflectionStatus !== "available" && entry.reflectionStatus !== "viewed") ||
      !entry.reflectionId
    ) {
      return;
    }
    setReflectionView({ entryId: entry.id, reflection: null });
    try {
      const reflection = await getReflection(entry.id);
      setReflectionView({ entryId: entry.id, reflection });
    } catch (error) {
      setReflectionView({
        entryId: entry.id,
        reflection: null,
        message: error instanceof ApiError && error.status === 423
          ? "Chiêm nghiệm này chưa được mở khóa."
          : getApiMessage(error)
      });
      if (error instanceof ApiError && error.status === 401) await recoverFromApiError(error);
    }
  };

  const handleRestart = async () => {
    if (!session || busy || pendingChoice || gameState?.status !== "ended") return;
    setBusy(true);
    setErrorMessage("");
    try {
      const nextState = await restart(session.csrfToken, crypto.randomUUID());
      if (!isPublicGameState(nextState)) {
        throw new ApiError(502, "INVALID_RESPONSE", "Máy chủ trả về trạng thái không hợp lệ.");
      }
      setGameState(nextState);
      setRemainingMs(nextState.remainingMs);
      remainingBaseline.current = {
        remainingMs: nextState.remainingMs,
        receivedAt: performance.now()
      };
      setConfirmRestart(false);
      setShowConsequence(false);
      moveTo(isInitialJourney(nextState) ? "intro" : routeForState(nextState));
    } catch (error) {
      await recoverFromApiError(error);
    } finally {
      setBusy(false);
    }
  };

  if (page === "loading") {
    return <main className="loading-screen" aria-live="polite">Đang mở cuốn nhật ký…</main>;
  }

  if (page === "error") {
    return (
      <main className="auth-page">
        <section className="paper-card auth-card" aria-labelledby="error-title">
          <p className="eyebrow">Ngã Rẽ Cuộc Đời</p>
          <h1 id="error-title">Chưa thể mở cuộc đời</h1>
          <p className="error-message" role="alert">{errorMessage}</p>
          <button className="button button--primary button--full" onClick={() => void restoreSession()}>
            Thử tải lại
          </button>
        </section>
      </main>
    );
  }

  if (page === "login") {
    return (
      <main className="auth-page">
        <section className="paper-card auth-card" aria-labelledby="login-title">
          <p className="eyebrow">Một câu chuyện, nhiều ngã rẽ</p>
          <h1 id="login-title">Ngã Rẽ Cuộc Đời</h1>
          <p className="lede">Mỗi lựa chọn để lại một dấu mốc trên hành trình của bạn.</p>
          <form onSubmit={(event) => void handleLogin(event)} noValidate>
            <label htmlFor="phone">Số điện thoại</label>
            <input
              autoComplete="tel"
              id="phone"
              inputMode="tel"
              name="phone"
              onChange={(event) => setPhone(event.target.value)}
              placeholder="Ví dụ: 090…"
              required
              type="tel"
              value={phone}
            />
            <label htmlFor="pin">Mã PIN (4–6 chữ số)</label>
            <input
              autoComplete="current-password"
              id="pin"
              inputMode="numeric"
              maxLength={6}
              name="pin"
              onChange={(event) => setPin(event.target.value)}
              pattern="[0-9]{4,6}"
              required
              type="password"
              value={pin}
            />
            {errorMessage && <p className="error-message" role="alert">{errorMessage}</p>}
            <button className="button button--primary button--full" disabled={busy} type="submit">
              {busy ? "Đang kết nối…" : "Bắt đầu / Tiếp tục cuộc đời"}
            </button>
          </form>
          <p className="form-note">
            Số mới sẽ tạo tài khoản và cuộc đời đầu tiên. Số đã đăng ký sẽ mở tiến trình đã lưu.
          </p>
          <p className="privacy-note">
            Phiên đăng nhập được bảo vệ bằng cookie; PIN không được lưu trên thiết bị.
            Số điện thoại chưa được xác minh bằng OTP trong bản MVP.
          </p>
        </section>
      </main>
    );
  }

  if (!gameState || !session) return null;

  const statePage = routeForState(gameState);

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/game" onClick={(event) => {
          event.preventDefault();
          if (isInitialJourney(gameState)) moveTo("intro");
          else moveTo(statePage);
        }}>
          <span className="brand__mark" aria-hidden="true">✦</span>
          <span>Ngã Rẽ Cuộc Đời</span>
        </a>
        <div className="topbar__actions">
          <span className="account-label">{session.user.phoneMasked}</span>
          <button className="button button--quiet" onClick={() => moveTo("journal")} type="button">
            Nhật ký
          </button>
          <button className="button button--quiet" disabled={busy} onClick={() => void handleLogout()} type="button">
            Đăng xuất
          </button>
        </div>
      </header>

      <main className="main-content">
        {errorMessage && (
          <div className="notice notice--error" role="alert">
            <span>{errorMessage}</span>
            {gameState && (
              <button className="text-button" disabled={syncing} onClick={() => void loadCurrentState()} type="button">
                {syncing ? "Đang tải…" : "Đồng bộ trạng thái"}
              </button>
            )}
          </div>
        )}
        {pendingChoice && (
          <div className="notice notice--warning" role="status">
            <span>Chưa nhận được xác nhận. Không chọn hành động khác; có thể gửi lại đúng lựa chọn trước đó.</span>
            <button
              className="text-button"
              disabled={busy}
              onClick={() => void handleChoice(pendingChoice.choiceId, true)}
              type="button"
            >
              {busy ? "Đang kiểm tra…" : "Gửi lại an toàn"}
            </button>
          </div>
        )}

        {page === "intro" && (
          <section className="paper-card intro-card" aria-labelledby="intro-title">
            <p className="eyebrow">Một hành trình mới</p>
            <p className="age-kicker">{ageLabel(gameState.save.age)} · {gameState.save.storyAgeMonths} tháng</p>
            <h1 id="intro-title">Bắt đầu hành trình</h1>
            <p className="story-copy">
              {gameState.save.lifeIntroduction ?? "Một hành trình mới đang chờ bạn."}
            </p>
            <StatPanel state={gameState} />
            <button
              className="button button--primary button--full"
              onClick={() => moveTo(routeForState(gameState))}
              type="button"
            >
              Bắt đầu hành trình
            </button>
            <p className="quiet-note">Hồ sơ cuộc đời đã được lưu. Nút này chỉ mở trang đầu tiên.</p>
          </section>
        )}

        {page === "game" && gameState.status === "ready" && gameState.event && (
          <div className="game-layout">
            <div className="game-meta">
              <span>{ageLabel(gameState.event.age)}</span>
              <span className="meta-separator" aria-hidden="true">·</span>
              <span>{gameState.event.stage}</span>
            </div>
            <StatPanel state={gameState} />
            <article className="paper-card story-card" aria-labelledby="event-title">
              <p className="eyebrow">Một dấu mốc trong đời</p>
              <h1 id="event-title">{gameState.event.title}</h1>
              <p className="story-copy">{gameState.event.storyText}</p>
            </article>
            {showConsequence && gameState.lastConsequence && (
              <section className="consequence-card" aria-live="polite">
                <p className="eyebrow">Dư âm từ lựa chọn vừa qua</p>
                <p>{gameState.lastConsequence.text}</p>
                <button className="button button--primary" onClick={() => setShowConsequence(false)} type="button">
                  Tiếp tục
                </button>
              </section>
            )}
            {!showConsequence && (
              <section className="choices" aria-labelledby="choices-title">
                <h2 id="choices-title">Các ngã rẽ</h2>
                {gameState.event.choices.map((choice) => (
                  <button
                    className="choice-button"
                    disabled={busy || pendingChoice !== null}
                    key={choice.id}
                    onClick={() => void handleChoice(choice.id)}
                    type="button"
                  >
                    <span>{choice.label}</span>
                    <span className="choice-arrow" aria-hidden="true">→</span>
                  </button>
                ))}
                {gameState.event.choices.length === 0 && (
                  <p className="notice notice--error" role="alert">Sự kiện hiện không có lựa chọn khả dụng.</p>
                )}
              </section>
            )}
          </div>
        )}

        {page === "waiting" && gameState.status === "waiting" && (
          <section className="waiting-view">
            <p className="eyebrow">Tuổi {gameState.save.age}</p>
            <h1>Một khoảng lặng của cuộc đời</h1>
            <div className="countdown" aria-live="off">
              <span>{formatDuration(remainingMs)}</span>
              <small>{remainingMs > 0 ? "Đến lượt tiếp theo" : "Đang kiểm tra lượt mới…"}</small>
            </div>
            <p className="quiet-note">Lượt tiếp theo sẽ mở khi thời gian chờ kết thúc.</p>
            <StatPanel state={gameState} />
            {gameState.lastConsequence && (
              <section className="consequence-card">
                <p className="eyebrow">Dư âm của lựa chọn vừa qua</p>
                <p>{gameState.lastConsequence.text}</p>
              </section>
            )}
            <blockquote className="reflection-quote">
              “Một quyết định khép lại, hành trình vẫn đang tiếp tục.”
            </blockquote>
            <button className="button button--secondary button--full" disabled={syncing} onClick={() => void loadCurrentState()} type="button">
              {syncing ? "Đang kiểm tra…" : "Kiểm tra lại"}
            </button>
          </section>
        )}

        {page === "journal" && (
          <section className="journal-view" aria-labelledby="journal-title">
            <button className="back-link" onClick={() => moveTo(statePage)} type="button">← Quay lại cuộc đời</button>
            <p className="eyebrow">Những dấu mốc đã qua</p>
            <h1 id="journal-title">Nhật ký cuộc đời</h1>
            {gameState.journal.length === 0 ? (
              <div className="paper-card empty-journal">
                <p>Nhật ký còn trắng. Lựa chọn đầu tiên sẽ mở trang đầu tiên.</p>
              </div>
            ) : (
              <ol className="journal-list">
                {[...gameState.journal].sort((a, b) => b.turnNumber - a.turnNumber).map((entry) => (
                  <li className="journal-entry" key={entry.id}>
                    <p className="journal-entry__meta">Lượt {entry.turnNumber} · Năm {entry.age}</p>
                    <h2>{entry.eventTitle}</h2>
                    <p className="journal-entry__choice">Đã chọn: {entry.choiceLabel}</p>
                    <p>{entry.journalNote}</p>
                    <p className="journal-entry__consequence">{entry.consequenceText}</p>
                    {entry.reflectionStatus !== "none" && (
                      <button
                        className="text-button reflection-button"
                        onClick={() => void openReflection(entry)}
                        type="button"
                      >
                        {entry.reflectionStatus === "locked" ? "🔒 Chiêm nghiệm chưa mở" : "Đọc chiêm nghiệm"}
                      </button>
                    )}
                    {reflectionView?.entryId === entry.id && (
                      <div className="reflection-panel" aria-live="polite">
                        <button className="reflection-panel__close" onClick={() => setReflectionView(null)} type="button">
                          Đóng
                        </button>
                        {reflectionView.reflection ? (
                          <>
                            <h3>Nhìn lại</h3>
                            <ul className="trend-list">
                              {reflectionView.reflection.trends.map((trend, index) => (
                                <li key={`${trend.dimension}-${index}`}>
                                  {trend.direction === "increase" ? "↑" : trend.direction === "decrease" ? "↓" : "↔"} {trend.label}
                                </li>
                              ))}
                            </ul>
                            <p>{reflectionView.reflection.commentary}</p>
                          </>
                        ) : (
                          <p>{reflectionView.message ?? "Đang tải chiêm nghiệm…"}</p>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {page === "ending" && gameState.status === "ended" && (
          <section className="ending-view" aria-labelledby="ending-title">
            {gameState.ending ? (
              <>
                <p className="eyebrow">{gameState.ending.type === "early" ? "Khép lại sớm" : "Khép lại một đời"}</p>
                <p className="age-kicker">{ageLabel(gameState.ending.age)}</p>
                <h1 id="ending-title">{gameState.ending.title ?? "Khép lại một hành trình"}</h1>
                <div className="paper-card ending-summary">
                  <p>{gameState.ending.summary ?? "Hành trình này đã khép lại."}</p>
                </div>
                <StatPanel state={gameState} />
                <section className="paper-card causality-summary" aria-labelledby="summary-stats-title">
                  <h2 id="summary-stats-title">Những điều lắng lại</h2>
                  <dl>
                    <div><dt>Phước</dt><dd>{gameState.ending.causalitySummary.karma}</dd></div>
                    <div><dt>Nghiệp</dt><dd>{gameState.ending.causalitySummary.burden}</dd></div>
                    <div><dt>Đạo đức</dt><dd>{gameState.ending.causalitySummary.morality}</dd></div>
                    <div><dt>Trí tuệ</dt><dd>{gameState.ending.causalitySummary.wisdom}</dd></div>
                    <div><dt>Nghị lực</dt><dd>{gameState.ending.causalitySummary.willpower}</dd></div>
                  </dl>
                </section>
                {gameState.ending.highlights.length > 0 && (
                  <section className="paper-card highlights">
                    <h2>Một vài dấu mốc nổi bật</h2>
                    {gameState.ending.highlights.map((highlight) => (
                      <article key={highlight.journalEntryId}>
                        <h3>{highlight.title}</h3>
                        <p>{highlight.summary}</p>
                      </article>
                    ))}
                  </section>
                )}
                <button className="button button--secondary button--full" onClick={() => moveTo("journal")} type="button">
                  Xem lại nhật ký
                </button>
                {!confirmRestart ? (
                  <button className="button button--primary button--full" onClick={() => setConfirmRestart(true)} type="button">
                    Bắt đầu cuộc đời mới
                  </button>
                ) : (
                  <div className="confirm-card" role="group" aria-labelledby="restart-confirm-title">
                    <h2 id="restart-confirm-title">Bắt đầu cuộc đời mới?</h2>
                    <p>Cuộc đời hiện tại sẽ được lưu trong hệ thống; nhật ký đời mới bắt đầu từ trang trắng.</p>
                    <div className="button-row">
                      <button className="button button--secondary" disabled={busy} onClick={() => setConfirmRestart(false)} type="button">
                        Để sau
                      </button>
                      <button className="button button--primary" disabled={busy || pendingChoice !== null} onClick={() => void handleRestart()} type="button">
                        {busy ? "Đang lưu…" : "Xác nhận bắt đầu"}
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <h1 id="ending-title">Chưa thể tải phần kết</h1>
                <p>Trạng thái cuộc đời đã kết thúc nhưng dữ liệu tổng kết chưa có.</p>
                <button className="button button--primary" onClick={() => void loadCurrentState()} type="button">Thử tải lại</button>
              </>
            )}
          </section>
        )}
      </main>
      <footer className="site-footer">Một cuộc đời được viết từ những lựa chọn.</footer>
    </div>
  );
}
