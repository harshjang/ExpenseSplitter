import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QRCodeSVG } from "qrcode.react";
import "./styles.css";

const money = (paise) => {
  const value = BigInt(paise || 0);
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const rupees = absolute / 100n;
  const cents = String(absolute % 100n).padStart(2, "0");
  return `${negative ? "-" : ""}\u20B9${rupees.toLocaleString("en-IN")}.${cents}`;
};

function parseRupees(value) {
  const match = /^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new Error("Enter an amount with up to two decimal places.");
  return (BigInt(match[1]) * 100n + BigInt((match[2] || "").padEnd(2, "0") || "0")).toString();
}

function parsePercent(value) {
  const match = /^(0|[1-9]\d?|100)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match || Number(match[1]) > 100 || (Number(match[1]) === 100 && Number(match[2] || 0) !== 0)) throw new Error("Percentages must be between 0 and 100 with up to two decimal places.");
  return (BigInt(match[1]) * 100n + BigInt((match[2] || "").padEnd(2, "0") || "0")).toString();
}

function paiseToRupees(value) {
  const amount = BigInt(value || 0);
  return `${amount / 100n}.${String(amount % 100n).padStart(2, "0")}`;
}

function localDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function basisPointsForSplits(splits, amountPaise) {
  const total = BigInt(amountPaise);
  const shares = splits.map((split) => {
    const numerator = BigInt(split.sharePaise) * 10000n;
    return { userId: split.userId, weight: numerator / total, remainder: numerator % total };
  });
  let remainder = 10000n - shares.reduce((sum, item) => sum + item.weight, 0n);
  const priority = [...shares].sort((a, b) => a.remainder > b.remainder ? -1 : a.remainder < b.remainder ? 1 : BigInt(a.userId) < BigInt(b.userId) ? -1 : 1);
  for (let index = 0; remainder > 0n; index++, remainder--) priority[index].weight++;
  return Object.fromEntries(shares.map(({ userId, weight }) => [userId, String(weight)]));
}

function previewSplit({ amountPaise, splitType, participantIds, weights }) {
  const amount = BigInt(amountPaise);
  const ids = [...participantIds].sort((a, b) => BigInt(a) < BigInt(b) ? -1 : 1);
  if (!ids.length || amount <= 0n) return [];
  if (splitType === "equal") {
    const base = amount / BigInt(ids.length);
    const extra = amount % BigInt(ids.length);
    return ids.map((userId, index) => ({ userId, sharePaise: (base + (BigInt(index) < extra ? 1n : 0n)).toString() }));
  }
  if (splitType === "exact") return ids.map((userId) => ({ userId, sharePaise: parseRupees(weights[userId] || "0") }));
  const bps = ids.map((userId) => BigInt(parsePercent(weights[userId] || "0")));
  if (bps.reduce((sum, value) => sum + value, 0n) !== 10000n) return [];
  const rows = ids.map((userId, index) => ({ userId, share: amount * bps[index] / 10000n, remainder: amount * bps[index] % 10000n }));
  let leftover = amount - rows.reduce((sum, row) => sum + row.share, 0n);
  const order = [...rows].sort((a, b) => a.remainder > b.remainder ? -1 : a.remainder < b.remainder ? 1 : BigInt(a.userId) < BigInt(b.userId) ? -1 : 1);
  for (let index = 0; leftover > 0n; index++, leftover--) order[index].share++;
  return rows.map(({ userId, share }) => ({ userId, sharePaise: share.toString() }));
}

