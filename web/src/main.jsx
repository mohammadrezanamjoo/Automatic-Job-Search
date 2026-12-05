import {
  t,
  translateMessage,
  getLocale,
  useLanguage,
  setLanguage,
  languages,
} from "./i18n.js";
import React, { useEffect, useState, useCallback, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpLeft,
  Bell,
  BriefcaseBusiness,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  ExternalLink,
  Eye,
  Filter,
  Globe2,
  LayoutDashboard,
  Link2,
  Loader2,
  LogOut,
  MapPin,
  Menu,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Radar,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TrendingUp,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/500.css";
import "@fontsource/vazirmatn/600.css";
import "@fontsource/vazirmatn/700.css";
import "./styles.css";
const labels = {
  get new() {
    return t("New");
  },
  get liked() {
    return t("Saved");
  },
  get disliked() {
    return t("Not interested");
  },
  get applied() {
    return t("Applied");
  },
  get interview() {
    return t("Interview");
  },
  get offer() {
    return t("Offer");
  },
  get rejected() {
    return t("Rejected");
  },
  get deleted() {
    return t("Deleted");
  },
};
const runLabels = {
  get limited() {
    return t("Budget limit");
  },
  get blocked() {
    return t("Needs API key");
  },
  get disabled() {
    return t("Disabled");
  },
  get reserved() {
    return t("Running");
  },
  get cached() {
    return t("Cached");
  },
  get success() {
    return t("Successful");
  },
  get partial() {
    return t("Completed with warnings");
  },
  get failed() {
    return t("Failed");
  },
  get running() {
    return t("Running");
  },
  get interrupted() {
    return t("Interrupted");
  },
  get unchanged() {
    return t("Unchanged");
  },
  get completed() {
    return t("Completed");
  },
  get uncertain() {
    return t("Unconfirmed usage");
  },
};
const number = (n) => new Intl.NumberFormat(getLocale()).format(n || 0);
const date = (value) =>
  value
    ? new Date(value).toLocaleString(getLocale(), {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : t("Not run yet");
const relative = (value) => {
  if (!value) return t("Unknown");
  const hours = Math.floor((Date.now() - new Date(value).getTime()) / 3600000);
  return hours < 1
    ? t("Less than an hour ago")
    : hours < 24
      ? t("{0} hours ago", number(hours))
      : t("{0} days ago", number(Math.floor(hours / 24)));
};
async function api(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const attempts = method === "GET" ? 3 : 1;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const res = await fetch(`/api${path}`, {
        ...options,
        signal: options.signal || AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json", ...options.headers },
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
      });
      if ([502, 503, 504].includes(res.status) && attempt + 1 < attempts) {
        await res.body?.cancel();
        await new Promise((resolve) =>
          setTimeout(resolve, 400 * (attempt + 1)),
        );
        continue;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const error = new Error(
          translateMessage(data?.error) ||
            t(
              [502, 503, 504].includes(res.status)
                ? "The gateway is temporarily unavailable. Please try again."
                : "The server could not complete the request.",
            ),
        );
        error.status = res.status;
        throw error;
      }
      if (data === null)
        throw new Error(t("The server returned an unreadable response."));
      return data;
    } catch (error) {
      const transient =
        error.name === "TypeError" || error.name === "TimeoutError";
      if (transient && attempt + 1 < attempts) {
        await new Promise((resolve) =>
          setTimeout(resolve, 400 * (attempt + 1)),
        );
        continue;
      }
      if (transient)
        throw new Error(t("Connection interrupted. Please try again."));
      throw error;
    }
  }
}
function LanguageSwitcher() {
  const language = useLanguage();
  return (
    <label className="language-switcher">
      <Globe2 size={16} aria-hidden="true" />
      <select
        aria-label={t("Language")}
        value={language}
        onChange={(event) => setLanguage(event.target.value)}
      >
        {languages.map((item) => (
          <option key={item.code} value={item.code} lang={item.code}>
            {item.name}
          </option>
        ))}
      </select>
    </label>
  );
}
function IconButton({ icon: Icon, label, ...props }) {
  return (
    <button className="icon-button" title={label} aria-label={label} {...props}>
      <Icon size={18} />
    </button>
  );
}
function Badge({ children, tone = "green" }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
function Empty({
  title = t("Nothing here yet"),
  text = t("Run your first search to discover real job opportunities."),
  action,
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Radar size={34} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
function Field({ label, hint, children }) {
  const hintId = React.useId();
  return (
    <label className="field">
      <span>{label}</span>
      {React.isValidElement(children) && typeof children.type === "string"
        ? React.cloneElement(children, {
            "aria-label": label,
            "aria-describedby": hint ? hintId : undefined,
          })
        : children}
      {hint && <small id={hintId}>{hint}</small>}
    </label>
  );
}
function Toggle({ checked, onChange, label, text }) {
  return (
    <div className="toggle-row">
      <div>
        <strong>{label}</strong>
        {text && <p>{text}</p>}
      </div>
      <button
        type="button"
        className={`toggle ${checked ? "on" : ""}`}
        role="switch"
        aria-checked={Boolean(checked)}
        aria-label={label}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}
function Modal({ title, children, onClose, wide = false }) {
  const dialog = useRef(null),
    previousFocus = useRef(document.activeElement);
  useEffect(() => {
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    const key = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const nodes = [
          ...dialog.current.querySelectorAll(
            "button,input,textarea,select,a[href]",
          ),
        ].filter((n) => !n.disabled);
        if (!nodes.length) return;
        if (
          e.shiftKey &&
          (document.activeElement === nodes[0] ||
            document.activeElement === dialog.current)
        ) {
          e.preventDefault();
          nodes.at(-1).focus();
        } else if (!e.shiftKey && document.activeElement === nodes.at(-1)) {
          e.preventDefault();
          nodes[0].focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", key);
      previousFocus.current?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <section
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`modal ${wide ? "wide" : ""}`}
      >
        <header>
          <h2>{title}</h2>
          <IconButton icon={X} label={t("Close")} onClick={onClose} />
        </header>
        {children}
      </section>
    </div>
  );
}
function Auth({ setup, onDone }) {
  const [password, setPassword] = useState(""),
    [setupToken, setToken] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/auth/${setup ? "setup" : "login"}`, {
        method: "POST",
        body: {
          password,
          setupToken,
        },
      });
      onDone();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <div className="auth-art">
        <div className="auth-orbit">
          <Radar size={110} />
        </div>
        <span className="eyebrow">YOUR NEXT CHAPTER STARTS HERE</span>
        <h1>
          {" "}
          {t("The right opportunity,")} <br />
          <em> {t("at the right time.")} </em>
        </h1>
        <p>
          {" "}
          {t(
            "Your personal radar for discovering job opportunities.",
          )} <br /> {t("Focused, organized and always one step ahead.")}{" "}
        </p>
        <div className="auth-features">
          <span>
            <ShieldCheck size={18} /> {t("Your data stays with you")}{" "}
          </span>
          <span>
            <Sparkles size={18} /> {t("Smart and cost-conscious")}{" "}
          </span>
        </div>
      </div>
      <div className="auth-form">
        <LanguageSwitcher />
        <div className="brand">
          <div>
            <Radar size={25} />
          </div>
          <b dir="ltr">
            jobradar<span>®</span>
          </b>
        </div>
        <span className="eyebrow">
          {setup ? "LET’S SET THINGS UP" : "WELCOME BACK"}
        </span>
        <h2>{setup ? t("Start your radar") : t("Welcome back")}</h2>
        <p>
          {setup
            ? t("Choose a secure password for your personal dashboard.")
            : t("Enter your password to sign in to your dashboard.")}
        </p>
        <form onSubmit={submit}>
          <Field
            label={t("Password")}
            hint={
              setup
                ? t("At least 12 characters. Use a strong, unique password.")
                : ""
            }
          >
            <input
              autoFocus
              type="password"
              dir="ltr"
              autoComplete={setup ? "new-password" : "current-password"}
              minLength={setup ? 12 : 1}
              maxLength={200}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {setup && (
            <Field
              label={t("Setup token")}
              hint={t(
                "Enter the SETUP_TOKEN configured during installation, if any.",
              )}
            >
              <input
                dir="ltr"
                type="password"
                value={setupToken}
                onChange={(e) => setToken(e.target.value)}
              />
            </Field>
          )}
          {error && (
            <div role="alert" className="error-box">
              {error}
            </div>
          )}
          <button disabled={busy} className="button primary full">
            {busy ? (
              <Loader2 className="spin" size={18} />
            ) : (
              <ArrowLeft size={18} />
            )}{" "}
            {setup ? t("Create your dashboard") : t("Sign in")}
          </button>
        </form>
        <small className="auth-note">
          {" "}
          {t(
            "For personal use. Applications are never submitted automatically.",
          )}{" "}
        </small>
      </div>
    </main>
  );
}
const nav = [
  {
    id: "discovery",
    get title() {
      return t("Web discoveries");
    },
    icon: Search,
  },
  {
    id: "dashboard",
    get title() {
      return t("Overview");
    },
    icon: LayoutDashboard,
  },
  {
    id: "jobs",
    get title() {
      return t("Job opportunities");
    },
    icon: BriefcaseBusiness,
  },
  {
    id: "pipeline",
    get title() {
      return t("Application pipeline");
    },
    icon: Workflow,
  },
  {
    id: "sources",
    get title() {
      return t("Search sources");
    },
    icon: Globe2,
  },
  {
    id: "monitor",
    get title() {
      return t("Monitoring");
    },
    icon: Activity,
  },
  {
    id: "settings",
    get title() {
      return t("Radar settings");
    },
    icon: Settings2,
  },
];
function App() {
  useLanguage();
  const [auth, setAuth] = useState(null),
    [page, setPage] = useState(location.hash.slice(1) || "dashboard"),
    [data, setData] = useState(null),
    [connectionOk, setConnectionOk] = useState(false),
    [mobile, setMobile] = useState(false),
    [toast, setToast] = useState(null),
    [selected, setSelected] = useState(null),
    [refresh, setRefresh] = useState(0),
    [runningRequest, setRunningRequest] = useState(false);
  const toastTimer = useRef(null);
  const notify = useCallback((message, error = false) => {
    setToast({
      message,
      error,
    });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5500);
  }, []);
  const checkAuth = useCallback(
    () =>
      api("/auth")
        .then(setAuth)
        .catch((e) => notify(e.message, true)),
    [notify],
  );
  useEffect(() => {
    checkAuth();
  }, [checkAuth]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);
  useEffect(() => {
    const change = () => {
      const p = location.hash.slice(1);
      setPage(nav.some((n) => n.id === p) ? p : "dashboard");
      setMobile(false);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    if (!auth?.authenticated) return;
    let alive = true,
      inFlight = false;
    const load = () => {
      if (inFlight) return;
      inFlight = true;
      return api("/dashboard")
        .then((d) => {
          if (alive) {
            setData(d);
            setConnectionOk(true);
          }
        })
        .catch((e) => {
          if (e.status === 401) checkAuth();
          else if (alive) {
            setConnectionOk(false);
            notify(e.message, true);
          }
        })
        .finally(() => {
          inFlight = false;
        });
    };
    load();
    const interval = setInterval(load, 10000);
    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, [auth?.authenticated, refresh]);
  const reload = () => setRefresh((x) => x + 1);
  async function run() {
    setRunningRequest(true);
    try {
      await api("/runs", {
        method: "POST",
        body: {},
      });
      notify(
        t("Search started. Results will appear as sources are processed."),
      );
      reload();
    } catch (e) {
      notify(e.message, true);
    } finally {
      setRunningRequest(false);
    }
  }
  async function changeStatus(id, status) {
    try {
      await api(`/jobs/${id}`, {
        method: "PATCH",
        body: {
          status,
        },
      });
      notify(t("Status changed to “{0}”", labels[status]));
      reload();
      if (selected?.id === id) setSelected(await api(`/jobs/${id}`));
    } catch (e) {
      notify(e.message, true);
    }
  }
  async function openJob(id) {
    try {
      setSelected(await api(`/jobs/${id}`));
    } catch (e) {
      notify(e.message, true);
    }
  }
  if (!auth)
    return (
      <div className="loading-screen">
        <Radar className="spin" size={35} />
        <p> {t("Connecting to your radar…")} </p>
        {toast && <p>{toast.message}</p>}
      </div>
    );
  if (!auth.authenticated)
    return <Auth setup={auth.setupRequired} onDone={checkAuth} />;
  const runButton = (
    <button
      className="button primary"
      onClick={run}
      disabled={data?.running || runningRequest}
    >
      {data?.running ? (
        <Loader2 size={17} className="spin" />
      ) : (
        <Radar size={17} />
      )}
      <span>{data?.running ? t("Searching") : t("New search")}</span>
    </button>
  );
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? "visible" : ""}`}>
        <a className="brand" href="#dashboard">
          <div>
            <Radar size={25} />
          </div>
          <b dir="ltr">
            jobradar<span>®</span>
          </b>
        </a>
        <div className="workspace">
          <span className="avatar"> {t("M")} </span>
          <div>
            <strong> {t("Personal workspace")} </strong>
            <small> {t("Your next career move")} </small>
          </div>
          <Badge tone="dark"> {t("Personal")} </Badge>
        </div>
        <div className="nav-caption"> {t("DASHBOARD")} </div>
        <nav>
          {nav.map((item) => (
            <a
              key={item.id}
              className={page === item.id ? "active" : ""}
              href={`#${item.id}`}
            >
              <item.icon size={20} />
              <span>{item.title}</span>
              {item.id === "jobs" && (
                <b>
                  {number((data?.counts.new || 0) + (data?.counts.liked || 0))}
                </b>
              )}
              {item.id === "monitor" && data?.running && (
                <i className="live-dot" />
              )}
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="radar-status">
            <div className="status-symbol">
              <Radar size={25} />
            </div>
            <strong>
              {data?.running
                ? t("Your radar is searching")
                : data?.scheduleEnabled
                  ? t("Your radar is active")
                  : t("Your radar is ready")}
            </strong>
            <p>
              {data?.scheduleEnabled
                ? t(
                    "Automatic search every {0} hours",
                    number(data.intervalHours),
                  )
                : t("Enable scheduling in settings")}
            </p>
            <a href="#monitor">
              {" "}
              {t("View status")} <ArrowUpLeft size={15} />
            </a>
          </div>
          <button
            className="logout"
            onClick={async () => {
              try {
                await api("/auth/logout", {
                  method: "POST",
                  body: {},
                });
                setData(null);
                checkAuth();
              } catch (e) {
                notify(e.message, true);
              }
            }}
          >
            <LogOut size={18} /> {t("Sign out")}{" "}
          </button>
          <small className="version" dir="ltr">
            JOBRADAR / V1.0
          </small>
        </div>
      </aside>
      {mobile && (
        <button
          className="sidebar-scrim"
          aria-label={t("Close menu")}
          onClick={() => setMobile(false)}
        />
      )}
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <IconButton
              icon={Menu}
              label={t("Open menu")}
              onClick={() => setMobile(!mobile)}
            />
            <span> {t("Workspace")} </span>
            <ChevronLeft size={14} />
            <strong>{nav.find((n) => n.id === page)?.title}</strong>
          </div>
          <div className="topbar-right">
            <LanguageSwitcher />
            <span className="today">
              {new Date().toLocaleDateString(getLocale(), {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </span>
            <span className={`connection ${connectionOk ? "" : "offline"}`}>
              <i />
              {connectionOk
                ? t("Connected")
                : data
                  ? t("Reconnecting")
                  : t("Connecting")}
            </span>
            <div className="small-avatar"> {t("M")} </div>
          </div>
        </header>
        <main className="content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                {
                  {
                    discovery: "DISCOVER BEYOND THE USUAL",
                    dashboard: "YOUR CAREER, IN FOCUS",
                    jobs: "DISCOVER YOUR NEXT MOVE",
                    pipeline: "EVERY STEP COUNTS",
                    sources: "EXPAND YOUR HORIZONS",
                    monitor: "ALWAYS IN THE KNOW",
                    settings: "MAKE IT YOURS",
                  }[page]
                }
              </div>
              <h1>
                {
                  {
                    get discovery() {
                      return t("Search beyond saved sources.");
                    },
                    get dashboard() {
                      return t("One step closer to your next job.");
                    },
                    get jobs() {
                      return t("Job opportunities");
                    },
                    get pipeline() {
                      return t("Your application pipeline");
                    },
                    get sources() {
                      return t("Search sources");
                    },
                    get monitor() {
                      return t("Your radar, at a glance");
                    },
                    get settings() {
                      return t("Make your radar work for you");
                    },
                  }[page]
                }
              </h1>
              <p>
                {
                  {
                    get discovery() {
                      return t(
                        "Live web search, newly discovered companies and the evidence behind every result.",
                      );
                    },
                    get dashboard() {
                      return t(
                        "All your opportunities in one place. Focus on the right fit.",
                      );
                    },
                    get jobs() {
                      return t(
                        "Real opportunities, ranked by how well they fit you.",
                      );
                    },
                    get pipeline() {
                      return t(
                        "From your first saved job to an offer, stay in control of every step.",
                      );
                    },
                    get sources() {
                      return t(
                        "From job boards to your favorite companies’ career pages.",
                      );
                    },
                    get monitor() {
                      return t(
                        "Track everything, from search runs to AI usage.",
                      );
                    },
                    get settings() {
                      return t(
                        "Manage your preferences, search schedule and AI budget.",
                      );
                    },
                  }[page]
                }
              </p>
            </div>
            <div className="heading-actions">
              {page === "jobs" && (
                <a className="button secondary" href="/api/jobs/export">
                  <ArrowDownToLine size={17} /> {t("Export CSV")}{" "}
                </a>
              )}
              {runButton}
            </div>
          </div>
          {page === "dashboard" && (
            <Dashboard
              data={data}
              openJob={openJob}
              refresh={refresh}
              runButton={runButton}
            />
          )}{" "}
          {page === "jobs" && (
            <Jobs
              refresh={refresh}
              openJob={openJob}
              changeStatus={changeStatus}
              notify={notify}
            />
          )}{" "}
          {page === "pipeline" && (
            <Pipeline refresh={refresh} openJob={openJob} notify={notify} />
          )}{" "}
          {page === "discovery" && (
            <Discoveries refresh={refresh} reload={reload} notify={notify} />
          )}
          {page === "sources" && (
            <Sources
              refresh={refresh}
              reload={reload}
              notify={notify}
              running={data?.running}
            />
          )}{" "}
          {page === "monitor" && (
            <Monitor data={data} refresh={refresh} notify={notify} />
          )}{" "}
          {page === "settings" && <Settings reload={reload} notify={notify} />}
          <footer className="page-footer">
            <span>
              <Radar size={14} /> {t("Built for your next move")}{" "}
            </span>
            <span> {t("You always decide when to apply.")} </span>
          </footer>
        </main>
      </div>
      {toast && (
        <div className={`toast ${toast.error ? "error" : ""}`} role="status">
          {toast.error ? <CircleHelp size={20} /> : <CheckCheck size={20} />}
          <span>{toast.message}</span>
          <IconButton
            icon={X}
            label={t("Dismiss notification")}
            onClick={() => setToast(null)}
          />
        </div>
      )}
      {selected && (
        <JobDetail
          job={selected}
          onClose={() => setSelected(null)}
          changeStatus={changeStatus}
          notify={notify}
          reload={reload}
        />
      )}
    </div>
  );
}
function Chart({ trend = [] }) {
  const days = Array.from(
    {
      length: 14,
    },
    (_, i) => {
      const day = new Date(Date.now() - (13 - i) * 86400000)
        .toISOString()
        .slice(0, 10);
      return {
        day,
        added: 0,
        duplicates: 0,
        ...trend.find((t) => t.day === day),
      };
    },
  );
  const max = Math.max(5, ...days.map((d) => d.added));
  const points = days
    .map((d, i) => `${20 + i * 44},${142 - (d.added / max) * 110}`)
    .join(" ");
  return (
    <div className="chart">
      <svg
        viewBox="0 0 612 175"
        role="img"
        aria-label={t("New opportunities over the last 14 days")}
      >
        <defs>
          <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2c8268" stopOpacity=".18" />
            <stop offset="100%" stopColor="#2c8268" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[32, 68, 105, 142].map((y) => (
          <line
            key={y}
            x1="16"
            y1={y}
            x2="600"
            y2={y}
            stroke="#e9ece8"
            strokeDasharray="4 5"
          />
        ))}
        <polygon points={`20,142 ${points} 592,142`} fill="url(#fill)" />
        <polyline
          points={points}
          fill="none"
          stroke="#27765c"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {days.map((d, i) => (
          <g key={d.day}>
            <circle
              cx={20 + i * 44}
              cy={142 - (d.added / max) * 110}
              r="3"
              fill="#27765c"
            >
              <title>
                {d.day}: {d.added}
              </title>
            </circle>
            {i % 3 === 0 && (
              <text
                x={20 + i * 44}
                y="168"
                textAnchor="middle"
                fill="#949c94"
                fontSize="10"
              >
                {new Date(d.day).toLocaleDateString(getLocale(), {
                  day: "numeric",
                  month: "short",
                })}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
function Dashboard({ data, openJob, refresh, runButton }) {
  const [jobs, setJobs] = useState([]);
  useEffect(() => {
    let alive = true;
    api("/jobs?sort=score")
      .then((d) => {
        if (alive) setJobs(d.items.slice(0, 3));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [refresh, data?.running]);
  if (!data)
    return (
      <div className="panel loading">
        <Loader2 className="spin" /> {t("Loading data…")}{" "}
      </div>
    );
  const total = Object.values(data.counts).reduce((a, b) => a + b, 0),
    budget = Math.min(100, (data.tokensToday / data.dailyTokenBudget) * 100);
  return (
    <>
      <section className="welcome-banner">
        <div>
          <Badge tone="light">
            <i className="live-dot" />
            {data.scheduleEnabled
              ? t("Automatic search is on")
              : t("Ready to discover new opportunities")}
          </Badge>
          <h2> {t("Your next job could be just around the corner.")} </h2>
          <p>
            {data.scheduleEnabled
              ? t(
                  data.webDiscoveryEnabled
                    ? "Your radar searches the web and checks additional sources every {0} hours."
                    : "Your radar checks selected sources every {0} hours. Stay ahead of your next opportunity.",
                  number(data.intervalHours),
                )
              : t(
                  "Set your preferences, choose your sources and let your radar discover opportunities.",
                )}
          </p>
          <a href="#settings">
            {" "}
            {t("Set search preferences")} <ArrowLeft size={17} />
          </a>
        </div>
        <div className="banner-visual" aria-hidden="true">
          <div className="radar-ring ring-one" />
          <div className="radar-ring ring-two" />
          <div className="radar-ring ring-three" />
          <Radar size={88} />
          <span className="radar-blip b1" />
          <span className="radar-blip b2" />
          <div className="floating-card">
            <Check size={15} /> {t("Your next opportunity")}{" "}
          </div>
        </div>
      </section>
      <div className="stats-grid">
        {[
          {
            get title() {
              return t("Opportunities discovered");
            },
            value: total,
            icon: BriefcaseBusiness,
            caption: t("{0} opportunities to review", number(data.counts.new)),
            color: "green",
          },
          {
            get title() {
              return t("Saved opportunities");
            },
            value: data.counts.liked,
            icon: ThumbsUp,
            get caption() {
              return t("Ready for a closer look");
            },
            color: "orange",
          },
          {
            get title() {
              return t("Applications tracked");
            },
            value:
              (data.counts.applied || 0) +
              (data.counts.interview || 0) +
              (data.counts.offer || 0) +
              (data.counts.rejected || 0),
            icon: ArrowUpLeft,
            caption: t(
              "{0} opportunities at the interview stage",
              number(data.counts.interview),
            ),
            color: "blue",
          },
          {
            get title() {
              return t("Duplicates detected");
            },
            value: data.duplicates,
            icon: ShieldCheck,
            get caption() {
              return t("Rediscovered, without cluttering your list");
            },
            color: "purple",
          },
        ].map((s) => (
          <div className="stat-card" key={s.title}>
            <div>
              <span>{s.title}</span>
              <div className={`stat-icon ${s.color}`}>
                <s.icon size={19} />
              </div>
            </div>
            <strong>{number(s.value)}</strong>
            <small>{s.caption}</small>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel discovery-panel">
          <div className="panel-heading">
            <div>
              <h2> {t("Opportunity discovery")} </h2>
              <p> {t("New opportunities after deduplication")} </p>
            </div>
            <span className="subtle-label"> {t("Last 14 days")} </span>
          </div>
          <div className="chart-summary">
            <strong>
              {number(data.trend.reduce((a, d) => a + d.added, 0))}
            </strong>
            <span>
              <i /> {t("new opportunities")}{" "}
            </span>
          </div>
          <Chart trend={data.trend} />
        </section>
        <section className="panel schedule-panel">
          <div className="panel-heading">
            <h2> {t("Search status")} </h2>
            <Clock3 size={19} />
          </div>
          <div className="schedule-clock">
            <Radar size={23} />
            <div>
              <small> {t("Next run")} </small>
              <strong>
                {data.running
                  ? t("Running…")
                  : data.nextRunAt
                    ? date(data.nextRunAt)
                    : t("Scheduling is off")}
              </strong>
            </div>
          </div>
          <div className="info-line">
            <span> {t("Run interval")} </span>
            <b>
              {" "}
              {t("Every")} {number(data.intervalHours)} {t("hours")}{" "}
            </b>
          </div>
          <div className="info-line">
            <span> {t("Active sources")} </span>
            <b>
              {number(data.sources.enabled)} {t("of")}{" "}
              {number(data.sources.total)} {t("sources")}{" "}
            </b>
          </div>
          <div className="info-line">
            <span> {t("Last run")} </span>
            <Badge
              tone={data.recentRuns[0]?.status === "success" ? "green" : "gray"}
            >
              {runLabels[data.recentRuns[0]?.status] || t("Not run yet")}
            </Badge>
          </div>
          <a className="text-link" href="#monitor">
            {" "}
            {t("View all run reports")} <ArrowLeft size={16} />
          </a>
        </section>
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2> {t("Recommended opportunities")} </h2>
              <p> {t("Prioritized for your review")} </p>
            </div>
            <a className="text-link" href="#jobs">
              {" "}
              {t("All opportunities")} <ArrowLeft size={15} />
            </a>
          </div>
          {jobs.length ? (
            <div className="compact-jobs">
              {jobs.map((j) => (
                <button
                  key={j.id}
                  className="compact-job"
                  onClick={() => openJob(j.id)}
                >
                  <CompanyAvatar company={j.company} />
                  <div>
                    <strong dir="auto">{j.title}</strong>
                    <span>
                      {j.company} <i>·</i> {j.location || t("Location unknown")}
                    </span>
                  </div>
                  <Score job={j} />
                  <ChevronLeft size={18} />
                </button>
              ))}
            </div>
          ) : (
            <Empty
              title={t("Your first opportunity awaits")}
              text={t(
                "Set your preferences and run a search to see your recommendations here.",
              )}
              action={runButton}
            />
          )}
        </section>
        <section className="panel ai-panel">
          <div className="panel-heading">
            <h2>
              <Sparkles size={18} /> {t("AI with a budget")}{" "}
            </h2>
            <Badge tone="gray">DeepSeek</Badge>
          </div>
          <p>
            {" "}
            {t(
              "Filter and deduplicate first, then analyze. Only selected opportunities use tokens.",
            )}{" "}
          </p>
          <div className="budget-amount">
            <strong>{number(data.tokensToday)}</strong>
            <span>
              / {number(data.dailyTokenBudget)} {t("tokens")}{" "}
            </span>
          </div>
          <div className="progress">
            <span
              style={{
                width: `${budget}%`,
              }}
            />
          </div>
          <div className="info-line">
            <span> {t("Today’s usage · UTC")} </span>
            <b>
              {number(Math.round(budget))} {t("% of budget")}{" "}
            </b>
          </div>
          <div className="info-line">
            <span>{t("Search requests today")}</span>
            <b>
              {number(data.webSearchesToday)} /{" "}
              {number(data.webDailyRequestBudget)}
            </b>
          </div>
          <div className="ai-state">
            <span
              className={`status-dot ${data.aiEnabled && data.hasApiKey ? "green" : ""}`}
            />
            {data.aiEnabled
              ? data.hasApiKey
                ? t("AI analysis is enabled")
                : t("Add your API key")
              : t("AI analysis is disabled")}
          </div>
          <a className="text-link" href="#settings">
            {" "}
            {t("Manage API key and budget")} <ArrowLeft size={16} />
          </a>
        </section>
      </div>
    </>
  );
}
function CompanyAvatar({ company }) {
  const colors = ["sage", "sand", "lavender", "sky"];
  return (
    <span
      className={`company-avatar ${colors[(company || "").charCodeAt(0) % 4]}`}
      dir="auto"
    >
      {(company || "?").slice(0, 2).toUpperCase()}
    </span>
  );
}
function Score({ job }) {
  const score = job.ai_score ?? job.score;
  return (
    <span
      className={`score ${score >= 70 ? "high" : ""}`}
      title={
        job.ai_score == null
          ? t("Keyword match score; not analyzed by AI")
          : t("DeepSeek score")
      }
    >
      {job.ai_score == null ? <TrendingUp size={13} /> : <Sparkles size={13} />}{" "}
      {number(score)} {t("%")}{" "}
    </span>
  );
}
function Jobs({ refresh, openJob, changeStatus, notify }) {
  const [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [sort, setSort] = useState("score"),
    [workplace, setWorkplace] = useState(""),
    [employment, setEmployment] = useState(""),
    [minScore, setMinScore] = useState(0),
    [page, setPage] = useState(1),
    [data, setData] = useState(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(query);
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [query]);
  useEffect(() => {
    let alive = true;
    setBusy(true);
    api(
      `/jobs?${new URLSearchParams({
        q: search,
        status,
        sort,
        workplace,
        employment,
        minScore: String(minScore),
        page: String(page),
      })}`,
    )
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e) => notify(e.message, true))
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [search, status, sort, workplace, employment, minScore, page, refresh]);
  function selectStatus(value) {
    setStatus(value);
    setPage(1);
  }
  return (
    <>
      <div className="job-tabs">
        <button
          className={status === "" ? "active" : ""}
          onClick={() => selectStatus("")}
        >
          {" "}
          {t("To review")}{" "}
        </button>
        {["liked", "applied", "interview", "deleted"].map((s) => (
          <button
            key={s}
            onClick={() => selectStatus(s)}
            className={status === s ? "active" : ""}
          >
            {labels[s]}
          </button>
        ))}
        <select
          aria-label={t("More statuses")}
          value={
            ["disliked", "offer", "rejected", "all"].includes(status)
              ? status
              : ""
          }
          onChange={(e) => e.target.value && selectStatus(e.target.value)}
        >
          <option value=""> {t("More statuses")} </option>
          {["disliked", "offer", "rejected", "all"].map((s) => (
            <option key={s} value={s}>
              {labels[s] || t("All statuses")}
            </option>
          ))}
        </select>
      </div>
      <div className="job-toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            aria-label={t("Search opportunities")}
            placeholder={t("Job title, company or location…")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <IconButton
              icon={X}
              label={t("Clear search")}
              onClick={() => setQuery("")}
            />
          )}
        </label>
        <div className="filter-controls">
          <select
            aria-label={t("Work modes")}
            value={workplace}
            onChange={(event) => {
              setWorkplace(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t("All work modes")}</option>
            {Object.entries(workModeOptions).map(([key, label]) => (
              <option key={key} value={key}>
                {t(label)}
              </option>
            ))}
          </select>
          <select
            aria-label={t("Employment types")}
            value={employment}
            onChange={(event) => {
              setEmployment(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t("All types")}</option>
            {Object.entries(employmentOptions).map(([key, label]) => (
              <option key={key} value={key}>
                {t(label)}
              </option>
            ))}
          </select>
          <select
            aria-label={t("Minimum score")}
            value={minScore}
            onChange={(e) => {
              setMinScore(Number(e.target.value));
              setPage(1);
            }}
          >
            <option value="0"> {t("All scores")} </option>
            <option value="50"> {t("Score 50 and above")} </option>
            <option value="70"> {t("Score 70 and above")} </option>
          </select>
          <select
            aria-label={t("Sort by")}
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="score"> {t("Best match")} </option>
            <option value="newest"> {t("Newest first")} </option>
            <option value="oldest"> {t("Oldest first")} </option>
            <option value="company"> {t("Company name")} </option>
          </select>
        </div>
      </div>
      <div className="results-heading">
        <span>
          {number(data?.total)} {t("opportunities")}{" "}
          <span className="muted"> {t("found")} </span>
        </span>
        <span className="muted">
          {busy ? t("Loading…") : t("AI scores are marked with ✧")}
        </span>
      </div>
      <div className={`jobs-grid ${busy ? "is-loading" : ""}`}>
        {data?.items.map((job) => (
          <article className="job-card" key={job.id}>
            <div className="job-card-top">
              <CompanyAvatar company={job.company} />
              <div>
                <span className="company-name" dir="auto">
                  {job.company}
                </span>
                <small>{relative(job.first_seen)}</small>
              </div>
              <Score job={job} />
            </div>
            <button
              className="job-title"
              onClick={() => openJob(job.id)}
              dir="auto"
            >
              {job.title}
            </button>
            <div className="job-meta">
              <span>
                <MapPin size={14} />
                {job.location || t("Location not provided")}
              </span>
              {job.workplace && job.workplace !== "unknown" && (
                <Badge tone="green">{t(workModeOptions[job.workplace])}</Badge>
              )}
              {job.match_target && (
                <Badge tone="gray">
                  {t(locationTargetOptions[job.match_target])}
                </Badge>
              )}
              {job.employment && <Badge tone="gray">{job.employment}</Badge>}
            </div>
            <p className="job-excerpt" dir="auto">
              {job.ai_reason ||
                job.excerpt ||
                t("Open the original listing for more details.")}
            </p>
            {job.salary && (
              <div className="salary" dir="auto">
                {job.salary}
              </div>
            )}
            <div className="job-card-footer">
              <button className="text-link" onClick={() => openJob(job.id)}>
                {" "}
                {t("View details")} <ArrowLeft size={16} />
              </button>
              <div className="job-actions">
                <IconButton
                  icon={ThumbsUp}
                  label={
                    job.status === "liked"
                      ? t("Remove from saved")
                      : t("Save opportunity")
                  }
                  className={`icon-button ${job.status === "liked" ? "selected" : ""}`}
                  onClick={() =>
                    changeStatus(
                      job.id,
                      job.status === "liked" ? "new" : "liked",
                    )
                  }
                />
                <IconButton
                  icon={ThumbsDown}
                  label={t("Not interested")}
                  onClick={() => changeStatus(job.id, "disliked")}
                />
                <IconButton
                  icon={Trash2}
                  label={t("Remove from list")}
                  onClick={() => changeStatus(job.id, "deleted")}
                />
              </div>
            </div>
          </article>
        ))}
      </div>
      {!busy && !data?.items.length && (
        <section className="panel">
          <Empty
            title={t("No opportunities match these filters")}
            text={t(
              "No verified matches yet. Search results awaiting verification are available in Web discoveries.",
            )}
            action={
              <a className="button secondary" href="#discovery">
                {t("Web discoveries")}
                <ExternalLink size={16} />
              </a>
            }
          />
        </section>
      )}
      {data && data.pages > 1 && (
        <div className="pagination">
          <button
            className="button secondary"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronRight size={16} /> {t("Previous")}{" "}
          </button>
          <span>
            {" "}
            {t("Page")} {number(page)} {t("of")} {number(data.pages)}
          </span>
          <button
            className="button secondary"
            disabled={page >= data.pages}
            onClick={() => setPage((p) => p + 1)}
          >
            {" "}
            {t("Next")} <ChevronLeft size={16} />
          </button>
        </div>
      )}
    </>
  );
}
function JobDetail({ job, onClose, changeStatus, notify, reload }) {
  const [notes, setNotes] = useState(job.notes),
    [saving, setSaving] = useState(false);
  async function saveNotes() {
    setSaving(true);
    try {
      await api(`/jobs/${job.id}`, {
        method: "PATCH",
        body: {
          notes,
        },
      });
      notify(t("Note saved"));
      reload();
    } catch (e) {
      notify(e.message, true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal title={t("Job details")} onClose={onClose} wide>
      <div className="detail-top">
        <CompanyAvatar company={job.company} />
        <div>
          <span>{job.company}</span>
          <h2 dir="auto">{job.title}</h2>
          <p>
            <MapPin size={15} />
            {job.location || t("Location not provided")}
          </p>
        </div>
        <Score job={job} />
      </div>
      <div className="detail-actions">
        <a
          className="button primary"
          href={job.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {" "}
          {t("View original listing")} <ExternalLink size={16} />
        </a>
        <select
          aria-label={t("Job status")}
          value={job.status}
          onChange={(e) => changeStatus(job.id, e.target.value)}
        >
          {Object.entries(labels).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <div className="notice">
        <ShieldCheck size={18} />
        <span>
          {" "}
          {t(
            "Opening a link does not change the status. After submitting an application, mark this job as Applied.",
          )}{" "}
        </span>
      </div>
      <div className="detail-info">
        {job.workplace && job.workplace !== "unknown" && (
          <Badge>{t(workModeOptions[job.workplace])}</Badge>
        )}
        {job.employment && <Badge tone="gray">{job.employment}</Badge>}
        {job.salary && <Badge tone="orange">{job.salary}</Badge>}
        <span>
          {" "}
          {t("Discovered:")} {date(job.first_seen)}
        </span>
        <span>
          {" "}
          {t("Published:")}{" "}
          {job.published_at ? date(job.published_at) : t("Not provided")}
        </span>
      </div>
      {job.remote_eligibility && (
        <div className="notice">
          <Globe2 size={18} />
          <span>
            <strong>{t("Remote eligibility")}: </strong>
            <span dir="auto">{job.remote_eligibility}</span>
          </span>
        </div>
      )}
      {job.ai_reason && (
        <div className="ai-reason">
          <Sparkles size={20} />
          <div>
            <b> {t("DeepSeek analysis")} </b>
            <p>{job.ai_reason}</p>
          </div>
        </div>
      )}
      <h3> {t("Job description")} </h3>
      <p className="job-description" dir="auto">
        {job.description ||
          t("The full description is available in the original listing.")}
      </p>
      <h3> {t("Sources for this listing")} </h3>
      <div className="detail-sources">
        {job.sources.map((s, i) => (
          <a key={i} href={s.url} target="_blank" rel="noopener noreferrer">
            <Link2 size={15} />
            {translateMessage(s.name)}
            <ExternalLink size={13} />
          </a>
        ))}
      </div>
      <Field label={t("Personal note")}>
        <textarea
          rows={4}
          maxLength={10000}
          placeholder={t(
            "Application date, interview notes or your next follow-up…",
          )}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>
      <button
        className="button secondary"
        disabled={saving}
        onClick={saveNotes}
      >
        {saving ? <Loader2 className="spin" size={16} /> : <Check size={16} />}{" "}
        {t("Save note")}{" "}
      </button>
      {job.history.length > 0 && (
        <>
          <h3> {t("Status history")} </h3>
          <div className="history">
            {job.history.map((h) => (
              <div key={h.id}>
                <span>
                  {labels[h.old_status]} ← {labels[h.new_status]}
                </span>
                <small>{date(h.created_at)}</small>
              </div>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}
function Pipeline({ refresh, openJob, notify }) {
  const columns = ["liked", "applied", "interview", "offer", "rejected"];
  const [data, setData] = useState({});
  useEffect(() => {
    let alive = true;
    Promise.all(
      columns.map((status) =>
        api(`/jobs?status=${status}&sort=newest`).then((d) => [status, d]),
      ),
    )
      .then((entries) => {
        if (alive) setData(Object.fromEntries(entries));
      })
      .catch((e) => notify(e.message, true));
    return () => {
      alive = false;
    };
  }, [refresh]);
  return (
    <>
      <div className="notice">
        <Workflow size={19} />
        <span>
          {" "}
          {t(
            "Change a job’s status in its details. Applied jobs and later stages are hidden from To review.",
          )}{" "}
        </span>
      </div>
      <div className="pipeline">
        {columns.map((s, i) => (
          <section key={s} className={`pipeline-column column-${i}`}>
            <h2>
              <span>
                <i />
                {labels[s]}
              </span>
              <b>{number(data[s]?.total)}</b>
            </h2>
            {data[s]?.items.map((j) => (
              <button
                className="pipeline-card"
                key={j.id}
                onClick={() => openJob(j.id)}
              >
                <CompanyAvatar company={j.company} />
                <strong dir="auto">{j.title}</strong>
                <span dir="auto">{j.company}</span>
                <small>
                  <MapPin size={12} />
                  {j.location || t("Unknown")}
                </small>
                <Score job={j} />
              </button>
            ))}
            {!data[s]?.items.length && (
              <p className="pipeline-empty">
                {" "}
                {t("No opportunities at this stage yet")}{" "}
              </p>
            )}
            {data[s]?.total > 20 && (
              <a className="text-link" href="#jobs">
                {" "}
                {t("Continue in the opportunities list")}{" "}
                <ArrowLeft size={14} />
              </a>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
function WebSettings({ settings, update }) {
  return (
    <>
      <div className="panel-heading">
        <div>
          <h2>{t("Live web discovery")}</h2>
          <p>
            {t(
              "Discover new listings and company boards automatically, not just saved sources.",
            )}
          </p>
        </div>
        <Search size={22} />
      </div>
      <Toggle
        label={t("Search the open web with DeepSeek")}
        text={
          settings.hasApiKey
            ? t("Your API key is saved.")
            : t("Add a DeepSeek API key to enable live web discovery.")
        }
        checked={settings.webDiscoveryEnabled}
        onChange={(value) => update("webDiscoveryEnabled", value)}
      />
      <div className="form-grid">
        {[
          ["webQueriesPerRun", "Search requests per run", 1, 10],
          ["webDailyRequestBudget", "Daily search request limit", 1, 100],
          ["webResultsPerQuery", "Results per query", 1, 50],
          ["webMaxPagesPerRun", "Pages checked per run", 1, 200],
          ["webMaxNewSourcesPerRun", "New company boards per run", 0, 10],
          ["webCacheHours", "Search cache duration · hours", 1, 72],
          ["maxSourcesPerRun", "Maximum saved sources checked per run", 1, 100],
        ].map(([key, label, min, max]) => (
          <Field key={key} label={t(label)}>
            <input
              required
              type="number"
              min={min}
              max={max}
              value={settings[key]}
              onChange={(event) => update(key, Number(event.target.value))}
            />
          </Field>
        ))}
      </div>
      <div className="notice">
        <Clock3 size={18} />
        <span>
          {t(
            "While scheduling is enabled, pending links are verified every 15 minutes without paid search requests. Up to 3 publishers are checked at once; each publisher is checked one page at a time.",
          )}
        </span>
      </div>
      <fieldset className="multi-choice">
        <legend>{t("Query languages")}</legend>
        <div className="choice-grid">
          {[
            ["en", "English"],
            ["es", "Spanish"],
          ].map(([key, label]) => (
            <label className="choice-option" key={key}>
              <input
                type="checkbox"
                checked={settings.webQueryLanguages.includes(key)}
                disabled={
                  settings.webQueryLanguages.length === 1 &&
                  settings.webQueryLanguages.includes(key)
                }
                onChange={(event) =>
                  update(
                    "webQueryLanguages",
                    event.target.checked
                      ? [...settings.webQueryLanguages, key]
                      : settings.webQueryLanguages.filter(
                          (value) => value !== key,
                        ),
                  )
                }
              />
              {t(label)}
            </label>
          ))}
        </div>
      </fieldset>
      <Field
        label={t("Custom search queries")}
        hint={t(
          "Optional, one query per line, up to 128 characters each. Leave empty to generate rotating queries from your preferences.",
        )}
      >
        <textarea
          rows={5}
          value={settings.webCustomQueries.join("\n")}
          onChange={(event) =>
            update("webCustomQueries", event.target.value.split("\n"))
          }
          placeholder="Madrid prácticas software\nMadrid part time developer"
        />
      </Field>
      <div className="notice">
        <ShieldCheck size={18} />
        <span>
          {t(
            "Search requests have a separate daily limit from model tokens. Search uses the same DeepSeek API key; paid requests are not retried automatically.",
          )}
        </span>
      </div>
    </>
  );
}
const verificationLabels = {
  pending: "Pending",
  verified: "Verified",
  unverified: "Unverified",
  filtered: "Filtered",
  unavailable: "Unavailable",
  source_added: "Company board discovered",
  dismissed: "Dismissed",
};
function Discoveries({ refresh, reload, notify }) {
  const [data, setData] = useState(null),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState("all"),
    [review, setReview] = useState(""),
    [page, setPage] = useState(1);
  useEffect(() => {
    let alive = true,
      inFlight = false;
    const load = () => {
      if (inFlight) return;
      inFlight = true;
      return api(
        `/discovery?${new URLSearchParams({ q: query, status, review, page: String(page) })}`,
      )
        .then((result) => {
          if (alive) setData(result);
        })
        .catch((error) => {
          if (alive) notify(error.message, true);
        })
        .finally(() => {
          inFlight = false;
        });
    };
    const delay = setTimeout(load, 250),
      interval = setInterval(load, 10000);
    return () => {
      alive = false;
      clearTimeout(delay);
      clearInterval(interval);
    };
  }, [refresh, query, status, review, page]);
  async function changeReview(id, reviewStatus) {
    try {
      await api(`/discovery/${id}`, {
        method: "PATCH",
        body: { reviewStatus },
      });
      notify(t("Review status updated"));
      reload();
    } catch (error) {
      notify(error.message, true);
    }
  }
  if (!data)
    return (
      <div className="loading">
        <Loader2 className="spin" />
        {t("Loading data…")}
      </div>
    );
  return (
    <>
      {(!data.hasApiKey || !data.enabled) && (
        <div className="notice">
          <Search size={20} />
          <span>
            {t(
              !data.hasApiKey
                ? "Add a DeepSeek API key to enable live web discovery."
                : "Web discovery is disabled.",
            )}
          </span>
          <a className="text-link" href="#settings">
            {t("Radar settings")}
            <ArrowLeft size={15} />
          </a>
        </div>
      )}
      <div className="stats-grid">
        <div className="stat-card">
          <span>{t("Search requests today")}</span>
          <strong>
            {number(data.requestsToday)}{" "}
            <small>/ {number(data.dailyRequestBudget)}</small>
          </strong>
        </div>
        <div className="stat-card">
          <span>{t("Search results")}</span>
          <strong>
            {number(Object.values(data.counts).reduce((a, b) => a + b, 0))}
          </strong>
        </div>
        <div className="stat-card">
          <span>{t("Verified listings")}</span>
          <strong>{number(data.counts.verified)}</strong>
        </div>
        <div className="stat-card">
          <span>{t("Discovered company boards")}</span>
          <strong>
            {number(data.discoveredSources ?? data.counts.source_added)}
          </strong>
        </div>
      </div>
      {data.latestRun?.discovery_note && (
        <div className="notice">
          <Activity size={18} />
          <Badge
            tone={
              ["failed", "blocked"].includes(data.latestRun.discovery_status)
                ? "orange"
                : "green"
            }
          >
            {runLabels[data.latestRun.discovery_status] ||
              data.latestRun.discovery_status}
          </Badge>
          <span>{translateMessage(data.latestRun.discovery_note)}</span>
        </div>
      )}
      <div className="job-toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            aria-label={t("Search opportunities")}
            placeholder={t("Search title or URL…")}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <div className="filter-controls">
          <select
            aria-label={t("Verification status")}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">{t("All verification statuses")}</option>
            {Object.entries(verificationLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {t(label)}
              </option>
            ))}
          </select>
          <select
            aria-label={t("Change review status")}
            value={review}
            onChange={(event) => {
              setReview(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t("To review")}</option>
            <option value="all">{t("All statuses")}</option>
            {Object.entries(labels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="results-heading">
        <span>
          {number(data.total)} {t("Results")}
        </span>
      </div>
      <div className="jobs-grid">
        {data.items.map((lead) => (
          <article className="job-card" key={lead.id}>
            <div className="lead-meta">
              <Badge tone={lead.status === "verified" ? "green" : "gray"}>
                {t(verificationLabels[lead.status] || lead.status)}
              </Badge>
              <small>{date(lead.last_seen)}</small>
            </div>
            <h2 className="lead-title" dir="auto">
              {lead.title || new URL(lead.url).hostname}
            </h2>
            <small className="lead-domain" dir="ltr">
              {new URL(lead.url).hostname}
            </small>
            <p className="job-excerpt" dir="auto">
              {lead.snippet}
            </p>
            <details className="lead-full-details">
              <summary>{t("Search details")}</summary>
              <p dir="auto">{lead.snippet}</p>
              {lead.search_query && (
                <>
                  <strong>{t("Found by query")}</strong>
                  <p dir="auto">{lead.search_query}</p>
                </>
              )}
            </details>
            {lead.reason && (
              <p className="lead-reason" dir="auto">
                {translateMessage(lead.reason)}
              </p>
            )}
            {lead.status !== "verified" && (
              <small className="lead-disclaimer">
                {t(
                  "This is a search lead, not a verified job. Check the original page before applying.",
                )}
              </small>
            )}
            <div className="lead-actions">
              <a
                className="button secondary"
                href={lead.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Review original result")}
                <ExternalLink size={14} />
              </a>
              <select
                aria-label={t("Change review status")}
                value={lead.review_status}
                onChange={(event) => changeReview(lead.id, event.target.value)}
              >
                {Object.entries(labels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </article>
        ))}
      </div>
      {!data.items.length && (
        <section className="panel">
          <Empty
            title={t("No web discoveries yet")}
            text={t(
              "Add your DeepSeek API key, enable web discovery, then run a search.",
            )}
          />
        </section>
      )}
      {data.pages > 1 && (
        <div className="pagination">
          <button
            className="button secondary"
            disabled={page === 1}
            onClick={() => setPage((value) => value - 1)}
          >
            {t("Previous")}
          </button>
          <span>{t("Page {0} of {1}", number(page), number(data.pages))}</span>
          <button
            className="button secondary"
            disabled={page >= data.pages}
            onClick={() => setPage((value) => value + 1)}
          >
            {t("Next")}
          </button>
        </div>
      )}
      <section className="panel usage-panel">
        <div className="panel-heading">
          <h2>{t("Latest web queries")}</h2>
          <Search size={18} />
        </div>
        {data.queries.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t("Time")}</th>
                  <th>{t("Query")}</th>
                  <th>{t("Status")}</th>
                  <th>{t("Results")}</th>
                </tr>
              </thead>
              <tbody>
                {data.queries.map((item) => (
                  <tr key={item.id}>
                    <td>{date(item.created_at)}</td>
                    <td className="query-cell" dir="auto">
                      {item.query}
                      {item.error && <small>{item.error}</small>}
                    </td>
                    <td>{runLabels[item.status] || item.status}</td>
                    <td>{number(item.result_count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="quiet-empty">{t("No search queries recorded yet.")}</p>
        )}
      </section>
    </>
  );
}

function Sources({ refresh, reload, notify, running }) {
  const [sources, setSources] = useState([]),
    [adding, setAdding] = useState(false),
    [form, setForm] = useState({
      name: "",
      type: "greenhouse",
      target: "",
    }),
    [busy, setBusy] = useState(false),
    [deleting, setDeleting] = useState(null);
  useEffect(() => {
    let alive = true;
    api("/sources")
      .then((d) => {
        if (alive) setSources(d);
      })
      .catch((e) => notify(e.message, true));
    return () => {
      alive = false;
    };
  }, [refresh]);
  async function add(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/sources", {
        method: "POST",
        body: form,
      });
      setAdding(false);
      setForm({
        name: "",
        type: "greenhouse",
        target: "",
      });
      reload();
      notify(t("New source added"));
    } catch (e) {
      notify(e.message, true);
    } finally {
      setBusy(false);
    }
  }
  async function toggle(source) {
    try {
      await api(`/sources/${source.id}`, {
        method: "PATCH",
        body: {
          enabled: !source.enabled,
        },
      });
      reload();
    } catch (e) {
      notify(e.message, true);
    }
  }
  async function remove() {
    try {
      await api(`/sources/${deleting.id}`, {
        method: "DELETE",
        body: {},
      });
      reload();
      setDeleting(null);
      notify(
        t("Source removed. Saved jobs and their statuses were preserved."),
      );
    } catch (e) {
      notify(e.message, true);
    }
  }
  const hints = {
    get greenhouse() {
      return t(
        "Board ID such as stripe, or https://job-boards.greenhouse.io/stripe",
      );
    },
    get lever() {
      return t("Company ID or https://jobs.lever.co/company");
    },
    get ashby() {
      return t("Company ID or https://jobs.ashbyhq.com/company");
    },
    get rss() {
      return t("Public HTTPS RSS or Atom feed; up to 300 entries per run");
    },
    get career() {
      return t(
        "HTTPS career page with JobPosting JSON-LD; checks up to 8 internal links",
      );
    },
    get remotive() {
      return t("Public remote jobs feed; no API key required");
    },
    get arbeitnow() {
      return t("Public jobs feed focused on Germany; fetches its latest page");
    },
  };
  return (
    <>
      <div className="section-toolbar">
        <div className="inline-stat">
          <Globe2 size={18} />
          <strong>{number(sources.length)}</strong> {t("sources")}{" "}
          <span className="muted">
            / {number(sources.filter((s) => s.enabled).length)}{" "}
            {t("active")}{" "}
          </span>
        </div>
        <button className="button primary" onClick={() => setAdding(true)}>
          <Plus size={17} /> {t("Add source")}{" "}
        </button>
      </div>
      <div className="source-grid">
        {sources.map((s) => (
          <article className="panel source-card" key={s.id}>
            <div className="source-top">
              <div className={`source-logo ${s.type}`}>
                <Globe2 size={25} />
              </div>
              <div>
                <h2>{translateMessage(s.name)}</h2>
                <Badge tone={s.origin === "web" ? "green" : "gray"}>
                  {t(
                    s.origin === "web"
                      ? "Discovered automatically"
                      : "Additional source",
                  )}
                </Badge>
                <span className="source-type" dir="ltr">
                  {s.type.toUpperCase()}
                </span>
              </div>
              <button
                className={`toggle ${s.enabled ? "on" : ""}`}
                role="switch"
                aria-label={t("Enable {0}", translateMessage(s.name))}
                aria-checked={Boolean(s.enabled)}
                onClick={() => toggle(s)}
              >
                <span />
              </button>
            </div>
            <p className="source-target" dir="auto">
              {s.target || hints[s.type]}
            </p>
            <div className="source-metrics">
              <div>
                <span> {t("Last fetched")} </span>
                <strong>{date(s.last_fetched)}</strong>
              </div>
              <div>
                <span> {t("Jobs in last response")} </span>
                <strong>{number(s.count)}</strong>
              </div>
            </div>
            {s.last_error && (
              <div className="error-box small" dir="auto">
                {translateMessage(s.last_error)}
              </div>
            )}
            <div className="source-footer">
              <Badge
                tone={
                  !s.enabled
                    ? "gray"
                    : s.last_error
                      ? "orange"
                      : s.last_success
                        ? "green"
                        : "gray"
                }
              >
                {!s.enabled
                  ? t("Disabled")
                  : s.last_error
                    ? t("Needs attention")
                    : s.last_success
                      ? t("Connected")
                      : t("Awaiting first run")}
              </Badge>
              <IconButton
                icon={Trash2}
                label={t("Remove {0}", translateMessage(s.name))}
                disabled={running}
                onClick={() => setDeleting(s)}
              />
            </div>
          </article>
        ))}
        <button className="add-source-card" onClick={() => setAdding(true)}>
          <span>
            <Plus size={25} />
          </span>
          <strong> {t("Your next source")} </strong>
          <p> {t("Add a company career page or job board")} </p>
        </button>
      </div>
      <div className="notice source-notice">
        <CircleHelp size={20} />
        <div>
          <strong> {t("Transparent coverage, trustworthy results")} </strong>
          <p>
            {" "}
            {t(
              "Live web search discovers new sources automatically. Saved feeds and company boards provide additional coverage. Not every website allows extraction; unverified search results remain separate from verified jobs.",
            )}{" "}
          </p>
        </div>
      </div>
      {adding && (
        <Modal
          title={t("Add a search source")}
          onClose={() => setAdding(false)}
        >
          <form onSubmit={add}>
            <Field label={t("Company or source name")}>
              <input
                required
                maxLength={100}
                placeholder={t("For example, Stripe")}
                value={form.name}
                onChange={(e) =>
                  setForm({
                    ...form,
                    name: e.target.value,
                  })
                }
              />
            </Field>
            <Field label={t("Source type")}>
              <select
                value={form.type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    type: e.target.value,
                    target: "",
                  })
                }
              >
                {Object.entries({
                  get greenhouse() {
                    return t("Greenhouse · Company board");
                  },
                  get lever() {
                    return t("Lever · Company board");
                  },
                  get ashby() {
                    return t("Ashby · Company board");
                  },
                  get career() {
                    return t("Company career page · JSON-LD");
                  },
                  get rss() {
                    return t("RSS / Atom feed");
                  },
                  get remotive() {
                    return t("Remotive · Remote jobs");
                  },
                  get arbeitnow() {
                    return t("Arbeitnow · European jobs");
                  },
                }).map(([v, l]) => (
                  <option value={v} key={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            {!["remotive", "arbeitnow"].includes(form.type) && (
              <Field
                label={
                  ["career", "rss"].includes(form.type)
                    ? t("Page or feed URL")
                    : t("Board ID or career page URL")
                }
                hint={hints[form.type]}
              >
                <input
                  required
                  dir="ltr"
                  value={form.target}
                  maxLength={2000}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      target: e.target.value,
                    })
                  }
                />
              </Field>
            )}
            <div className="form-footer">
              <button className="button primary" disabled={busy}>
                {busy ? (
                  <Loader2 className="spin" size={17} />
                ) : (
                  <Plus size={17} />
                )}{" "}
                {t("Add source")}{" "}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {deleting && (
        <Modal title={t("Delete source")} onClose={() => setDeleting(null)}>
          <p>
            {" "}
            {t("Delete source “")} {deleting.name}{" "}
            {t(
              "”? Saved jobs and application statuses will be preserved.",
            )}{" "}
          </p>
          <div className="form-footer">
            <button className="button danger" onClick={remove}>
              {" "}
              {t("Delete source")}{" "}
            </button>
            <button
              className="button secondary"
              onClick={() => setDeleting(null)}
            >
              {" "}
              {t("Cancel")}{" "}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function Monitor({ data, refresh, notify }) {
  const [runs, setRuns] = useState([]),
    [expanded, setExpanded] = useState(null);
  useEffect(() => {
    let alive = true,
      inFlight = false;
    const load = () => {
      if (inFlight) return;
      inFlight = true;
      return api("/runs")
        .then((d) => {
          if (alive) setRuns(d);
        })
        .catch((e) => {
          if (alive) notify(e.message, true);
        })
        .finally(() => {
          inFlight = false;
        });
    };
    load();
    const interval = setInterval(load, 8000);
    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, [refresh]);
  if (!data) return null;
  const duration = (r) => {
    const seconds = Math.max(
      0,
      Math.round(
        ((r.finished_at ? Date.parse(r.finished_at) : Date.now()) -
          Date.parse(r.started_at)) /
          1000,
      ),
    );
    return t("{0} seconds", number(seconds));
  };
  return (
    <>
      <div className="monitor-status panel">
        <span className={`big-status ${data.running ? "pulsing" : ""}`}>
          <Activity size={25} />
        </span>
        <div>
          <h2>
            {data.running
              ? t("Your radar is collecting opportunities")
              : t("The service is ready and available")}
          </h2>
          <p>
            {data.scheduleEnabled
              ? t(
                  "Next run: {0} · Every {1} hours",
                  date(data.nextRunAt),
                  number(data.intervalHours),
                )
              : t("Scheduling is off. You can still run a manual search.")}
          </p>
        </div>
        <Badge tone={data.running ? "orange" : "green"}>
          {data.running ? t("Running") : t("Ready")}
        </Badge>
      </div>
      <div className="stats-grid monitor-stats">
        <div className="stat-card">
          <span> {t("Service uptime")} </span>
          <strong>
            {number(Math.floor(data.system.uptime / 3600))}
            <small> {t("hours")} </small>
          </strong>
          <small> {t("Since the process last started")} </small>
        </div>
        <div className="stat-card">
          <span> {t("Memory usage")} </span>
          <strong>
            {number(data.system.memoryMB)}
            <small> MB</small>
          </strong>
          <small dir="ltr">Node.js {data.system.node}</small>
        </div>
        <div className="stat-card">
          <span> {t("Sources with errors")} </span>
          <strong>{number(data.sources.errors)}</strong>
          <small>
            {" "}
            {t("of")} {number(data.sources.enabled)} {t("active sources")}{" "}
          </small>
        </div>
        <div className="stat-card">
          <span> {t("Tokens used or reserved today")} </span>
          <strong>{number(data.tokensToday)}</strong>
          <small>
            {" "}
            {t("Budget:")} {number(data.dailyTokenBudget)}{" "}
            {t("· Day starts at 00:00 UTC")}{" "}
          </small>
        </div>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2> {t("Search run reports")} </h2>
            <p>
              {" "}
              {t("Last 50 runs. Select a run to see its source reports.")}{" "}
            </p>
          </div>
          <Badge tone="gray"> {t("Updates every 8 seconds")} </Badge>
        </div>
        {!runs.length ? (
          <Empty
            title={t("No reports yet")}
            text={t(
              "Run your first search to see source statuses and results here.",
            )}
          />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th> {t("Run / started")} </th>
                  <th> {t("Status")} </th>
                  <th> {t("Fetched")} </th>
                  <th> {t("New")} </th>
                  <th> {t("Duplicates")} </th>
                  <th> {t("Filtered")} </th>
                  <th> {t("Duration")} </th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <React.Fragment key={r.id}>
                    <tr
                      className="clickable"
                      onClick={() =>
                        setExpanded(expanded === r.id ? null : r.id)
                      }
                    >
                      <td>
                        <button
                          className="table-run-button"
                          aria-label={t("Details for run {0}", r.id)}
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpanded(expanded === r.id ? null : r.id);
                          }}
                        >
                          #{number(r.id)} · {date(r.started_at)}
                        </button>
                        <small>
                          {r.trigger === "manual"
                            ? t("Manual run")
                            : r.trigger === "verification"
                              ? t("Pending verification")
                              : t("Scheduled")}
                        </small>
                      </td>
                      <td>
                        <Badge
                          tone={
                            r.status === "success"
                              ? "green"
                              : r.status === "failed"
                                ? "red"
                                : "orange"
                          }
                        >
                          {runLabels[r.status]}
                        </Badge>
                      </td>
                      <td>{number(r.fetched)}</td>
                      <td className="text-green">+{number(r.added)}</td>
                      <td>{number(r.duplicates)}</td>
                      <td>{number(r.filtered)}</td>
                      <td>{duration(r)}</td>
                      <td>
                        <ChevronLeft size={16} />
                      </td>
                    </tr>
                    {expanded === r.id && (
                      <tr>
                        <td colSpan={8} className="run-expanded">
                          {r.discovery_note && (
                            <div className="notice">
                              <Search size={16} />
                              <span>{translateMessage(r.discovery_note)}</span>
                            </div>
                          )}
                          {r.ai_note && (
                            <div className="notice">
                              <Sparkles size={16} />
                              <span>{translateMessage(r.ai_note)}</span>
                            </div>
                          )}
                          {r.error && (
                            <div className="error-box" dir="auto">
                              {translateMessage(r.error)}
                            </div>
                          )}
                          {r.sources.length === 0 && (
                            <p>
                              {" "}
                              {t(
                                "No source report has been recorded yet.",
                              )}{" "}
                            </p>
                          )}
                          {r.sources.map((s) => (
                            <div key={s.id} className="source-run">
                              <div>
                                <strong>{translateMessage(s.name)}</strong>
                                <Badge
                                  tone={s.status === "failed" ? "red" : "green"}
                                >
                                  {runLabels[s.status]}
                                </Badge>
                              </div>
                              <p>
                                {number(s.fetched)} {t("fetched ·")}{" "}
                                {number(s.added)} {t("new ·")}{" "}
                                {number(s.duplicates)} {t("duplicates ·")}{" "}
                                {number(s.filtered)} {t("filtered ·")}{" "}
                                {number(s.duration_ms)} ms
                              </p>
                              {s.error && (
                                <p className="text-red" dir="auto">
                                  {translateMessage(s.error)}
                                </p>
                              )}
                            </div>
                          ))}
                          <small>
                            {" "}
                            {t("Last heartbeat:")} {date(r.heartbeat)}
                          </small>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="panel usage-panel">
        <div className="panel-heading">
          <div>
            <h2> {t("DeepSeek usage log")} </h2>
            <p>
              {" "}
              {t(
                "Last 30 requests. Failed or interrupted requests remain charged against the budget until usage is confirmed.",
              )}{" "}
            </p>
          </div>
          <Sparkles size={20} />
        </div>
        {data.usage.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th> {t("Time")} </th>
                  <th> {t("Status")} </th>
                  <th> {t("Input")} </th>
                  <th> {t("Output")} </th>
                  <th> {t("Used / reserved")} </th>
                  <th> {t("Details")} </th>
                </tr>
              </thead>
              <tbody>
                {data.usage.map((u, i) => (
                  <tr key={i}>
                    <td>{date(u.created_at)}</td>
                    <td>{runLabels[u.status] || u.status}</td>
                    <td>{number(u.prompt_tokens)}</td>
                    <td>{number(u.completion_tokens)}</td>
                    <td>{number(u.reserved)}</td>
                    <td dir="auto">{translateMessage(u.error) || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="quiet-empty">
            {" "}
            {t("No requests have been sent to DeepSeek yet.")}{" "}
          </p>
        )}
      </section>
    </>
  );
}
const countries = [
  "Germany",
  "Canada",
  "United States",
  "United Kingdom",
  "Netherlands",
  "France",
  "Australia",
  "United Arab Emirates",
  "Turkey",
  "Iran",
  "Sweden",
  "Norway",
  "Denmark",
  "Finland",
  "Switzerland",
  "Austria",
  "Belgium",
  "Ireland",
  "Spain",
  "Portugal",
  "Italy",
  "Poland",
  "Czech Republic",
  "Estonia",
  "Romania",
  "Greece",
  "Luxembourg",
  "New Zealand",
  "Singapore",
  "Japan",
  "South Korea",
  "India",
  "Qatar",
  "Saudi Arabia",
  "Oman",
  "Bahrain",
  "Kuwait",
  "Armenia",
  "Georgia",
  "Malaysia",
  "Brazil",
  "Mexico",
  "South Africa",
];
function TagsInput({ value, onChange, placeholder, label }) {
  const [draft, setDraft] = useState("");
  const listId = React.useId();
  function commit() {
    const tags = draft
      .split(/[,،\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (tags.length) onChange([...new Set([...value, ...tags])].slice(0, 30));
    setDraft("");
  }
  return (
    <div className="tags-input">
      <div>
        {value.map((v) => (
          <span className="tag" key={v}>
            <span dir="auto">{v}</span>
            <button
              type="button"
              aria-label={t("Remove {0}", v)}
              onClick={() => onChange(value.filter((x) => x !== v))}
            >
              <X size={12} />
            </button>
          </span>
        ))}
      </div>
      <input
        aria-label={label}
        list={label === t("Countries") ? listId : undefined}
        value={draft}
        placeholder={placeholder || t("Type and press Enter…")}
        maxLength={100}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (["Enter", ",", "،"].includes(e.key)) {
            e.preventDefault();
            commit();
          }
        }}
      />
      {label === t("Countries") && (
        <datalist id={listId}>
          {countries
            .filter((c) => !value.includes(c))
            .map((c) => (
              <option key={c} value={c} />
            ))}
        </datalist>
      )}
    </div>
  );
}
const locationTargetOptions = {
  madrid_onsite: "On-site in Madrid",
  madrid_hybrid: "Hybrid in Madrid",
  europe_remote: "Remote in Europe",
  worldwide_remote: "Remote worldwide",
};
const workModeOptions = {
  onsite: "On-site",
  hybrid: "Hybrid",
  remote: "Remote",
  unknown: "Not specified",
};
const employmentOptions = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  internship: "Internship",
  freelance: "Freelance",
  temporary: "Temporary",
  volunteer: "Volunteer",
  other: "Other reported types",
};
function MultiChoice({ label, allLabel, value = [], options, hint, onChange }) {
  return (
    <fieldset className="multi-choice">
      <legend>{label}</legend>
      <div className="choice-grid">
        <label className="choice-option">
          <input
            type="checkbox"
            checked={value.length === 0}
            onChange={() => onChange([])}
          />
          {allLabel}
        </label>
        {Object.entries(options).map(([key, text]) => (
          <label className="choice-option" key={key}>
            <input
              type="checkbox"
              checked={value.includes(key)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...value, key]
                    : value.filter((item) => item !== key),
                )
              }
            />
            {t(text)}
          </label>
        ))}
      </div>
      {hint && <small>{hint}</small>}
    </fieldset>
  );
}

function Settings({ reload, notify }) {
  const [settings, setSettings] = useState(null),
    [tab, setTab] = useState("preferences"),
    [saving, setSaving] = useState(false),
    [apiKey, setKey] = useState(""),
    [keyBusy, setKeyBusy] = useState(false),
    [passwords, setPasswords] = useState({
      currentPassword: "",
      newPassword: "",
    }),
    [dirty, setDirty] = useState(false);
  useEffect(() => {
    api("/settings")
      .then(setSettings)
      .catch((e) => notify(e.message, true));
  }, []);
  useEffect(() => {
    const handler = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  if (!settings)
    return (
      <div className="loading">
        <Loader2 className="spin" /> {t("Loading settings…")}{" "}
      </div>
    );
  const update = (key, value) => {
    setSettings((s) => ({
      ...s,
      [key]: value,
    }));
    setDirty(true);
  };
  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await api("/settings", {
        method: "PUT",
        body: {
          ...settings,
          webCustomQueries: (settings.webCustomQueries || [])
            .map((query) => query.trim())
            .filter(Boolean),
        },
      });
      setSettings(result);
      setDirty(false);
      reload();
      notify(t("Settings saved. Changes will apply to the next search."));
    } catch (e) {
      notify(e.message, true);
    } finally {
      setSaving(false);
    }
  }
  async function saveKey(e) {
    e.preventDefault();
    setKeyBusy(true);
    try {
      await api("/settings/key", {
        method: "PUT",
        body: {
          apiKey,
        },
      });
      setKey("");
      setSettings((s) => ({
        ...s,
        hasApiKey: true,
      }));
      reload();
      notify(t("API key saved with encryption"));
    } catch (e) {
      notify(e.message, true);
    } finally {
      setKeyBusy(false);
    }
  }
  async function removeKey() {
    setKeyBusy(true);
    try {
      await api("/settings/key", {
        method: "DELETE",
        body: {},
      });
      setSettings((s) => ({
        ...s,
        hasApiKey: false,
      }));
      reload();
      notify(t("API key deleted"));
    } catch (e) {
      notify(e.message, true);
    } finally {
      setKeyBusy(false);
    }
  }
  return (
    <div className="settings-layout">
      <nav className="settings-nav">
        {[
          {
            id: "web",
            get label() {
              return t("Live web discovery");
            },
            icon: Search,
          },
          {
            id: "preferences",
            get label() {
              return t("Job preferences");
            },
            icon: SlidersHorizontal,
          },
          {
            id: "schedule",
            get label() {
              return t("Search schedule");
            },
            icon: Clock3,
          },
          {
            id: "ai",
            get label() {
              return t("DeepSeek and budget");
            },
            icon: Sparkles,
          },
          {
            id: "security",
            get label() {
              return t("Account security");
            },
            icon: ShieldCheck,
          },
        ].map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? "active" : ""}
            onClick={() => setTab(t.id)}
          >
            <t.icon size={18} />
            {t.label}
            <ChevronLeft size={14} />
          </button>
        ))}
        <div className="settings-tip">
          <Zap size={22} />
          <h3> {t("Better matches, lower costs")} </h3>
          <p>
            {" "}
            {t(
              "Set your target titles and core skills so only relevant opportunities reach AI analysis.",
            )}{" "}
          </p>
        </div>
      </nav>
      <div className="settings-content">
        {tab !== "security" && (
          <form className="panel settings-panel" onSubmit={save}>
            {tab === "web" && (
              <WebSettings settings={settings} update={update} />
            )}
            {tab === "preferences" && (
              <>
                <div className="panel-heading">
                  <div>
                    <h2>
                      {" "}
                      {t("What does your ideal opportunity look like?")}{" "}
                    </h2>
                    <p>
                      {" "}
                      {t(
                        "Enter job titles and skills in the language used by the listings.",
                      )}{" "}
                    </p>
                  </div>
                  <SlidersHorizontal size={22} />
                </div>
                <Field
                  label={t("Target job titles")}
                  hint={t(
                    "Press Enter to add each item. Titles are matched as phrases.",
                  )}
                >
                  <TagsInput
                    label={t("Target job titles")}
                    value={settings.roles}
                    onChange={(v) => update("roles", v)}
                    placeholder={t("For example, Backend Developer")}
                  />
                </Field>
                <Field label={t("Target skills")}>
                  <TagsInput
                    label={t("Target skills")}
                    value={settings.skills}
                    onChange={(v) => update("skills", v)}
                    placeholder={t("For example, Node.js, TypeScript, Docker")}
                  />
                </Field>
                <Field label={t("Technology matching")}>
                  <select
                    value={settings.skillMatch}
                    onChange={(event) =>
                      update("skillMatch", event.target.value)
                    }
                  >
                    <option value="any">
                      {t("Require at least one selected technology")}
                    </option>
                    <option value="all">
                      {t("Require all selected technologies")}
                    </option>
                    <option value="score">
                      {t("Use technologies for scoring only")}
                    </option>
                  </select>
                </Field>
                <MultiChoice
                  label={t("Location targets")}
                  allLabel={t("Use custom location filters")}
                  value={settings.searchTargets || []}
                  options={locationTargetOptions}
                  hint={t(
                    "Match any selected location target. Remote country restrictions still apply; check the original listing before applying.",
                  )}
                  onChange={(value) => update("searchTargets", value)}
                />
                <p className="field-note">
                  {t(
                    "Custom country and city filters are used only when no location target is selected.",
                  )}
                </p>
                <fieldset
                  className="location-custom-fields"
                  disabled={Boolean(settings.searchTargets?.length)}
                >
                  <div className="form-grid">
                    <Field
                      label={t("Countries")}
                      hint={t(
                        "Leave empty for no restriction. Use English names such as Germany or Canada.",
                      )}
                    >
                      <TagsInput
                        label={t("Countries")}
                        value={settings.countries}
                        onChange={(v) => update("countries", v)}
                        placeholder={t("Enter a country…")}
                      />
                    </Field>
                    <Field
                      label={t("Cities")}
                      hint={t(
                        "Leave empty for all cities. For example, Berlin or Toronto.",
                      )}
                    >
                      <TagsInput
                        label={t("Cities")}
                        value={settings.cities}
                        onChange={(v) => update("cities", v)}
                        placeholder={t("Enter a city…")}
                      />
                    </Field>
                  </div>
                </fieldset>
                <div className="notice">
                  <MapPin size={18} />
                  <span>
                    {" "}
                    {t(
                      "Country or city filters exclude jobs without a known location. Check the listing to confirm whether you can work from your country.",
                    )}{" "}
                  </span>
                </div>
                <MultiChoice
                  label={t("Work modes")}
                  allLabel={t("All work modes")}
                  value={
                    settings.remoteOnly ? ["remote"] : settings.workModes || []
                  }
                  options={workModeOptions}
                  hint={t(
                    "Select work modes reported by the source. Unknown modes are included when no restriction is selected.",
                  )}
                  onChange={(value) => {
                    update("workModes", value);
                    update("remoteOnly", false);
                  }}
                />
                <Field
                  label={t("Excluded keywords")}
                  hint={t(
                    "Jobs containing any of these phrases will be excluded.",
                  )}
                >
                  <TagsInput
                    label={t("Excluded keywords")}
                    value={settings.excluded}
                    onChange={(v) => update("excluded", v)}
                    placeholder={t("For example, unpaid or internship")}
                  />
                </Field>
                <div className="form-grid">
                  <MultiChoice
                    label={t("Employment types")}
                    allLabel={t("All types")}
                    value={
                      settings.employmentTypes?.length
                        ? settings.employmentTypes
                        : {
                            full: ["full_time"],
                            part: ["part_time"],
                            contract: ["contract"],
                            intern: ["internship"],
                          }[settings.employment] || []
                    }
                    options={employmentOptions}
                    hint={t(
                      "Choose any combination. Leave all selected to include every type.",
                    )}
                    onChange={(value) => {
                      update("employmentTypes", value);
                      update("employment", "");
                    }}
                  />
                  <Field
                    label={t("Maximum listing age · days")}
                    hint={t("For sources that provide a publication date")}
                  >
                    <input
                      type="number"
                      min="1"
                      max="365"
                      required
                      value={settings.maxAgeDays}
                      onChange={(e) =>
                        update("maxAgeDays", Number(e.target.value))
                      }
                    />
                  </Field>
                </div>
                <Field
                  label={t(
                    "Minimum score to save a job: {0}%",
                    number(settings.minScore),
                  )}
                  hint={t(
                    "The initial score is based on matching titles and skills.",
                  )}
                >
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={settings.minScore}
                    onChange={(e) => update("minScore", Number(e.target.value))}
                  />
                </Field>
                <Field
                  label={t("Your expertise and background")}
                  hint={t(
                    "Optional. Sent to DeepSeek when AI analysis is enabled. Up to 4,000 characters.",
                  )}
                >
                  <textarea
                    rows={5}
                    maxLength={4000}
                    placeholder={t(
                      "Experience level, specialties, target roles and visa sponsorship needs…",
                    )}
                    value={settings.profile}
                    onChange={(e) => update("profile", e.target.value)}
                  />
                </Field>
              </>
            )}
            {tab === "schedule" && (
              <>
                <div className="panel-heading">
                  <div>
                    <h2> {t("A radar that stays on schedule")} </h2>
                    <p>
                      {" "}
                      {t(
                        "The schedule is stored on the server. Your dashboard does not need to stay open.",
                      )}{" "}
                    </p>
                  </div>
                  <Clock3 size={22} />
                </div>
                <Toggle
                  label={t("Automatic search")}
                  text={t("Enable searches at your chosen interval.")}
                  checked={settings.scheduleEnabled}
                  onChange={(v) => update("scheduleEnabled", v)}
                />
                <Field
                  label={t("Run interval · hours")}
                  hint={t("Between 1 and 168 hours. Default: 4 hours.")}
                >
                  <input
                    type="number"
                    required
                    min="1"
                    max="168"
                    step="0.5"
                    value={settings.intervalHours}
                    onChange={(e) =>
                      update("intervalHours", Number(e.target.value))
                    }
                  />
                </Field>
                <div className="schedule-explainer">
                  <div>
                    <Clock3 size={24} />
                  </div>
                  <h3>
                    {" "}
                    {t("Every")} {number(settings.intervalHours)}{" "}
                    {t("hours, a fresh look")}{" "}
                  </h3>
                  <p>
                    {" "}
                    {t(
                      "Searches never overlap. The interval starts when a run ends. After downtime, a missed run starts as soon as possible.",
                    )}{" "}
                  </p>
                </div>
                <div className="notice">
                  <ShieldCheck size={18} />
                  <span>
                    {" "}
                    {t(
                      "Save your settings to recalculate the next run. The minimum interval is one hour to avoid overloading sources.",
                    )}{" "}
                  </span>
                </div>
              </>
            )}
            {tab === "ai" && (
              <>
                <div className="panel-heading">
                  <div>
                    <h2> {t("Focused analysis, controlled costs")} </h2>
                    <p>
                      {" "}
                      {t(
                        "Discover jobs on the web; analyze selected opportunities with DeepSeek.",
                      )}{" "}
                    </p>
                  </div>
                  <Sparkles size={22} />
                </div>
                <Toggle
                  label={t("Enable AI analysis")}
                  text={
                    settings.hasApiKey
                      ? t("Your API key is saved.")
                      : t("Add your API key below first.")
                  }
                  checked={settings.aiEnabled}
                  onChange={(v) => update("aiEnabled", v)}
                />
                <Field
                  label={t("DeepSeek model name")}
                  hint={t(
                    "Enter a model available to your account. The default is deepseek-flash.",
                  )}
                >
                  <input
                    required
                    dir="ltr"
                    maxLength={80}
                    pattern="[a-zA-Z0-9._\-]+"
                    value={settings.aiModel}
                    onChange={(e) => update("aiModel", e.target.value)}
                  />
                </Field>
                <div className="form-grid">
                  <Field
                    label={t("Daily token budget")}
                    hint={t(
                      "Input and output tokens. The budget resets on the UTC day boundary.",
                    )}
                  >
                    <input
                      type="number"
                      required
                      min="1000"
                      max="1000000"
                      value={settings.dailyTokenBudget}
                      onChange={(e) =>
                        update("dailyTokenBudget", Number(e.target.value))
                      }
                    />
                  </Field>
                  <Field label={t("Maximum analyses per run")}>
                    <input
                      type="number"
                      required
                      min="1"
                      max="100"
                      value={settings.maxAiPerRun}
                      onChange={(e) =>
                        update("maxAiPerRun", Number(e.target.value))
                      }
                    />
                  </Field>
                  <Field label={t("Minimum initial score for analysis")}>
                    <input
                      type="number"
                      required
                      min="0"
                      max="100"
                      value={settings.aiMinScore}
                      onChange={(e) =>
                        update("aiMinScore", Number(e.target.value))
                      }
                    />
                  </Field>
                  <Field
                    label={t("Maximum description characters sent")}
                    hint={t("Shorter text uses fewer tokens")}
                  >
                    <input
                      type="number"
                      required
                      min="300"
                      max="5000"
                      value={settings.descriptionChars}
                      onChange={(e) =>
                        update("descriptionChars", Number(e.target.value))
                      }
                    />
                  </Field>
                </div>
                <div className="notice">
                  <ShieldCheck size={20} />
                  <span>
                    {" "}
                    {t(
                      "Model tokens are used only for optional ranking. Live web discovery has its own request budget. Neither paid search requests nor paid ranking requests are retried automatically.",
                    )}{" "}
                  </span>
                </div>
              </>
            )}
            <div className="form-footer sticky-save">
              <span className={dirty ? "unsaved" : "muted"}>
                {dirty
                  ? t("You have unsaved changes")
                  : t("Your settings are saved")}
              </span>
              <button className="button primary" disabled={saving}>
                {saving ? (
                  <Loader2 size={16} className="spin" />
                ) : (
                  <Check size={17} />
                )}{" "}
                {t("Save settings")}{" "}
              </button>
            </div>
          </form>
        )}
        {tab === "ai" && (
          <section className="panel settings-panel">
            <div className="panel-heading">
              <div>
                <h2> {t("DeepSeek API key")} </h2>
                <p>
                  {" "}
                  {t(
                    "Your key is stored only on the server and is never sent back to the browser.",
                  )}{" "}
                </p>
              </div>
              <Badge tone={settings.hasApiKey ? "green" : "gray"}>
                {settings.hasApiKey ? t("Key saved") : t("No key added")}
              </Badge>
            </div>
            <form onSubmit={saveKey}>
              <Field
                label={settings.hasApiKey ? t("Replace API key") : t("API key")}
              >
                <input
                  required
                  type="password"
                  dir="ltr"
                  minLength={10}
                  maxLength={300}
                  placeholder="sk-…"
                  autoComplete="off"
                  value={apiKey}
                  onChange={(e) => setKey(e.target.value)}
                />
              </Field>
              <div className="form-footer">
                <button disabled={keyBusy} className="button secondary">
                  {keyBusy ? (
                    <Loader2 className="spin" size={16} />
                  ) : (
                    <ShieldCheck size={16} />
                  )}{" "}
                  {t("Save key securely")}{" "}
                </button>
                {settings.hasApiKey && (
                  <button
                    className="button ghost text-red"
                    disabled={keyBusy}
                    type="button"
                    onClick={removeKey}
                  >
                    {" "}
                    {t("Delete key")}{" "}
                  </button>
                )}
              </div>
            </form>
          </section>
        )}
        {tab === "security" && (
          <section className="panel settings-panel">
            <div className="panel-heading">
              <div>
                <h2> {t("Change password")} </h2>
                <p>
                  {" "}
                  {t(
                    "Changing your password invalidates previous sessions.",
                  )}{" "}
                </p>
              </div>
              <ShieldCheck size={22} />
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSaving(true);
                try {
                  await api("/auth/password", {
                    method: "POST",
                    body: passwords,
                  });
                  setPasswords({
                    currentPassword: "",
                    newPassword: "",
                  });
                  notify(t("Password changed"));
                } catch (e) {
                  notify(e.message, true);
                } finally {
                  setSaving(false);
                }
              }}
            >
              <Field label={t("Current password")}>
                <input
                  required
                  type="password"
                  dir="ltr"
                  maxLength={200}
                  autoComplete="current-password"
                  value={passwords.currentPassword}
                  onChange={(e) =>
                    setPasswords({
                      ...passwords,
                      currentPassword: e.target.value,
                    })
                  }
                />
              </Field>
              <Field
                label={t("New password")}
                hint={t("At least 12 characters")}
              >
                <input
                  required
                  minLength={12}
                  maxLength={200}
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={passwords.newPassword}
                  onChange={(e) =>
                    setPasswords({
                      ...passwords,
                      newPassword: e.target.value,
                    })
                  }
                />
              </Field>
              <button className="button primary" disabled={saving}>
                {" "}
                {t("Save new password")}{" "}
              </button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
