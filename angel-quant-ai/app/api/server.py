"""FastAPI backend: dashboard, live state over WebSocket, control buttons, reports. Protected by HTTP basic auth
(any username + DASHBOARD_PASSWORD; a temporary password is printed in the logs if none is set)."""
from __future__ import annotations

import asyncio
import io
import secrets
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect, status
from fastapi.responses import HTMLResponse, JSONResponse, Response, StreamingResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials

from app.clock import market_open, now_ist
from app.engine import Engine

STATIC = Path(__file__).resolve().parents[1] / "static"
security = HTTPBasic(auto_error=False)


def build_app(engine: Engine, password: str) -> FastAPI:
    app = FastAPI(title="Angel Quant AI", docs_url=None, redoc_url=None)

    def auth(creds: HTTPBasicCredentials | None = Depends(security)):
        if not creds or not secrets.compare_digest(creds.password.encode(), password.encode()):
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, headers={"WWW-Authenticate": 'Basic realm="angel-quant-ai"'})
        return True

    def same_origin(req: Request):
        o = req.headers.get("origin")
        if o and req.headers.get("host") and not o.endswith(req.headers["host"]):
            raise HTTPException(403, "cross-origin request blocked")

    @app.get("/health")
    async def health():
        # sme_asof: research date of the SME file the bot is showing (lets the daily research task confirm the bot picked it up)
        return {"ok": True, "status": engine.status, "mode": engine.mode,
                "sme_asof": engine.sme.snapshot()["asOf"] if engine.s.sme_enabled else None}

    @app.get("/", response_class=HTMLResponse, dependencies=[Depends(auth)])
    async def index():
        return (STATIC / "dashboard.html").read_text()

    @app.get("/api/state", dependencies=[Depends(auth)])
    async def state():
        return JSONResponse(snapshot(engine))

    @app.websocket("/ws")
    async def ws(sock: WebSocket):
        # browsers send the basic-auth credentials of the page with the upgrade request
        import base64
        h = sock.headers.get("authorization", "")
        ok = False
        if h.lower().startswith("basic "):
            try:
                ok = secrets.compare_digest(base64.b64decode(h[6:]).decode().split(":", 1)[1].encode(), password.encode())
            except Exception:
                ok = False
        if not ok and sock.query_params.get("k") and secrets.compare_digest(sock.query_params["k"].encode(), password.encode()):
            ok = True
        if not ok:
            await sock.close(code=4401)
            return
        await sock.accept()
        try:
            while True:
                await sock.send_json(snapshot(engine))
                await asyncio.sleep(1)
        except (WebSocketDisconnect, RuntimeError):
            return

    @app.post("/api/control/{action}", dependencies=[Depends(auth), Depends(same_origin)])
    async def control(action: str):
        if action == "emergency":
            return {"msg": await engine.emergency()}
        return {"msg": engine.control(action)}

    @app.post("/api/exit/{pid}", dependencies=[Depends(auth), Depends(same_origin)])
    async def exit_pos(pid: int):
        return {"msg": await engine.exit_position(pid)}

    @app.get("/api/world", dependencies=[Depends(auth)])
    async def world():
        return JSONResponse(engine.world.snapshot())

    @app.post("/api/world/scan", dependencies=[Depends(auth), Depends(same_origin)])
    async def world_scan():
        if engine.world.running:
            return {"msg": "A world scan is already running."}
        if time.time() - engine.world.last_run < 120:
            return {"msg": "Scanned less than 2 minutes ago — try again shortly."}
        asyncio.create_task(engine.world.run_once())
        return {"msg": "World scan started — about a minute."}

    @app.post("/api/world/ask", dependencies=[Depends(auth), Depends(same_origin)])
    async def world_ask(req: Request):
        try:
            q = str((await req.json()).get("q", "")).strip()
        except Exception:  # noqa: BLE001
            q = ""
        if not q:
            raise HTTPException(400, "empty question")
        return {"answer": await engine.world.ask(q)}

    @app.get("/api/sme", dependencies=[Depends(auth)])
    async def sme():
        return JSONResponse(engine.sme.snapshot())

    @app.post("/api/sme/refresh", dependencies=[Depends(auth), Depends(same_origin)])
    async def sme_refresh():
        if engine.sme.running:
            return {"msg": "Already checking for a new research file."}
        if time.time() - engine.sme.checked_at < 60:
            return {"msg": "Checked less than a minute ago — try again shortly."}
        r = await engine.sme.refresh()
        return {"msg": {"updated": "New research file loaded.", "no change": "No newer research file yet."}.get(r, r)}

    SME_FILES = {"smebrain.js": "application/javascript; charset=utf-8", "sme.js": "application/javascript; charset=utf-8"}

    @app.get("/sme/{name}", dependencies=[Depends(auth)])
    async def sme_file(name: str):
        if name not in SME_FILES:
            raise HTTPException(404, "not found")
        return Response((STATIC / "sme" / name).read_text(encoding="utf-8"), media_type=SME_FILES[name],
                        headers={"Cache-Control": "no-cache"})

    @app.get("/api/test-report", dependencies=[Depends(auth)])
    async def test_report():
        """30-day paper test report card: net after charges, profit factor, win rate, worst day."""
        from datetime import date as _d
        start = _d.fromisoformat(engine.s.paper_test_start)
        tz = now_ist().tzinfo
        since = datetime(start.year, start.month, start.day, tzinfo=tz).astimezone(timezone.utc)
        rows = [r for r in await engine.store.closed(since=since, limit=5000, mode="paper")
                if not str(r.get("strategy", "")).startswith("opt_")]
        return JSONResponse(test_card(rows, start, engine.s.paper_test_days))

    @app.get("/api/report/{kind}", dependencies=[Depends(auth)])
    async def report(kind: str, fmt: str = "csv", days: int = 1):
        from app.reports.export import build_report
        since = datetime.now(timezone.utc) - timedelta(days=max(1, min(days, 400)))
        rows = await engine.store.closed(since=since, limit=5000, mode=engine.mode)
        data, mime, name = build_report(kind, rows, fmt)
        return StreamingResponse(io.BytesIO(data), media_type=mime, headers={"Content-Disposition": f'attachment; filename="{name}"'})

    async def backup_key() -> str:
        """A separate random key just for the Google Drive copy, created once and shown on the dashboard,
        so the owner never has to find or type the dashboard password."""
        k = getattr(engine, "_backup_key", None) or await engine.store.kv_get("backup_key")
        if not k:
            k = secrets.token_urlsafe(24)
            engine.store.kv_put("backup_key", k)
        engine._backup_key = k
        return k

    async def backup_auth(request: Request, creds: HTTPBasicCredentials | None = Depends(security)):
        q = request.query_params.get("key", "")
        if q and secrets.compare_digest(q.encode(), (await backup_key()).encode()):
            return True
        return auth(creds)

    @app.get("/api/backup-key", dependencies=[Depends(auth)])
    async def get_backup_key():
        return {"key": await backup_key()}

    @app.get("/api/backup", dependencies=[Depends(backup_auth)])
    async def backup_index():
        """What a daily off-site copy should fetch (used by the owner's Google Drive Apps Script)."""
        return {"parts": await engine.store.backup_parts(), "day": now_ist().date().isoformat(), "db": engine.store.kind}

    @app.get("/api/backup/{part}", dependencies=[Depends(backup_auth)])
    async def backup_part(part: str):
        """One part as gzipped JSON lines: {"table": …, "row": {…}} per line. Never contains secrets or the .env file."""
        import gzip
        import json as _json
        if part not in await engine.store.backup_parts():
            raise HTTPException(404, "unknown backup part")
        buf = io.BytesIO()
        with gzip.GzipFile(fileobj=buf, mode="wb", compresslevel=6) as gz:
            async for t, row in engine.store.backup_rows(part):
                gz.write((_json.dumps({"table": t, "row": row}, default=str) + "\n").encode())
        name = f"angel-quant-{part}-{now_ist():%Y-%m-%d}.jsonl.gz"
        return StreamingResponse(io.BytesIO(buf.getvalue()), media_type="application/gzip",
                                 headers={"Content-Disposition": f'attachment; filename="{name}"'})

    return app