async function request(path, { token, ...options } = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { ...(options.body ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(result.error?.message || "Something went wrong. Please try again."); error.status = response.status; throw error; }
  return result.data;
}

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem("expense-token"));
  const [user, setUser] = useState(null);
  const [groups, setGroups] = useState([]);
  const [groupOverview, setGroupOverview] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [members, setMembers] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState([]);
  const [payments, setPayments] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [paymentIntents, setPaymentIntents] = useState({});
  const [activity, setActivity] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsMonth, setAnalyticsMonth] = useState("");
  const [templates, setTemplates] = useState([]);
  const [editingExpense, setEditingExpense] = useState(null);
  const [splitType, setSplitType] = useState("equal");
  const [expenseDescription, setExpenseDescription] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [templateKey, setTemplateKey] = useState("");
  const [participantWeights, setParticipantWeights] = useState({});
  const [selectedParticipants, setSelectedParticipants] = useState([]);
  const [payerId, setPayerId] = useState("");
  const [category, setCategory] = useState("other");
  const [expenseDate, setExpenseDate] = useState(localDateInputValue);
  const [expenseNotes, setExpenseNotes] = useState("");
  const [expenseSearch, setExpenseSearch] = useState("");
  const [activitySearch, setActivitySearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [expenseBusy, setExpenseBusy] = useState(false);
  const [settlementBusy, setSettlementBusy] = useState(false);
  const [authLoading, setAuthLoading] = useState(Boolean(token));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviteToken] = useState(() => /^\/invite\/([a-f0-9]{64})\/?$/.exec(window.location.pathname)?.[1] || "");
  const [inviteInfo, setInviteInfo] = useState(null);
  const [inviteBusy, setInviteBusy] = useState(false);

  const activeGroup = groups.find((group) => group.id === activeId);
  const myBalance = balances.find((balance) => balance.userId === user?.id);
  const positive = BigInt(myBalance?.netPaise || 0) > 0n;

  async function loadGroups(accessToken = token) {
    const data = await request("/api/groups", { token: accessToken });
    setGroups(data.groups);
    setActiveId((current) => current && data.groups.some((group) => group.id === current) ? current : data.groups[0]?.id || null);
  }

  useEffect(() => {
    if (!token) { setAuthLoading(false); return; }
    let live = true;
    request("/api/auth/me", { token }).then(({ user: profile }) => {
      if (!live) return;
      setUser({ ...profile, id: String(profile.id) });
      return loadGroups(token);
    }).catch((reason) => {
      if (!live) return;
      if (reason.status === 401) { sessionStorage.removeItem("expense-token"); setToken(null); setUser(null); setAuthLoading(false); }
      else setError(reason.message);
    }).finally(() => { if (live) setAuthLoading(false); });
    return () => { live = false; };
  }, [token]);

  useEffect(() => {
    if (!token || !activeId) { setMembers([]); setExpenses([]); setBalances([]); setPayments([]); setSettlements([]); setActivity([]); setTemplates([]); return; }
    let live = true;
    const root = `/api/groups/${activeId}`;
    Promise.all([
      request(`${root}/members`, { token }), request(`${root}/expenses`, { token }),
      request(`${root}/expenses/balances`, { token }), request(`${root}/expenses/debt-plan`, { token }),
      request(`${root}/settlements`, { token }), request(`${root}/activity?limit=8`, { token }), request(`${root}/expense-templates`, { token }),
    ]).then(([m, e, b, d, s, a, templatesResult]) => {
      if (!live) return;
      setMembers(m.members); setExpenses(e.expenses); setBalances(b.balances); setPayments(d.payments); setSettlements(s.settlements); setActivity(a.activity); setTemplates(templatesResult.templates);
    }).catch((reason) => { if (live) setError(reason.message); });
    return () => { live = false; };
  }, [token, activeId]);

  useEffect(() => {
    if (!members.length) return;
    setSelectedParticipants((current) => current.length ? current.filter((id) => members.some((member) => member.id === id)) : members.map(({ id }) => id));
    setPayerId((current) => members.some((member) => member.id === current) ? current : user?.id || members[0].id);
  }, [members, user?.id]);

  useEffect(() => {
    if (!token || !activeId) { setAnalytics(null); return; }
    let live = true;
    const suffix = analyticsMonth ? `?month=${encodeURIComponent(analyticsMonth)}` : "";
    request(`/api/groups/${activeId}/analytics${suffix}`, { token }).then((data) => { if (live) setAnalytics(data); }).catch((reason) => { if (live) setError(reason.message); });
    return () => { live = false; };
  }, [token, activeId, analyticsMonth, expenses.length]);

  useEffect(() => {
    if (!inviteToken) return;
    let live = true;
    request(`/api/invitations/${inviteToken}`).then(({ invitation }) => { if (live) setInviteInfo(invitation); }).catch((reason) => { if (live) setError(reason.message); });
    return () => { live = false; };
  }, [inviteToken]);

  useEffect(() => {
    if (!token || !groups.length) { setGroupOverview([]); return; }
    let live = true;
    Promise.all(groups.map(async (group) => {
      const root = `/api/groups/${group.id}`;
      const [balanceData, settlementData, expenseData] = await Promise.all([
        request(`${root}/expenses/balances`, { token }), request(`${root}/settlements`, { token }), request(`${root}/expenses`, { token }),
      ]);
      return { group, balances: balanceData.balances, settlements: settlementData.settlements, expenses: expenseData.expenses };
    })).then((data) => { if (live) setGroupOverview(data); }).catch((reason) => { if (live) setError(reason.message); });
    return () => { live = false; };
  }, [token, groups]);

  async function refresh() {
    await loadGroups();
    const root = `/api/groups/${activeId}`;
    const [m, e, b, d, s, a, templatesResult] = await Promise.all([
      request(`${root}/members`, { token }), request(`${root}/expenses`, { token }),
      request(`${root}/expenses/balances`, { token }), request(`${root}/expenses/debt-plan`, { token }),
      request(`${root}/settlements`, { token }), request(`${root}/activity?limit=8`, { token }), request(`${root}/expense-templates`, { token }),
    ]);
    setMembers(m.members); setExpenses(e.expenses); setBalances(b.balances); setPayments(d.payments); setSettlements(s.settlements); setActivity(a.activity); setTemplates(templatesResult.templates);
  }

  async function authenticate(payload, mode) {
    setBusy(true); setError("");
    try {
      const data = await request(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify(payload) });
      sessionStorage.setItem("expense-token", data.accessToken); setUser({ ...data.user, id: String(data.user.id) }); setToken(data.accessToken);
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  function signOut() { sessionStorage.removeItem("expense-token"); setToken(null); setUser(null); setGroups([]); setActiveId(null); }

  async function createGroup(event) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement);
    try {
      const { group } = await request("/api/groups", { token, method: "POST", body: JSON.stringify({ name: form.get("name"), description: form.get("description") }) });
      formElement.reset(); setActiveId(group.id); setNotice("Your group is ready."); await loadGroups();
    } catch (reason) { setError(reason.message); }
  }

  async function addExpense(event) {
    event.preventDefault();
    if (expenseBusy) return;
    setError("");
    setExpenseBusy(true);
    try {
      const amountPaise = parseRupees(expenseAmount);
      const participants = members.filter(({ id }) => selectedParticipants.includes(id)).map(({ id }) => ({ userId: id, ...(splitType === "exact" ? { weight: parseRupees(participantWeights[id] || "0") } : splitType === "percentage" ? { weight: parsePercent(participantWeights[id] || "0") } : {}) }));
      const body = { description: expenseDescription, amountPaise, splitType, participants, paidBy: payerId || user.id, category, expenseDate, notes: expenseNotes, ...(templateKey ? { templateKey } : {}) };
      await request(`/api/groups/${activeId}/expenses${editingExpense ? `/${editingExpense.id}` : ""}`, { token, method: editingExpense ? "PATCH" : "POST", body: JSON.stringify(body) });
      clearExpenseForm(); setNotice(editingExpense ? "Expense updated." : `Expense added${splitType === "equal" ? " and split evenly" : ""}.`); await refresh();
    } catch (reason) { setError(reason.message); }
    finally { setExpenseBusy(false); }
  }

  function clearExpenseForm() {
    setEditingExpense(null); setSplitType("equal"); setExpenseDescription(""); setExpenseAmount(""); setTemplateKey(""); setParticipantWeights({}); setSelectedParticipants(members.map(({ id }) => id)); setPayerId(user.id); setCategory("other"); setExpenseDate(localDateInputValue()); setExpenseNotes("");
  }

  function beginEdit(expense) {
    setEditingExpense(expense); setSplitType(expense.split_type); setExpenseDescription(expense.description); setExpenseAmount(paiseToRupees(expense.amount_paise)); setTemplateKey(expense.template_key || ""); setSelectedParticipants(expense.splits.map(({ userId }) => userId)); setPayerId(expense.paid_by); setCategory(expense.category || "other"); setExpenseDate(String(expense.expense_date).slice(0, 10)); setExpenseNotes(expense.notes || "");
    setParticipantWeights(expense.split_type === "exact"
      ? Object.fromEntries(expense.splits.map(({ userId, sharePaise }) => [userId, paiseToRupees(sharePaise)]))
      : expense.split_type === "percentage" ? Object.fromEntries(Object.entries(basisPointsForSplits(expense.splits, expense.amount_paise)).map(([userId, weight]) => {
        const value = BigInt(weight); return [userId, `${value / 100n}.${String(value % 100n).padStart(2, "0")}`];
      })) : {});
  }

  async function deleteExpense(expense) {
    if (!window.confirm(`Remove “${expense.description}” from group balances?`)) return;
    try { await request(`/api/groups/${activeId}/expenses/${expense.id}`, { token, method: "DELETE" }); setNotice("Expense removed from balances."); await refresh(); }
    catch (reason) { setError(reason.message); }
  }

  async function createSettlement(payment) {
    if (settlementBusy) return;
    setSettlementBusy(true);
    try {
      await request(`/api/groups/${activeId}/settlements`, { token, method: "POST", body: JSON.stringify({ fromUser: payment.fromUser, toUser: payment.toUser, amountPaise: payment.amountPaise }) });
      setNotice("Settlement request created."); await refresh();
    } catch (reason) { setError(reason.message); }
    finally { setSettlementBusy(false); }
  }

  async function confirmSettlement(id) {
    try { await request(`/api/groups/${activeId}/settlements/${id}/confirm`, { token, method: "PATCH" }); setNotice("Payment confirmed."); await refresh(); }
    catch (reason) { setError(reason.message); }
  }

  async function cancelSettlement(id) {
    try { await request(`/api/groups/${activeId}/settlements/${id}/cancel`, { token, method: "PATCH" }); setNotice("Settlement request cancelled."); await refresh(); }
    catch (reason) { setError(reason.message); }
  }

  async function loadPaymentIntent(id) {
    setError("");
    try {
      const data = await request(`/api/groups/${activeId}/settlements/${id}/payment-intent`, { token });
      setPaymentIntents((current) => ({ ...current, [id]: data.paymentIntent }));
    } catch (reason) { setError(reason.message); }
  }

  async function exportExpenses() {
    try {
      const response = await fetch(`/api/groups/${activeId}/expenses/export.csv`, { headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Could not export this group's expenses.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a"); link.href = url; link.download = `expenses-${activeId}.csv`; link.click(); URL.revokeObjectURL(url);
    } catch (reason) { setError(reason.message); }
  }

  async function acceptInvitation() {
    if (!inviteToken || inviteBusy) return;
    setInviteBusy(true);
    try {
      const { group } = await request(`/api/invitations/${inviteToken}/accept`, { token, method: "POST" });
      window.history.replaceState({}, "", "/"); setInviteInfo(null); setActiveId(group.id); await loadGroups(); setNotice(`You joined ${group.name}.`);
    } catch (reason) { setError(reason.message); }
    finally { setInviteBusy(false); }
  }

  if (authLoading) return <main className="session-loading"><p role="status">Restoring your session…</p></main>;
  if (!token || !user) return <AuthScreen onSubmit={authenticate} busy={busy} error={error} />;

  const netPaise = BigInt(myBalance?.netPaise || 0);
  const hasPending = settlements.some((item) => item.status === "pending");
  const trulySettled = balances.every((balance) => BigInt(balance.netPaise || 0) === 0n) && !hasPending;
  let previewRows = [];
  try { if (expenseAmount && selectedParticipants.length) previewRows = previewSplit({ amountPaise: parseRupees(expenseAmount), splitType, participantIds: selectedParticipants, weights: participantWeights }); } catch { previewRows = []; }
  const pendingSettlements = settlements.filter((item) => item.status === "pending");
  const activityDescription = (item) => {
    const actor = members.find((member) => member.id === item.user_id)?.name || "A group member";
    const payload = typeof item.after_json === "string" ? JSON.parse(item.after_json || "{}") : item.after_json || {};
    const before = typeof item.before_json === "string" ? JSON.parse(item.before_json || "{}") : item.before_json || {};
    const amount = payload.amountPaise || before.amountPaise;
    if (item.action === "expense.created") return `${actor} added ${payload.description || "an expense"}${amount ? ` · ${money(amount)}` : ""}.`;
    if (item.action === "expense.updated") return `${actor} updated ${payload.description || before.description || "an expense"}${amount ? ` · ${money(amount)}` : ""}.`;
    if (item.action === "expense.deleted") return `${actor} removed ${before.description || "an expense"}${amount ? ` · ${money(amount)}` : ""}.`;
    const settlement = settlements.find((row) => row.id === item.entity_id);
    if (item.action.startsWith("settlement.") && settlement) {
      const payer = members.find((member) => member.id === settlement.from_user)?.name || "A member";
      const receiver = members.find((member) => member.id === settlement.to_user)?.name || "a member";
      const action = item.action.endsWith("created") ? "requested" : item.action.endsWith("confirmed") ? "confirmed" : "cancelled";
      return `${actor} ${action} ${money(settlement.amount_paise)} from ${payer} to ${receiver}.`;
    }
    return `${actor} ${item.action.replaceAll(".", " ")}.`;
  };

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#home"><span className="brand-mark" aria-hidden="true">e</span><span>expensesplitter<span className="brand-dot">.</span></span></a>
      <div className="side-label">YOUR SPACE</div>
      <nav aria-label="Groups" className="group-nav">
        {groups.map((group) => <button key={group.id} className={`group-link ${group.id === activeId ? "selected" : ""}`} onClick={() => setActiveId(group.id)}><span className="group-avatar">{group.name.slice(0, 1).toUpperCase()}</span><span className="group-name">{group.name}</span>{group.id === activeId && <span className="selected-dot" />}</button>)}
        {groups.length === 0 && <p className="empty-side">Your first group starts here.</p>}
      </nav>
      <button className="signout mobile-signout" onClick={signOut}>Sign out</button>
      <form className="new-group-form" onSubmit={createGroup}>
        <label htmlFor="group-name">NEW GROUP</label>
        <input id="group-name" name="name" placeholder="e.g. Block C flatmates" maxLength="120" required />
        <input name="description" aria-label="Group description (optional)" placeholder="A short note (optional)" maxLength="500" />
        <button className="button button-dark" type="submit">＋ Create group</button>
      </form>
      <div className="sidebar-bottom"><div className="user-chip"><span className="user-avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="user-copy"><b>{user.name}</b><small>{user.email}</small></span></div><button className="signout" onClick={signOut}>Sign out</button></div>
    </aside>

    <main className="main-content">
      <header className="topbar"><div className="breadcrumb">My groups <span>/</span> <b>{activeGroup?.name || "Get started"}</b></div><div className="topbar-right"><span className="live-indicator" /> Private group space</div></header>
      <nav className="section-nav" aria-label="Application sections">
        <a href="#overview">Overview</a><a href="#groups">My groups</a><a href="#expenses">Expenses</a><a href="#settle-up">Settle up</a><a href="#analytics">Analytics</a><a href="#activity">Activity</a><a href="#profile">Profile & settings</a>
      </nav>
      <section className="page-wrap">
        {error && <div className="banner error-banner" role="alert"><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error">×</button></div>}
        {notice && <div className="banner success-banner" role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}
        {inviteInfo && <div className="invitation-accept banner" role="status"><span>Invitation to join <strong>{inviteInfo.groupName}</strong> · expires {new Date(inviteInfo.expiresAt).toLocaleDateString()}</span><button className="button button-small" disabled={inviteBusy} onClick={acceptInvitation}>{inviteBusy ? "Joining…" : "Accept invitation"}</button></div>}
        <section className="personal-overview" id="overview"><div className="heading-row"><div><div className="eyebrow">PERSONAL OVERVIEW</div><h1>Hello, {user.name.split(" ")[0]}.</h1><p className="subheading">Each group keeps its own separate balance and settlement history.</p></div><a className="button button-primary" href="#expenses">＋ Add expense</a></div><div className="personal-totals"><article className="summary-card"><span className="card-kicker">YOU OWE</span><b>{money(groupOverview.reduce((sum, item) => { const value = BigInt(item.balances.find((row) => row.userId === user.id)?.netPaise || 0); return sum + (value < 0n ? -value : 0n); }, 0n).toString())}</b></article><article className="summary-card"><span className="card-kicker">OWED TO YOU</span><b>{money(groupOverview.reduce((sum, item) => { const value = BigInt(item.balances.find((row) => row.userId === user.id)?.netPaise || 0); return sum + (value > 0n ? value : 0n); }, 0n).toString())}</b></article><article className="summary-card"><span className="card-kicker">PENDING SETTLEMENTS</span><b>{groupOverview.reduce((sum, item) => sum + item.settlements.filter((row) => row.status === "pending" && (row.from_user === user.id || row.to_user === user.id)).length, 0)}</b></article></div><h2 className="overview-subhead" id="groups">Your groups</h2>{groupOverview.length ? <div className="overview-groups">{groupOverview.map((item) => { const balance = item.balances.find((row) => row.userId === user.id); const value = BigInt(balance?.netPaise || 0); return <button type="button" className={`overview-group ${item.group.id === activeId ? "active" : ""}`} key={item.group.id} onClick={() => setActiveId(item.group.id)}><span><b>{item.group.name}</b><small>{item.settlements.filter((row) => row.status === "pending").length} pending · {item.expenses.length} {item.expenses.length === 1 ? "expense" : "expenses"}</small></span><strong className={value > 0n ? "text-positive" : value < 0n ? "text-negative" : ""}>{money(value.toString())}</strong></button>; })}</div> : <p className="settled-note">Create a group to start tracking shared expenses.</p>}<h2 className="overview-subhead">Recent expenses</h2>{groupOverview.flatMap((item) => item.expenses.map((expense) => ({ ...expense, groupName: item.group.name }))).sort((a, b) => new Date(b.expense_date) - new Date(a.expense_date)).slice(0, 5).map((expense) => <div className="overview-expense" key={`${expense.groupName}-${expense.id}`}><span><b>{expense.description}</b><small>{expense.groupName} · {expense.category || "other"}</small></span><strong>{money(expense.amount_paise)}</strong></div>)}</section>
        {!activeGroup ? <section className="welcome-card"><span className="eyebrow">MADE FOR SHARED LIVING</span><h1>Good together.<br /><em>Clear on money.</em></h1><p>Create a group for your flatmates, trip or mess. Add an expense and everyone can see their share.</p><div className="welcome-steps"><span><b>01</b> Make a group</span><span><b>02</b> Add your people</span><span><b>03</b> Split it simply</span></div></section> : <>
          <div id="group-details" className="heading-row"><div><div className="eyebrow">YOUR GROUP · {members.length} {members.length === 1 ? "MEMBER" : "MEMBERS"}</div><h1>{activeGroup.name}<span className="title-period">.</span></h1><p className="subheading">{activeGroup.description || "Shared expenses, all in one place."}</p></div><div className="group-stamp"><span>GROUP</span><b>{activeGroup.name.slice(0, 1).toUpperCase()}</b></div></div>
          <div className="overview-actions"><span>Group balances stay separate from your other groups.</span><a className="button button-primary" href="#expenses">＋ Add expense</a></div>
          <div className="summary-grid">
            <article className="summary-card balance-card"><span className="card-kicker">YOUR BALANCE</span><div className={`balance-value ${netPaise > 0n ? "good" : netPaise < 0n ? "due" : "balanced"}`}>{money(myBalance?.netPaise)}</div><p>{netPaise > 0n ? "Others owe you in this group" : netPaise < 0n ? "You owe this group" : "Your group balance is settled"}</p><span className="card-spark" aria-hidden="true">↗</span></article>
            <article id="group-members" className="summary-card"><span className="card-kicker">GROUP MEMBERS</span><div className="summary-value">{members.length}<span className="summary-unit"> {members.length === 1 ? "person" : "people"}</span></div><div className="avatar-stack">{members.slice(0, 5).map((member, index) => <span className={`stack-avatar stack-${index % 5}`} title={member.name} key={member.id}>{member.name.slice(0, 1).toUpperCase()}</span>)}{members.length > 5 && <span className="stack-more">+{members.length - 5}</span>}</div></article>
            <article className="summary-card"><span className="card-kicker">THIS GROUP</span><div className="summary-value">{expenses.length}<span className="summary-unit"> {expenses.length === 1 ? "expense" : "expenses"}</span></div><p className="summary-caption">{settlements.filter((item) => item.status === "pending").length} pending {settlements.filter((item) => item.status === "pending").length === 1 ? "settlement" : "settlements"}</p></article>
          </div>

          <div className="content-grid">
              <section className="panel expense-panel" id="expenses"><div className="panel-heading"><div><span className="card-kicker">THE SHARED TAB</span><h2>Expense history</h2></div><div className="expense-heading-actions"><span className="count-pill">{expenses.length}</span><button type="button" className="button button-small" onClick={exportExpenses}>Export CSV</button></div></div>
              <form className="expense-form" onSubmit={addExpense}>
                <label className="field"><span>WHAT WAS IT?</span><input name="description" value={expenseDescription} onChange={(event) => setExpenseDescription(event.target.value)} placeholder="Groceries, chai, Wi-Fi…" maxLength="255" required /></label>
                <label className="field amount-field"><span>AMOUNT (INR)</span><div className="amount-input"><span>₹</span><input name="amount" value={expenseAmount} onChange={(event) => setExpenseAmount(event.target.value)} placeholder="0.00" inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?" required /></div></label>
                <label className="field"><span>SPLIT TYPE</span><select name="splitType" value={splitType} onChange={(event) => setSplitType(event.target.value)}><option value="equal">Equal split</option><option value="exact">Exact amounts</option><option value="percentage">Percentages</option></select></label>
                <label className="field"><span>QUICK TEMPLATE</span><select aria-label="Expense template" value={templateKey} onChange={(event) => { const value = event.target.value; setTemplateKey(value); const selected = templates.find((item) => item.key === value); if (selected && (!expenseDescription || templates.some((item) => item.description === expenseDescription))) setExpenseDescription(selected.description); }}><option value="">No template</option>{templates.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
                <label className="field"><span>PAID BY</span><select value={payerId || user.id} onChange={(event) => setPayerId(event.target.value)}>{members.map((member) => <option key={member.id} value={member.id}>{member.name}{member.id === user.id ? " (you)" : ""}</option>)}</select></label>
                <label className="field"><span>CATEGORY</span><select value={category} onChange={(event) => setCategory(event.target.value)}>{["food", "groceries", "transport", "utilities", "rent", "entertainment", "household", "other"].map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}</select></label>
                <label className="field"><span>EXPENSE DATE</span><input type="date" value={expenseDate} onChange={(event) => setExpenseDate(event.target.value)} required /></label>
                <button className="button button-primary expense-submit" type="submit" disabled={expenseBusy}>{expenseBusy ? "Saving…" : editingExpense ? "Save changes" : "Add expense"} {!expenseBusy && <span>↗</span>}</button>
                <fieldset className="participant-splits"><legend>Participants and shares</legend>{members.map((member) => <label className="participant-share" key={member.id}><span className="participant-choice"><input type="checkbox" checked={selectedParticipants.includes(member.id)} onChange={(event) => setSelectedParticipants((current) => event.target.checked ? [...current, member.id] : current.filter((id) => id !== member.id))} />{member.name}{member.id === user.id ? " (you)" : ""}</span>{splitType !== "equal" && <span className="share-input-wrap"><input aria-label={`${member.name} ${splitType === "exact" ? "share amount in rupees" : "share percentage"}`} inputMode="decimal" disabled={!selectedParticipants.includes(member.id)} value={participantWeights[member.id] ?? "0.00"} onChange={(event) => setParticipantWeights((current) => ({ ...current, [member.id]: event.target.value }))} /><small>{splitType === "exact" ? "₹" : "%"}</small></span>}</label>)}</fieldset>
                <label className="field expense-notes"><span>NOTES (OPTIONAL)</span><textarea value={expenseNotes} onChange={(event) => setExpenseNotes(event.target.value)} maxLength={1000} rows={2} placeholder="Add details for your group" /></label>
                <div className="split-preview" aria-live="polite"><b>Split preview</b><span>{previewRows.length ? previewRows.map((row) => `${members.find((member) => member.id === row.userId)?.name || "Member"} ${money(row.sharePaise)}`).join(" · ") : `${selectedParticipants.length} ${selectedParticipants.length === 1 ? "participant" : "participants"} · complete the split amounts to preview`}</span></div>
                {editingExpense && <button className="text-button cancel-edit" type="button" onClick={clearExpenseForm}>Cancel edit</button>}
              </form>
              <label className="field expense-search"><span>SEARCH EXPENSES</span><input value={expenseSearch} onChange={(event) => setExpenseSearch(event.target.value)} placeholder="Search by description, payer or category" /></label>
              <div className="expense-list">{expenses.length === 0 ? <div className="empty-state"><div className="empty-icon">↗</div><b>Nothing on the tab yet.</b><span>Add your first shared expense above.</span></div> : expenses.filter((item) => `${item.description} ${item.category} ${members.find((member) => member.id === item.paid_by)?.name || ""}`.toLowerCase().includes(expenseSearch.toLowerCase())).map((expense) => <article className="expense-row" key={expense.id}><div className="expense-icon">{expense.description.slice(0, 1).toUpperCase()}</div><div className="expense-description"><b>{expense.description}</b><small>Paid by {members.find((member) => member.id === expense.paid_by)?.name || "a member"} · {expense.split_type} split · {expense.category || "other"}</small><small>{expense.splits.map((split) => `${members.find((member) => member.id === split.userId)?.name || "Member"}: ${money(split.sharePaise)}`).join(" · ")}</small>{expense.notes && <small>{expense.notes}</small>}</div><time>{new Date(expense.expense_date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</time><strong>{money(expense.amount_paise)}</strong>{(expense.created_by === user.id || activeGroup.role === "admin") && <div className="expense-actions"><button className="text-button" onClick={() => beginEdit(expense)}>Edit</button><button className="text-button danger-action" onClick={() => deleteExpense(expense)}>Remove</button></div>}</article>)}</div>
            </section>

              <aside className="right-column"><section className="panel people-panel"><div className="panel-heading"><div><span className="card-kicker">THE CREW</span><h2>People</h2></div></div><div className="people-list">{members.map((member, i) => <div className="person-row" key={member.id}><span className={`person-avatar person-${i % 5}`}>{member.name.slice(0, 1).toUpperCase()}</span><span className="person-copy"><b>{member.name}{member.id === user.id && <i>you</i>}</b><small>{member.role === "admin" ? "Group admin" : member.email}</small></span><strong className={BigInt(balances.find((row) => row.userId === member.id)?.netPaise || 0) >= 0n ? "text-positive" : "text-negative"}>{money(balances.find((row) => row.userId === member.id)?.netPaise)}</strong></div>)}</div>{activeGroup.role === "admin" && <><AddMember token={token} groupId={activeId} onAdded={async () => { setNotice("Member added to the group."); await refresh(); }} onError={(message) => setError(message)} /><ManageInvitations token={token} groupId={activeId} onError={(message) => setError(message)} /></>}</section>
              <section className="panel settle-panel" id="settle-up"><div className="panel-heading"><div><span className="card-kicker">KEEP IT SIMPLE</span><h2>Settle up</h2></div><span className="settle-icon">↗</span></div>{payments.length === 0 && trulySettled ? <p className="settled-note">You’re all settled up. No outstanding balances or pending payments.</p> : payments.length === 0 && hasPending ? <p className="settled-note">Your remaining balance is covered by pending settlement requests. Payments are not confirmed yet.</p> : payments.length === 0 ? <p className="settled-note">No new request is available. Check the pending settlement details below.</p> : <div className="payment-list">{payments.map((payment, i) => <div className="payment-row" key={`${payment.fromUser}-${payment.toUser}-${i}`}><span>{members.find((m) => m.id === payment.fromUser)?.name || "Member"} <span className="arrow">→</span> {members.find((m) => m.id === payment.toUser)?.name || "Member"}</span><b>{money(payment.amountPaise)}</b>{payment.fromUser === user.id && <button className="text-button" disabled={settlementBusy} onClick={() => createSettlement(payment)}>{settlementBusy ? "Sending…" : "Request settle-up"}</button>}</div>)}</div>}
                {pendingSettlements.map((item) => <article className="settlement-card pending" key={item.id}><div className="settlement-top"><span className="status-pill">Awaiting confirmation</span><b>{money(item.amount_paise)}</b></div><p><strong>{members.find((m) => m.id === item.from_user)?.name || "Member"}</strong> pays <strong>{members.find((m) => m.id === item.to_user)?.name || "Member"}</strong></p><small>Requested {new Date(item.created_at).toLocaleString()}</small>{item.to_user === user.id && <button className="button button-small" onClick={() => confirmSettlement(item.id)}>Confirm received</button>}{item.from_user === user.id && <div className="settlement-actions">{paymentIntents[item.id] ? <><a className="text-button" href={paymentIntents[item.id]}>Open UPI app ↗</a></> : <button className="text-button" onClick={() => loadPaymentIntent(item.id)}>Show payment QR</button>}<button className="text-button danger-action" onClick={() => cancelSettlement(item.id)}>Cancel request</button></div>}{paymentIntents[item.id] && item.from_user === user.id && <div className="payment-qr"><QRCodeSVG value={paymentIntents[item.id]} size={132} level="M" title="UPI payment QR code" /><small>Opening a payment app does not confirm this payment.</small></div>}</article>)}
                <details className="settlement-history"><summary>Settlement history · {settlements.length}</summary>{settlements.length === 0 ? <p className="settled-note">No settlement requests yet.</p> : settlements.map((item) => <div className={`history-row status-${item.status}`} key={`history-${item.id}`}><span><b>{members.find((m) => m.id === item.from_user)?.name || "Member"} → {members.find((m) => m.id === item.to_user)?.name || "Member"}</b><small>{item.status === "confirmed" && item.confirmed_at ? `Confirmed ${new Date(item.confirmed_at).toLocaleString()}` : `${item.status[0].toUpperCase()}${item.status.slice(1)} · ${new Date(item.created_at).toLocaleString()}`}</small></span><strong>{money(item.amount_paise)}</strong></div>)}</details>
              </section>
              <section className="panel analytics-panel" id="analytics"><div className="panel-heading"><div><span className="card-kicker">GROUP SPENDING</span><h2>Analytics</h2></div></div><p className="settled-note">Spending counts expenses only. Settlement transfers are excluded. This view is limited to {activeGroup.name}.</p><label className="field analytics-month"><span>FILTER BY MONTH</span><input type="month" value={analyticsMonth} onChange={(event) => setAnalyticsMonth(event.target.value)} /></label>{analytics && analytics.monthly.length ? <><h3>Monthly spending</h3><div className="analytics-breakdown">{analytics.monthly.map((item) => <div className="analytics-row" key={item.month}><span>{item.month} · {item.expense_count} {item.expense_count === 1 ? "expense" : "expenses"}</span><b>{money(item.amount_paise)}</b></div>)}</div><h3>Category breakdown</h3>{analytics.categories.map((item) => <div className="analytics-row" key={item.category}><span>{item.category} · {item.expense_count} {item.expense_count === 1 ? "expense" : "expenses"}</span><b>{money(item.amount_paise)}</b></div>)}<h3>Paid and shared</h3>{analytics.contributions.map((item) => <div className="analytics-row person-analytics" key={`c-${item.user_id}`}><span>{item.name} paid {money(item.amount_paise)}<small>Share: {money(analytics.shares.find((share) => share.user_id === item.user_id)?.amount_paise || "0")}</small></span><b>{item.expense_count} {item.expense_count === 1 ? "payment" : "payments"}</b></div>)}</> : <p className="settled-note">No group expenses for this view yet.</p>}</section>
              <section className="panel activity-panel" id="activity"><div className="panel-heading"><div><span className="card-kicker">LITTLE UPDATES</span><h2>Activity</h2></div></div><label className="field"><span>FILTER ACTIVITY</span><input value={activitySearch} onChange={(event) => setActivitySearch(event.target.value)} placeholder="Search recent updates" /></label>{activity.length === 0 ? <p className="settled-note">Group updates will show up here.</p> : activity.filter((item) => activityDescription(item).toLowerCase().includes(activitySearch.toLowerCase())).map((item) => <div className="activity-row" key={item.id}><span className="activity-dot" /><span><b>{activityDescription(item)}</b><small>{new Date(item.created_at).toLocaleString()}</small></span></div>)}</section>
            </aside>
          </div>
          <section className="panel profile-panel" id="profile"><div className="panel-heading"><div><span className="card-kicker">YOUR ACCOUNT</span><h2>Profile and settings</h2></div></div><ProfileSettings token={token} user={user} onSaved={(profile) => setUser({ ...profile, id: String(profile.id) })} onError={(message) => setError(message)} /></section>
        </>}
        <footer className="page-footer"><span>Made for the moments that are better shared.</span><span>EXPENSESPLITTER <b>·</b> {new Date().getFullYear()}</span></footer>
      </section>
    </main>
  </div>;
}

function AddMember({ token, groupId, onAdded, onError }) {
  async function submit(event) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement);
    try { await request(`/api/groups/${groupId}/members`, { token, method: "POST", body: JSON.stringify({ email: form.get("email") }) }); formElement.reset(); await onAdded(); }
    catch (reason) { onError(reason.message); }
  }
  return <form className="add-member-form" onSubmit={submit}><label htmlFor="member-email">BRING SOMEONE IN</label><div><input id="member-email" name="email" type="email" placeholder="their@email.com" required /><button aria-label="Add member" type="submit">＋</button></div></form>;
}

function ManageInvitations({ token, groupId, onError }) {
  const [invite, setInvite] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const fullUrl = invite ? `${window.location.origin}${invite.path}` : "";
  async function create() {
    setBusy(true);
    try { const data = await request(`/api/groups/${groupId}/invitations`, { token, method: "POST", body: JSON.stringify({ expiresInDays: 7 }) }); setInvite(data.invitation); }
    catch (reason) { onError(reason.message); }
    finally { setBusy(false); }
  }
  async function revoke() {
    if (!invite) return;
    setBusy(true);
    try { await request(`/api/groups/${groupId}/invitations/${invite.id}`, { token, method: "DELETE" }); setInvite(null); }
    catch (reason) { onError(reason.message); }
    finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(fullUrl); setCopied(true); }
    catch { onError("Copy was blocked by the browser. Select and copy the invitation URL."); }
  }
  return <section className="invite-share"><h3>Invite with a secure link</h3>{invite ? <><p>Expires {new Date(invite.expiresAt).toLocaleString()}</p><input aria-label="Invitation URL" readOnly value={fullUrl} onFocus={(event) => event.target.select()} /><div className="invite-actions"><button type="button" className="button button-small" onClick={copy}>{copied ? "Copied" : "Copy link"}</button><a className="button button-small" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Join ${document.title}: ${fullUrl}`)}`}>Share on WhatsApp</a><button type="button" className="text-button danger-action" disabled={busy} onClick={revoke}>Revoke link</button></div><div className="invite-qr"><QRCodeSVG value={fullUrl} size={144} level="M" title="Group invitation QR code" /><small>Anyone with this link can request to join until it expires or is revoked.</small></div></> : <button type="button" className="button button-small" disabled={busy} onClick={create}>{busy ? "Creating…" : "Create 7-day invitation"}</button>}</section>;
}

function ProfileSettings({ token, user, onSaved, onError }) {
  async function submit(event) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    try {
      const data = await request("/api/auth/me", { token, method: "PATCH", body: JSON.stringify({ name: form.get("name"), upiId: form.get("upiId") || null }) });
      onSaved(data.user);
    } catch (reason) { onError(reason.message); }
  }
  return <div className="profile-settings"><form onSubmit={submit}><label><span>DISPLAY NAME</span><input aria-label="Display name" name="name" defaultValue={user.name} maxLength="100" required /></label><label><span>UPI ID</span><input aria-label="UPI ID" name="upiId" defaultValue={user.upi_id || ""} placeholder="yourname@bank" maxLength="100" /></label><button type="submit">Save</button></form><small>Used to prepare payment links when you receive a settle-up.</small></div>;
}

