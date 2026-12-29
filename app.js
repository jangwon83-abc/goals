const $ = (s) => document.querySelector(s),
  sheet = $("#sheet"),
  next = new Date().getFullYear() + 1;
let key = null,
  year = next,
  friends = false,
  members = [],
  me,
  timer,
  busy = false,
  seq = 0,
  rooms = [],
  user,
  client;
const base = location.origin + location.pathname;
const pending = "moyeo:invite:" + location.pathname;
let invite =
  new URLSearchParams(location.hash.slice(1)).get("invite") ||
  sessionStorage.getItem(pending);
function clearInvite() {
  invite = null;
  sessionStorage.removeItem(pending);
}
const sessionName = "moyeo-v2:" + location.pathname;
let session = localStorage.getItem(sessionName);
function forget() {
  localStorage.removeItem(sessionName);
  session = null;
  user = null;
  key = null;
  members = [];
  me = null;
  rooms = [];
  friends = false;
  seq++;
  draw();
}
async function boot() {
  if (invite) {
    if (!/^[0-9a-f-]{36}$/i.test(invite)) clearInvite();
    else sessionStorage.setItem(pending, invite);
    if (location.hash.startsWith("#invite="))
      history.replaceState(null, "", base);
  }
  if (!window.MOYEO?.url || !MOYEO.publishableKey) throw Error();
  client = window.supabase.createClient(MOYEO.url, MOYEO.publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  if (!session) return login(invite ? "register" : "login");
  await resume();
}
async function resume() {
  await api("read");
  if (invite) join();
}
function codePanel(code) {
  modal(
    "복구 코드를 보관하세요",
    `<p>비밀번호를 잊었을 때 필요합니다. 비밀번호 관리자에 저장하고 다른 사람에게 보내지 마세요.</p><input readonly aria-label="복구 코드" value="${esc(code)}"><button type="button" class="soft" data-a="copycode">코드 복사</button><p>이 창을 닫으면 다시 볼 수 없어요. 내 계정에서 새 코드를 발급할 수 있습니다.</p>`,
    "보관했어요",
    () => {
      sheet.close();
      sheet.innerHTML = "";
    },
  );
}
function login(mode = "login") {
  const reg = mode === "register",
    reset = mode === "reset";
  if (reg && !invite) return toast("친구에게 받은 초대 링크를 열어 주세요.");
  const link = (a, v) =>
    `<button type="button" data-a="${a}" class="green">${v}</button>`;
  modal(
    reg ? "초대받은 그룹에 가입" : reset ? "비밀번호 재설정" : "모여 로그인",
    `<p class="muted">${reg ? "로그인 이름은 처음에 친구들에게도 표시돼요." : reset ? "가입할 때 받은 복구 코드를 입력하세요." : "개인 기기에서만 로그인하세요. 로그인이 자동으로 유지됩니다."}</p>` +
      field(
        "이름 또는 닉네임",
        "login",
        "",
        'autocomplete="username" maxlength="12" placeholder="한글, 영문, 숫자, 밑줄"',
      ) +
      (reset
        ? field(
            "복구 코드",
            "recovery",
            "",
            'autocomplete="off" maxlength="40"',
          )
        : "") +
      field(
        reset ? "새 비밀번호" : "비밀번호",
        "password",
        "",
        'type="password" minlength="8" maxlength="72" placeholder="8자 이상" autocomplete="' +
          (reg || reset ? "new" : "current") +
          '-password"',
      ) +
      (reg || reset
        ? field(
            "비밀번호 확인",
            "again",
            "",
            'type="password" autocomplete="new-password"',
          )
        : "") +
      `<div class="row" style="justify-content:space-between;flex-wrap:wrap">${reg || reset ? link("login", "로그인으로 돌아가기") : (invite ? link("register", "초대 가입") : "<small>가입은 초대 링크로 가능해요.</small>") + link("reset", "비밀번호 찾기")}</div>`,
    reg ? "가입하고 시작하기" : reset ? "비밀번호 바꾸기" : "로그인",
    async (d) => {
      d.login = d.login.trim().normalize("NFC");
      if (!/^[가-힣A-Za-z0-9_]{1,12}$/.test(d.login))
        return toast("이름은 한글·영문·숫자·밑줄로 입력하세요.");
      if (
        new TextEncoder().encode(d.password).length > 72 ||
        [...d.password].length < 8
      )
        return toast("비밀번호는 8자 이상, 72바이트 이하로 입력하세요.");
      if (d.again !== undefined && d.again !== d.password)
        return toast("비밀번호가 서로 달라요.");
      delete d.again;
      if (reg) d.invite = invite;
      if (reset) d.recovery = d.recovery.trim().toLowerCase();
      const data = await rpc(mode, d);
      if (data.failure)
        return toast(
          {
            duplicate: "이미 사용 중인 이름입니다.",
            invite: "초대가 만료됐어요. 새 링크를 요청하세요.",
            limit: "잠시 후 다시 시도하세요. 최대 10분 소요됩니다.",
          }[data.failure] || "이름 또는 인증 정보를 확인하세요.",
        );
      session = data.session;
      localStorage.setItem(sessionName, session);
      if (reg) clearInvite();
      sheet.close();
      sheet.innerHTML = "";
      if (data.recovery) {
        codePanel(data.recovery);
        await api("read");
      } else await resume();
    },
  );
}
window.addEventListener("storage", (e) => {
  if (e.key === sessionName || e.key === null) location.reload();
});

const icons = ["🏃", "📚", "💰", "🏋️", "✈️", "🎯", "💬", "📜"],
  colors = [
    "#00b47c",
    "#8970ec",
    "#ffa531",
    "#5196eb",
    "#ef788c",
    "#18afbc",
    "#4275d4",
    "#b37822",
  ];
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const fmt = (n) => n.toLocaleString("ko-KR", { maximumFractionDigits: 6 }),
  total = (g) => g.records.reduce((a, r) => a + r.value, 0),
  rate = (g) =>
    once(g)
      ? g.completed
        ? 100
        : 0
      : Math.min(100, Math.floor((total(g) * 100) / g.target + 1e-9));
function once(g) {
  return g?.cadence === "once";
}
const goals = (m) => m?.goals.filter((g) => g.year === year) || [];
const sample = [
  ["러닝 500km 달리기", 500, "km", 210],
  ["책 30권 읽기", 30, "권", 18],
  ["여행 자금 모으기", 300, "만원", 75],
].map(([title, target, unit, value], icon) => ({
  title,
  target,
  unit,
  icon,
  records: [{ value }],
  year: next,
  id: String(icon),
}));
$("#year").innerHTML = Array.from(
  { length: Math.max(3, next - 2024) },
  (_, i) => next + 1 - i,
)
  .map(
    (y) =>
      `<option value="${y}" ${y === year ? "selected" : ""}>${y}년</option>`,
  )
  .join("");
$("#year").onchange = (e) => {
  expandedFriends.clear();
  year = +e.target.value;
  draw();
};
function toast(msg) {
  let t = $("#toast");
  if (sheet.open) sheet.append(t);
  else document.body.append(t);
  t.hidden = false;
  t.textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => (t.hidden = true), 3000);
}
const expandedFriends = new Set();
function friendRow(m, index) {
  const items = goals(m);
  const open = expandedFriends.has(index) && items.length > 0;
  const titles = items.map((g) => esc(g.title)).join(" · ");
  return `<section class="friendRow">
 <div class="friendLine"><b>${esc(m.name)}</b><span>${titles || "등록한 목표가 없어요."}</span>
 ${items.length ? `<button type="button" class="friendToggle" data-a="progress" data-id="${index}" aria-expanded="${open}" aria-controls="friend-${index}">Progress ${open ? "접기" : "확인"}<i aria-hidden="true"></i></button>` : ""}</div>
 <div id="friend-${index}" class="friendGoals" ${open ? "" : "hidden"}>${open ? items.map((g) => card(g, false)).join("") : ""}</div></section>`;
}
function draw() {
  me = members.find((m) => m.me);
  const demo = !user && year === next,
    gs = demo ? sample : goals(me),
    others = members.filter((m) => !m.me);
  $("#profile").textContent = Array.from(me?.name || "")[0] || "나";
  $("#hero").innerHTML =
    gs.length && gs.every(once)
      ? `<span>${year}년 나의 목표</span><b>${gs.filter((g) => g.completed).length}개 달성</b><small>전체 목표 ${gs.length}개</small>`
      : `<span>${year}년 나의 달성률</span><b>${Math.round(gs.reduce((a, g) => a + rate(g), 0) / (gs.length || 1))}%</b><small>목표 ${gs.length}개 &nbsp;·&nbsp; ${gs.filter((g) => rate(g) === 100).length}개 달성</small>`;
  document
    .querySelectorAll("nav button")
    .forEach((b, i) => b.classList.toggle("on", i === +friends));
  $("#list").innerHTML = friends
    ? `<div class="row"><h2>함께하는 친구 <em>${others.length}</em></h2><button class="push green" data-a="invite">＋ 친구 초대</button></div>` +
      (others.map(friendRow).join("") ||
        '<p class="muted">초대 링크를 보내고 서로의 목표를 응원해 보세요.</p>')
    : `<div class="row"><h2>${demo ? "예시 목표" : "전체 목표"} <em>${gs.length}</em></h2><span class="push"></span>${me && gs.length > 1 ? '<button class="orderBtn" data-a="order">↕ 순서 변경</button>' : ""}<button class="green" data-a="add">＋ 목표 추가</button></div>` +
      (gs.map((g) => card(g, true)).join("") ||
        '<p class="muted">올해 이루고 싶은 목표를 추가해 보세요.</p>');
  const trackable = gs.some((x) => !once(x));
  $("#foot").innerHTML =
    `<button class="primary" data-a="${friends ? "invite" : !me ? "start" : trackable ? "choose" : "add"}">${friends ? "친구 초대하기" : !me ? (invite ? "그룹 참여하기" : "이름으로 로그인") : trackable ? "＋ 실적 기록하기" : gs.length ? "＋ 목표 추가" : "＋ 첫 목표 추가하기"}</button>`;
}
function localDate() {
  const d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
function dayShift(iso, n) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function period(date, mode, offset = 0) {
  if (mode === "week") {
    const monday = dayShift(
      date,
      7 * offset - ((new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7),
    );
    return [monday, dayShift(monday, 7)];
  }
  const first = new Date(date.slice(0, 7) + "-01T00:00:00Z");
  first.setUTCMonth(first.getUTCMonth() + offset);
  const start = first.toISOString().slice(0, 10);
  first.setUTCMonth(first.getUTCMonth() + 1);
  return [start, first.toISOString().slice(0, 10)];
}
function anchorFor(g) {
  const today = localDate();
  if (today.startsWith(g.year + "-")) return today;
  return (
    g.records
      .map((r) => r.date)
      .sort()
      .pop() || g.year + "-01-01"
  );
}
function amounts(g, [from, to]) {
  const records = g.records.filter((r) => r.date >= from && r.date < to);
  return { records, sum: total({ records }) };
}
const cycles = { year: 1, week: 52, month: 12 };
const annual = (n, mode) => Number((n * cycles[mode]).toFixed(6));
const portion = (g, mode) => g.target / cycles[mode];
const quantity = (n) =>
  n > 0 && n < 0.01
    ? fmt(n) || "0"
    : n.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
function percent(sum, target) {
  const n = (sum * 100) / target;
  return (
    (n > 0 && n < 0.1
      ? "<0.1"
      : n < 100 && n >= 99.95
        ? "99.9"
        : fmt(Math.round(n * 10) / 10)) + "%"
  );
}
function basis(g) {
  const unit = esc(g.unit);
  return `연간 ${fmt(g.target)}${unit} · 주 ${quantity(portion(g, "week"))}${unit} · 월 ${quantity(portion(g, "month"))}${unit}`;
}
function targetFields(g) {
  const mode = g?.cadence || "year";
  return (
    `<div class="goalMode" role="radiogroup" aria-label="목표 기준">${Object.entries(
      { year: "연간 총량", week: "매주", month: "매월", once: "달성" },
    )
      .map(
        ([v, label]) =>
          `<label><input type="radio" name="cadence" value="${v}" ${v === mode ? "checked" : ""}><span>${label}</span></label>`,
      )
      .join(
        "",
      )}</div><div id="onceHelp" class="basis" hidden>목표를 이루면 달성하기를 한 번 눌러 주세요. 횟수는 기록하지 않아요.</div><div id="quantityFields">` +
    field(
      '<span id="targetLabel">목표량</span>',
      "target",
      g ? (once(g) ? g.target : Number(portion(g, mode).toFixed(6))) : "",
      num,
    ) +
    '<div id="preview" aria-live="polite"></div>'
  );
}
function bindPreview() {
  const form = sheet.querySelector("form");
  const update = () => {
    const mode = form.elements.cadence.value;
    const input = form.elements.target;
    const single = mode === "once";
    $("#quantityFields").hidden = single;
    $("#onceHelp").hidden = !single;
    for (const el of [input, form.elements.unit]) {
      el.disabled = single;
      el.required = !single;
    }
    if (single) return;
    input.max = Math.floor((1e9 / cycles[mode]) * 1e6) / 1e6;
    $("#targetLabel").textContent = {
      year: year + "년 전체 목표량",
      week: "일주일 목표량",
      month: "한 달 목표량",
    }[mode];
    const target = annual(+input.value, mode);
    $("#preview").innerHTML =
      (target > 0
        ? basis({ target, unit: form.elements.unit.value }) + "<br>"
        : "") + "1년을 52주, 12개월로 나눠 계산해요.";
  };
  form.addEventListener("input", update);
  update();
}
function summary(g) {
  if (!user) return "";
  const day = anchorFor(g),
    current = localDate() === day;
  const cell = (mode, label) => {
    const sum = amounts(g, period(day, mode)).sum,
      goal = portion(g, mode);
    return `<section>${label} <em>${percent(sum, goal)}</em><b>${fmt(sum)} / ${quantity(goal)}${esc(g.unit)}</b></section>`;
  };
  return `<div class="overview">${cell("week", current ? "이번 주" : "주간")}${cell("month", current ? "이번 달" : "월간")}</div>${current ? "" : `<small>${day.slice(5).replace("-", "/")} 기준</small>`}`;
}
function meter(g, mode, sum) {
  const target = portion(g, mode);
  return `<div class="meter"><span><strong>${fmt(sum)}${esc(g.unit)}</strong> / ${quantity(target)}${esc(g.unit)}</span><em>${percent(sum, target)}</em></div><div class="bar"><div style="width:${Math.min(100, (sum / target) * 100)}%;background:${colors[g.icon]}"></div></div>`;
}
function showPeriod(g, own, mode, day) {
  const panel = $("#progress");
  const tabs = [
    ["all", "전체"],
    ["week", "주간"],
    ["month", "월간"],
  ];
  const btn = (action, label, extra = "") =>
    `<button type="button" data-period="${action}" ${extra}>${label}</button>`;
  let html =
    '<div class="segments">' +
    tabs
      .map(([v, label]) => btn(v, label, 'aria-pressed="' + (mode === v) + '"'))
      .join("") +
    "</div>";
  let records = g.records;
  if (mode !== "all") {
    const [from, to] = period(day, mode);
    const min = g.year + "-01-01",
      max = g.year + 1 + "-01-01";
    const left = from < min ? min : from,
      right = to > max ? max : to;
    const dateLabel = (d) => d.slice(5).replace("-", ".");
    const month = mode === "month";
    const label = month
      ? from.slice(0, 4) + "년 " + Number(from.slice(5, 7)) + "월"
      : g.year +
        "년 " +
        dateLabel(left) +
        " – " +
        dateLabel(dayShift(right, -1));
    const now = amounts(g, [left, right]);
    records = now.records;
    const prev = amounts(g, period(day, mode, -1));
    const change = now.sum - prev.sum,
      unit = esc(g.unit);
    const compare =
      from <= min
        ? "올해 첫 " + (month ? "달" : "주")
        : (month ? "전월" : "전주") +
          " 합계 대비 " +
          (change > 0 ? "+" : "") +
          fmt(change) +
          unit;
    html += `<div class="range">${btn("prev", "‹", 'aria-label="이전 기간" ' + (from <= min ? "disabled" : ""))}<b>${label}</b>${btn("next", "›", 'aria-label="다음 기간" ' + (to >= max ? "disabled" : ""))}</div>
 <div class="chart">${meter(g, mode, now.sum)}<small>${compare}</small>`;
    const buckets = [];
    for (let start = left; start < right;) {
      const next = month ? period(start, "week")[1] : dayShift(start, 1);
      const end = next > right ? right : next;
      const desc = month
        ? Number(start.slice(-2)) +
          (end === dayShift(start, 1)
            ? ""
            : "–" + Number(dayShift(end, -1).slice(-2))) +
          "일"
        : "일월화수목금토"[new Date(start + "T00:00:00Z").getUTCDay()];
      buckets.push({ label: desc, value: amounts(g, [start, end]).sum });
      start = end;
    }
    const peak = Math.max(...buckets.map((b) => b.value)) || 1;
    html +=
      '<div class="bars">' +
      buckets
        .map(
          (b) =>
            `<div><small>${fmt(b.value)}</small><i style="height:${Math.max(3, (b.value / peak) * 64)}px;background:${b.value ? colors[g.icon] : "#dae2e6"}"></i><small>${b.label}</small></div>`,
        )
        .join("") +
      "</div></div>";
  }
  html += "<h3>기록 내역 · " + records.length + "건</h3>";
  panel.innerHTML =
    html +
    ([...records]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(
        (r) =>
          `<div class="entry"><div class="row record"><small>${esc(r.date)}</small><b class="push">${fmt(r.value)}${esc(g.unit)}</b>${own ? `<button type="button" data-a="undo" data-id="${g.id}" data-rid="${r.id}">삭제</button>` : ""}</div>${r.note ? `<p class="note">${esc(r.note)}</p>` : ""}</div>`,
      )
      .join("") || '<p class="muted">이 기간에 기록이 없어요.</p>');
  panel.onclick = (e) => {
    const action = e.target.closest("[data-period]")?.dataset.period;
    if (!action) return;
    if (action === "next" || action === "prev") {
      const [from, to] = period(day, mode);
      showPeriod(g, own, mode, action === "next" ? to : dayShift(from, -1));
    } else showPeriod(g, own, action, action === mode ? anchorFor(g) : day);
  };
}

function statusButton(g, own) {
  if (!own) return g.completed ? "<em>✓ 달성</em>" : "<small>미달성</small>";
  return `<button type="button" class="soft" data-a="complete" data-id="${g.id}" aria-pressed="${g.completed}">${g.completed ? "✓ 달성 완료" : "달성하기"}</button>`;
}
function card(g, own) {
  if (once(g))
    return `<article class="card row" data-a="detail" data-id="${g.id}"><span class="tile" style="background:${colors[g.icon]}19">${icons[g.icon]}</span><button class="title" data-a="detail" data-id="${g.id}">${esc(g.title)}</button>${statusButton(g, own)}</article>`;
  const c = colors[g.icon],
    p = rate(g);
  return `<article class="card" data-a="detail" data-id="${g.id}"><div class="row"><span class="tile" style="background:${c}19">${icons[g.icon]}</span><button class="title" data-a="detail" data-id="${g.id}">${esc(g.title)}</button>${own ? `<button class="log" data-a="log" data-id="${g.id}">＋ 기록</button>` : ""}</div><div class="bar"><div style="width:${p}%;background:${c}"></div></div><div class="row"><b>${fmt(total(g))}${esc(g.unit)}</b><small>/ ${fmt(g.target)}${esc(g.unit)}</small><span class="push pct" style="color:${c}">${p}%</span></div>${summary(g)}</article>`;
}

async function rpc(op, p) {
  const { data, error } = await client.rpc("moyeo_v2", {
    op,
    p: { ...p, session },
  });
  if (error) throw error;
  if (data.failure === "expired") {
    forget();
    login();
    throw Error("expired");
  }
  return data;
}
async function api(action, data = {}) {
  const n = ++seq;
  const d = await rpc(action, { key, ...data });
  if (n !== seq) return;
  if (!me && d.members.length) {
    const years = d.members.flatMap((m) => m.goals.map((g) => g.year));
    if (!years.includes(next) && years.includes(next - 1)) {
      year = next - 1;
      $("#year").value = year;
    }
  }
  user = { id: d.id, login: d.login };
  members = d.members;
  rooms = d.rooms || [];
  if (key !== d.key) expandedFriends.clear();
  key = d.key;

  draw();
}
function modal(title, body, submit, callback) {
  document.body.append($("#toast"));
  sheet.innerHTML = `<div class="row"><h2>${esc(title)}</h2><button class="push" aria-label="닫기" data-a="close" style="font-size:24px">×</button></div><form>${body}${submit ? `<button class="primary">${submit}</button>` : ""}</form>`;
  sheet.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const d = Object.fromEntries(new FormData(e.target));
    if (
      Array.from(e.target.elements).some(
        (el) => el.required && !el.value.trim(),
      )
    )
      return toast("빈칸을 채워 주세요.");
    busy = true;
    try {
      await callback(d);
    } catch {
      toast("저장하지 못했어요. 입력값과 연결을 확인해 주세요.");
    } finally {
      busy = false;
    }
  };
  sheet.showModal();
}
const field = (label, k, v = "", attr = "") =>
  `<label>${label}<input name="${k}" required value="${esc(v)}" ${attr}></label>`;
const num =
  'type="number" min="0.000001" max="1000000000" step="0.000001" inputmode="decimal"';
function join(after) {
  modal(
    me && !invite
      ? "내 프로필"
      : invite
        ? "친구들과 함께하기"
        : "나의 목표 시작하기",
    field(
      "닉네임",
      "name",
      me?.name || "",
      'maxlength="12" placeholder="예: 민지"',
    ) +
      '<p class="muted">그룹 멤버에게 닉네임, 목표, 실적이 공개돼요. 닉네임을 변경해도 로그인 이름은 그대로예요.</p>',
    me && !invite ? "저장하기" : invite ? "참여하기" : "시작하기",
    async (d) => {
      if (invite) d.invite = invite;
      try {
        await api("join", d);
      } catch (e) {
        if (invite) return toast("초대가 만료됐거나 연결할 수 없어요.");
        throw e;
      }
      clearInvite();
      sheet.close();
      if (after) act(after);
    },
  );
}
function editOrder() {
  const items = goals(me);
  const original = items.map((g) => g.id);
  let drag = null;
  modal(
    "목표 순서 변경",
    `<p class="orderHint">중요한 목표를 위로 올려 보세요.<br>왼쪽 손잡이를 끌거나 화살표를 누르세요.</p>
 <div id="orderList">${items.map((g) => `<div class="orderRow" data-goal="${g.id}"><span class="grip" aria-hidden="true">⠿</span><span class="orderName">${icons[g.icon]} ${esc(g.title)}</span><button type="button" aria-label="${esc(g.title)} 위로" data-step="-1">↑</button><button type="button" aria-label="${esc(g.title)} 아래로" data-step="1">↓</button></div>`).join("")}</div>`,
    "순서 저장",
    async () => {
      if (drag) return;
      const ids = [...list.children].map((row) => row.dataset.goal);
      if (ids.every((v, i) => v === original[i])) return sheet.close();
      try {
        await api("reorder", { year, ids });
      } catch (error) {
        if (error.message !== "stale goals") throw error;
        await api("read");
        sheet.close();
        return toast("목표 목록이 바뀌었어요. 다시 정렬해 주세요.");
      }
      sheet.close();
      toast("목표 순서를 저장했어요.");
    },
  );
  const list = $("#orderList");
  function sync() {
    for (const row of list.children) {
      row.querySelector('[data-step="-1"]').disabled =
        !row.previousElementSibling;
      row.querySelector('[data-step="1"]').disabled = !row.nextElementSibling;
    }
  }
  sync();
  list.onclick = (e) => {
    const b = e.target.closest("[data-step]");
    if (!b || drag || busy) return;
    const row = b.parentElement;
    if (b.dataset.step === "-1") row.previousElementSibling?.before(row);
    else row.nextElementSibling?.after(row);
    sync();
    row.scrollIntoView({ block: "nearest" });
    (b.disabled ? row.querySelector("button:enabled") : b)?.focus({
      preventScroll: true,
    });
  };
  list.onpointerdown = (e) => {
    if (!e.target.closest(".grip") || busy || drag || e.button !== 0) return;
    e.preventDefault();
    const row = e.target.closest(".orderRow");
    drag = {
      row,
      pointer: e.pointerId,
      offset: e.clientY - row.getBoundingClientRect().top,
      y: e.clientY,
      next: row.nextElementSibling,
    };
    list.setPointerCapture(e.pointerId);
    row.classList.add("moving");
    function follow() {
      if (!drag || drag.row !== row || !sheet.open) return;
      const bounds = list.getBoundingClientRect();
      if (drag.y < bounds.top + 26) list.scrollTop -= 7;
      else if (drag.y > bounds.bottom - 26) list.scrollTop += 7;
      const before = [...list.children].find((other) => {
        if (other === row) return false;
        const r = other.getBoundingClientRect();
        return drag.y < r.top + r.height / 2;
      });
      if ((before || null) !== row.nextElementSibling)
        list.insertBefore(row, before || null);
      row.style.transform = "";
      row.style.transform =
        "translateY(" +
        (drag.y - drag.offset - row.getBoundingClientRect().top) +
        "px)";
      requestAnimationFrame(follow);
    }
    follow();
  };
  list.onpointermove = (e) => {
    if (drag?.pointer === e.pointerId) drag.y = e.clientY;
  };
  list.onpointercancel =
    list.onlostpointercapture =
    list.onpointerup =
      (e) => {
        if (drag?.pointer !== e.pointerId) return;
        const { row, next } = drag;
        if (e.type === "pointercancel") list.insertBefore(row, next);
        row.style.transform = "";
        row.classList.remove("moving");
        drag = null;
        sync();
      };
}

async function act(a, id, rid) {
  if (a === "progress" && friends) {
    const index = Number(id),
      m = members.filter((x) => !x.me)[index];
    if (!m) return;
    const panel = document.getElementById("friend-" + index);
    const button = panel.previousElementSibling.querySelector("button");
    const open = panel.hidden;
    if (open) expandedFriends.add(index);
    else expandedFriends.delete(index);
    panel.innerHTML = open
      ? goals(m)
          .map((g) => card(g, false))
          .join("")
      : "";
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    button.firstChild.nodeValue = open ? "Progress 접기" : "Progress 확인";
    return;
  }
  if (a === "order" && me) return editOrder();
  const g = members.flatMap((m) => m.goals).find((g) => g.id === id),
    own = goals(me).includes(g);
  if (a === "close") {
    if (user) clearInvite();
    draw();
    return sheet.close();
  }
  if (["friends", "mine"].includes(a)) {
    if (!friends || a === "mine") expandedFriends.clear();
    friends = a === "friends";
    return draw();
  }
  if (a === "copycode") {
    const input = sheet.querySelector("input");
    input.select();
    await navigator.clipboard.writeText(input.value);
    return toast("복사했어요.");
  }
  if (["login", "register", "reset"].includes(a)) return login(a);
  if (!user) return login(invite ? "register" : "login");
  if (a === "renew") {
    if (confirm("기존 복구 코드를 무효화하고 새로 발급할까요?"))
      codePanel((await rpc("renew_code", {})).recovery);
    return;
  }
  if (a === "profile") {
    return modal(
      "내 계정",
      `<p>${esc(user.login)}</p>
 ${me ? '<button type="button" data-a="name" class="soft">닉네임 수정</button>' : ""}
 <button type="button" data-a="renew" class="soft">복구 코드 재발급</button><h3>내 그룹</h3>${rooms.map((r) => `<p><button type="button" data-a="switch" data-id="${r.id}">${key === r.id ? "✓ " : ""}${esc(r.name)}님의 그룹 · ${r.count}명</button></p>`).join("")}
 <button type="button" class="danger" data-a="logout">로그아웃</button>`,
    );
  }
  if (a === "logout") {
    clearInvite();
    try {
      await rpc("logout", {});
    } finally {
      forget();
      location.replace(base);
    }
  }
  if (a === "switch") {
    clearInvite();
    await api("read", { key: id });
    sheet.close();
    return;
  }
  if (a === "name") {
    clearInvite();
    return join();
  }

  if (!me && !(a === "detail" && g))
    return join(a === "invite" ? "invite" : "add");
  if (a === "invite") {
    const link = await rpc("invite", { key });
    const url = base + "#invite=" + link.invite;
    modal(
      "친구 초대",
      `<p>이 링크로 들어온 친구들과 목표와 기록을 공유해요. 신뢰하는 친구에게만 보내 주세요.</p><input readonly value="${esc(url)}"><p>만료일：${new Date(link.expires).toLocaleString("ko-KR")}</p>`,
      navigator.share ? "링크 공유하기" : "링크 복사하기",
      async () => {
        if (navigator.share)
          return navigator.share({ title: "모여", url }).catch(() => {});
        sheet.querySelector("input").select();
        try {
          await navigator.clipboard.writeText(url);
        } catch {
          if (!document.execCommand("copy"))
            return toast("선택된 링크를 복사해 주세요.");
        }
        sheet.close();
        toast("링크를 복사했어요.");
      },
    );
    return;
  }
  if (a === "add" || a === "edit") {
    modal(
      a === "add" ? "새 목표 추가" : "목표 수정",
      field(
        "목표 이름",
        "title",
        g?.title,
        'maxlength="36" placeholder="예: 매일 책 읽기"',
      ) +
        `<label>분야<select name="icon">${icons.map((v, i) => `<option value="${i}" ${g?.icon === i ? "selected" : ""}>${v} ${["달리기", "독서", "저축", "운동", "여행", "기타", "어학", "자격증"][i]}</option>`).join("")}</select></label>` +
        targetFields(g) +
        field(
          "단위",
          "unit",
          g?.unit,
          'maxlength="8" placeholder="예: km, 권, 만원"',
        ) +
        (g
          ? "<p>단위를 바꾸면 기존 기록에도 같은 단위가 표시됩니다.</p>"
          : "") +
        "</div>",
      "저장하기",
      async (d) => {
        await api("goal", {
          ...d,
          gid: id,
          year,
          icon: +d.icon,
          target: once(d) ? undefined : annual(+d.target, d.cadence),
        });
        sheet.close();
      },
    );
    bindPreview();
    return;
  }
  if (a === "choose")
    return modal(
      "어떤 목표를 기록할까요?",
      goals(me)
        .filter((x) => !once(x))
        .map(
          (x) =>
            `<p><button type="button" data-a="log" data-id="${x.id}">${icons[x.icon]} ${esc(x.title)}</button></p>`,
        )
        .join(""),
    );
  if (a === "today") {
    const date = sheet.querySelector("[name=date]");
    date.value = localDate();
    date.dispatchEvent(new Event("input"));
    return;
  }
  if (a === "complete" && own && once(g)) {
    if (
      busy ||
      !confirm(
        g.completed ? "달성을 취소할까요?" : g.title + " 목표를 달성했나요?",
      )
    )
      return;
    busy = true;
    try {
      await api("complete", { gid: id, done: !g.completed });
      sheet.close();
      toast(g.completed ? "달성을 취소했어요." : "목표 달성을 축하해요!");
    } finally {
      busy = false;
    }
    return;
  }
  if (a === "log") {
    const today = localDate();
    modal(
      "실적 기록",
      `<div class="log-form"><h3>${icons[g.icon]} ${esc(g.title)}</h3>` +
        field("이번에 달성한 양 (" + esc(g.unit) + ")", "value", "1", num) +
        `<label for="logDate">기록 날짜</label>
      <div class="row"><input id="logDate" type="date" name="date" required min="${g.year}-01-01" max="${g.year}-12-31" value="${today}"><button class="soft" type="button" data-a="today">오늘</button></div>
      <small id="yearNotice" hidden>${g.year}년 목표예요. 해당 연도의 날짜만 저장할 수 있어요.</small>
      
      <label>기록 내용 <small>선택</small><textarea name="note" rows="3" maxlength="500" placeholder="책 제목, 공부한 내용, 운동 종류 등을 남겨 보세요."></textarea></label>
      <div class="desc"><small>메모는 그룹 친구들에게 보여요.</small><small id="chars">0/500</small></div></div>`,
      "기록하기",
      async (d) => {
        await api("log", {
          gid: id,
          value: +d.value,
          date: d.date,

          note: d.note.trim(),
        });
        sheet.close();
        toast("실적을 기록했어요.");
      },
    );
    const date = $("#logDate"),
      memo = sheet.querySelector("textarea");
    date.oninput = () => {
      $("#yearNotice").hidden =
        !date.value || date.value.startsWith(g.year + "-");
    };
    date.oninput();
    memo.oninput = () => {
      $("#chars").textContent = memo.value.length + "/500";
    };
    return;
  }
  if (a === "detail") {
    modal(
      g.title,
      (once(g)
        ? `<p>${statusButton(g, own)}</p>`
        : `<p>연간 ${fmt(total(g))} / ${fmt(g.target)}${esc(g.unit)} · ${rate(g)}%</p><p class="basis">${basis(g)}</p>`) +
        (own
          ? `<button type="button" class="soft" data-a="edit" data-id="${id}">목표 수정</button> <button type="button" class="soft" data-a="delete" data-id="${id}">목표 삭제</button>`
          : "") +
        '<section id="progress"></section>',
    );
    if (!once(g)) showPeriod(g, own, "all", anchorFor(g));
    return;
  }
  if (
    own &&
    ["delete", "undo"].includes(a) &&
    confirm(
      a === "delete"
        ? "목표와 모든 기록을 삭제할까요?"
        : "이 기록을 삭제할까요?",
    )
  ) {
    await api(a, { gid: id, rid });
    sheet.close();
  }
}
document.onclick = (e) => {
  const b = e.target.closest("[data-a]");
  if (b) {
    e.preventDefault();
    const { a, id, rid } = b.dataset;
    act(a, id, rid).catch(() =>
      toast("처리하지 못했어요. 다시 시도해 주세요."),
    );
  }
};
window.onhashchange = () => location.reload();

sheet.onclose = () => {
  if (!sheet.open) sheet.innerHTML = "";
};
draw();
boot().catch(() =>
  modal(
    "연결을 확인해 주세요",
    "<p>로그인 또는 그룹 정보를 불러오지 못했어요.</p>",
    "다시 시도",
    () => location.reload(),
  ),
);
setInterval(() => {
  if (key && me && !busy && !sheet.open && !document.hidden)
    api("read").catch(() => toast("연결을 확인해 주세요."));
}, 10000);