def test_card(rows: list[dict], start, days: int) -> dict:
    tz = now_ist().tzinfo
    def day(r):
        v = r.get("closed_at")
        v = datetime.fromtimestamp(v, tz=timezone.utc) if isinstance(v, (int, float)) else v
        return v.astimezone(tz).date() if v else None
    nets = [(r.get("gross") or 0) - (r.get("charges") or 0) for r in rows]
    by_day: dict = {}
    for r, n in zip(rows, nets):
        d = day(r)
        if d:
            by_day[d] = by_day.get(d, 0) + n
    wins = [n for n in nets if n > 0]
    losses = [-n for n in nets if n <= 0]
    today = now_ist().date()
    end = start + timedelta(days=days)
    return {"start": start.isoformat(), "end": end.isoformat(), "day": max(0, min(days, (today - start).days + 1)), "days": days,
            "trades": len(rows), "gross": round(sum(r.get("gross") or 0 for r in rows), 2),
            "charges": round(sum(r.get("charges") or 0 for r in rows), 2), "net": round(sum(nets), 2),
            "win_rate": round(len(wins) / len(nets) * 100, 1) if nets else None,
            "profit_factor": round(sum(wins) / sum(losses), 2) if losses and sum(losses) > 0 else None,
            "avg_win": round(sum(wins) / len(wins), 2) if wins else None, "avg_loss": round(sum(losses) / len(losses), 2) if losses else None,
            "worst_day": round(min(by_day.values()), 2) if by_day else None, "best_day": round(max(by_day.values()), 2) if by_day else None,
            "days_traded": len(by_day), "by_day": [{"day": d.isoformat(), "net": round(v, 2)} for d, v in sorted(by_day.items())]}