function AuthScreen({ onSubmit, busy, error }) {
  const [mode, setMode] = useState("login");
  const [showPassword, setShowPassword] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);
  const [localError, setLocalError] = useState("");
  const [message, setMessage] = useState("");
  const resetToken = /^\/reset-password\/([a-f0-9]{64})\/?$/.exec(window.location.pathname)?.[1] || "";
  async function submit(event) {
    event.preventDefault(); const form = new FormData(event.currentTarget); setLocalError(""); setMessage("");
    if (resetToken) {
      setLocalBusy(true);
      try { const data = await request("/api/auth/password-reset/complete", { method: "POST", body: JSON.stringify({ token: resetToken, password: form.get("password") }) }); setMessage(data.message); window.history.replaceState({}, "", "/"); setMode("login"); }
      catch (reason) { setLocalError(reason.message); }
      finally { setLocalBusy(false); }
      return;
    }
    if (mode === "forgot") {
      setLocalBusy(true);
      try { const data = await request("/api/auth/password-reset/request", { method: "POST", body: JSON.stringify({ email: form.get("email") }) }); setMessage(data.message); }
      catch (reason) { setLocalError(reason.message); }
      finally { setLocalBusy(false); }
      return;
    }
    const payload = { email: form.get("email"), password: form.get("password") }; if (mode === "register") payload.name = form.get("name"); onSubmit(payload, mode);
  }
  const joiningInvite = /^\/invite\/[a-f0-9]{64}\/?$/.test(window.location.pathname);
  const resetScreen = Boolean(resetToken);
  const forgotScreen = mode === "forgot";
  return <main className="auth-page"><section className="auth-story"><a className="brand brand-light" href="#home"><span className="brand-mark">e</span><span>expensesplitter<span className="brand-dot">.</span></span></a><div className="auth-story-copy"><span className="eyebrow">A LITTLE MORE PEACE OF MIND</span><h1>Good together.<br /><em>Clear on money.</em></h1><p>Shared living comes with shared costs. Keep the numbers easy, so the good stuff stays the focus.</p><div className="story-note"><span>“</span><div><b>One less thing to keep track of.</b><small>Made for flatmates, friends and everyone in between.</small></div></div></div><div className="story-foot">SHARED EXPENSES, SETTLED SIMPLY <span>·</span> INDIA</div></section><section className="auth-side"><div className="auth-form-wrap">{joiningInvite && <p className="invite-auth-note">You’ve been invited to a group. Sign in or create an account, then accept the invitation explicitly.</p>}<div className="eyebrow">YOUR SHARED SPACE AWAITS</div><h2>{resetScreen ? "Choose a new password." : forgotScreen ? "Reset your password." : mode === "login" ? "Welcome back." : "Let's get started."}</h2><p className="auth-sub">{resetScreen ? "Use a new password with 10 to 72 characters." : forgotScreen ? "We’ll send a one-time link if an account matches." : mode === "login" ? "Sign in to see where things stand." : "Create an account to start splitting."}</p>{(error || localError) && <div className="banner error-banner" role="alert">{localError || error}</div>}{message && <div className="banner success-banner" role="status">{message}</div>}<form onSubmit={submit} className="auth-form">{mode === "register" && <label className="field"><span>YOUR NAME</span><input name="name" autoComplete="name" minLength="1" maxLength="100" required /></label>}{!resetScreen && <label className="field"><span>EMAIL ADDRESS</span><input name="email" type="email" autoComplete="email" required /></label>}{!forgotScreen && <div className="field"><label htmlFor="auth-password">PASSWORD</label><div className="password-control"><input id="auth-password" name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" && !resetScreen ? "current-password" : "new-password"} minLength={mode === "login" && !resetScreen ? undefined : 10} required aria-describedby={mode !== "login" || resetScreen ? "password-requirement" : undefined} /><button type="button" onClick={() => setShowPassword((shown) => !shown)} aria-pressed={showPassword}>{showPassword ? "Hide" : "Show"} password</button></div>{(mode !== "login" || resetScreen) && <small id="password-requirement" className="field-help">Use 10 to 72 characters. Avoid sharing your password with anyone.</small>}</div>}<button className="button button-primary auth-submit" disabled={busy || localBusy}>{localBusy ? "Please wait..." : resetScreen ? "Update password" : forgotScreen ? "Send reset link" : mode === "login" ? "Sign in" : "Create account"}<span>↗</span></button></form>{resetScreen ? <p className="auth-switch"><button onClick={() => { window.history.replaceState({}, "", "/"); setMode("login"); }}>Back to sign in</button></p> : <>{mode === "login" && <p className="auth-switch"><button onClick={() => { setMode("forgot"); setMessage(""); setLocalError(""); }}>Forgot password?</button></p>}<p className="auth-switch">{mode === "login" ? "New around here?" : mode === "register" ? "Already have an account?" : "Remembered your password?"} <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setMessage(""); setLocalError(""); }}>{mode === "login" ? "Create an account" : "Sign in"}</button></p></>}<p className="auth-privacy">Your account stays yours. Shared group details are visible to group members only.</p></div></section></main>;
}

createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/service-worker.js").catch(() => {}));
}
