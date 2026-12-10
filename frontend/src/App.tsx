import { useEffect, useState } from "react";
import type { HealthResponse } from "@life-choice/shared";

type ConnectionState =
  | { status: "checking" }
  | { status: "connected"; response: HealthResponse }
  | { status: "disconnected"; message: string };

function isHealthResponse(value: unknown): value is HealthResponse {
  return (
    typeof value === "object" &&
    value !== null &&
    "status" in value &&
    value.status === "ok"
  );
}

export function App() {
  const [connection, setConnection] = useState<ConnectionState>({ status: "checking" });

  async function checkHealth(signal?: AbortSignal) {
    setConnection({ status: "checking" });

    try {
      const response = await fetch("/api/health", { signal });
      if (!response.ok) {
        throw new Error(`Backend trả về HTTP ${response.status}`);
      }

      const payload: unknown = await response.json();
      if (!isHealthResponse(payload)) {
        throw new Error("Backend trả về dữ liệu health không hợp lệ");
      }

      const health = payload;
      setConnection({ status: "connected", response: health });
    } catch (error) {
      if (signal?.aborted) {
        return;
      }

      setConnection({
        status: "disconnected",
        message: error instanceof Error ? error.message : "Không thể kết nối Backend"
      });
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void checkHealth(controller.signal);
    return () => controller.abort();
  }, []);

  return (
    <main className="page">
      <section className="status-card" aria-labelledby="page-title">
        <p className="eyebrow">Life Choice Game</p>
        <h1 id="page-title">Ngã Rẽ Cuộc Đời</h1>
        <p className="description">Bộ khung dự án đang được khởi tạo.</p>

        <div
          className={`connection connection--${connection.status}`}
          role="status"
          aria-live="polite"
        >
          <span className="connection__indicator" aria-hidden="true" />
          {connection.status === "checking" && <span>Đang kiểm tra kết nối Backend…</span>}
          {connection.status === "connected" && (
            <span>Backend đang hoạt động ({connection.response.status})</span>
          )}
          {connection.status === "disconnected" && (
            <span>Không kết nối được Backend: {connection.message}</span>
          )}
        </div>

        <button type="button" onClick={() => void checkHealth()}>
          Kiểm tra lại
        </button>
      </section>
    </main>
  );
}