def snapshot(e: Engine) -> dict:
    eq = e.equity()
    pos = []
    for p in e.oms.positions.values():
        if p.is_open or (p.closed_at and time.time() - p.closed_at < 60):
            pos.append({"id": p.id, "strategy": p.strategy, "symbol": " / ".join(l.ins.symbol for l in p.legs), "side": p.side,
                        "qty": p.qty or p.target_qty, "entry": round(p.entry_price, 2), "mark": round(p.mark, 2), "stop": round(p.stop, 2),
                        "target": round(p.target, 2), "status": p.status, "trailing": p.trailing, "partial": p.partial_done,
                        "unrealized": round(p.unrealized(), 2), "reason": p.reason, "exit_reason": p.exit_reason,
                        "claude": e.claude_by_pos.get(p.id)})
    closed_today = [r for r in e.store.mem_closed if r.get("closed_at") and datetime.fromtimestamp(r["closed_at"], tz=timezone.utc).astimezone(now_ist().tzinfo).date() == now_ist().date()]
    gross_today = sum(r["gross"] or 0 for r in closed_today)
    charges_today = sum(r["charges"] or 0 for r in closed_today)
    lat = e.rest.latency.summary()
    sig_lat = sorted(e.signal_latency_ms)
    return {
        "mode": e.mode, "status": e.status, "running": e.running, "market_open": market_open(), "time": now_ist().strftime("%H:%M:%S"),
        "live_blockers": e.s.live_blockers() + ([f"acceptance: {e.acceptance_failed}"] if e.acceptance_failed else []),
        "capital": round(e.capital, 2), "equity": round(eq, 2), "margin_available": e.margin_available,
        "used_capital": round(sum(p.capital for p in e.oms.positions.values() if p.is_open), 2),
        "today": {"gross": round(gross_today, 2), "charges": round(charges_today, 2), "net": round(gross_today - charges_today, 2),
                  "unrealized": round(sum(p.unrealized() for p in e.oms.positions.values()), 2), "trades": len(closed_today)},
        "realized_total": round(e.realized_total, 2),
        "positions": pos, "closed": e.store.mem_closed[:30],
        "signals": e.store.mem_signals[:40],
        "regime": e.regime.as_dict(), "claude": {"enabled": e.claude.enabled, "stats": e.claude.stats, "note": e.claude.last_note,
                                                  "recent": e.claude.recent[:10], "model": e.s.claude_model},
        "risk": e.risk.snapshot(eq), "strategies": [{"name": s.name, "enabled": s.name not in e.risk.st.disabled_strategies} for s in e.strategies],
        "stats": e.stats.table(),
        "feed": {"state": e.stream.state, "ticks": e.md.tick_count, "subscribed": len(e.subscribed), "reconnects": e.stream.reconnects,
                 "last_tick_age": round(time.time() - e.md.last_tick_at, 1) if e.md.last_tick_at else None},
        "latency": {"rest": lat, "rest_calls": e.rest.latency.calls, "rest_errors": e.rest.latency.errors, "rest_errors_by": e.rest.latency.errors_by, "rest_last_error": e.rest.latency.last_error,
                    "signal_to_order_ms_p50": round(sig_lat[len(sig_lat) // 2], 1) if sig_lat else None,
                    "order_ack_ms": [round(o.ack_ms, 0) for o in list(e.oms.orders.values())[-10:] if o.ack_ms]},
        "instruments": {"source": e.im.source, "count": len(e.im.by_token)},
        "db": e.store.kind, "events": e.events[:60],
        "brain": {"news": e.news.snapshot() if e.s.news_enabled else None,
                  "flow": e.flow.snapshot() if e.s.flow_enabled else None,
                  "learn": {"weights": e.learner.state.get("weights", {}), "paused": e.learner.state.get("paused", {}),
                            "log": e.learner.state.get("log", [])[:5]} if e.s.learn_enabled else None,
                  "scorer": e.brain.snapshot() if e.s.brain_enabled else None},
    }
