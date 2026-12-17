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
  const [activeId, setActiveId] = useState(null);
  const [members, setMembers] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState([]);
  const [payments, setPayments] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [paymentIntents, setPaymentIntents] = useState({});
  const [activity, setActivity] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [editingExpense, setEditingExpense] = useState(null);
  const [splitType, setSplitType] = useState("equal");
  const [expenseDescription, setExpenseDescription] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [templateKey, setTemplateKey] = useState("");
  const [participantWeights, setParticipantWeights] = useState({});
  const [busy, setBusy] = useState(false);
  const [expenseBusy, setExpenseBusy] = useState(false);
  const [settlementBusy, setSettlementBusy] = useState(false);
  const [authLoading, setAuthLoading] = useState(Boolean(token));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const activeGroup = groups.find((group) => group.id === activeId);
  const myBalance = balances.find((balance) => balance.userId === user?.id);
  const positive = BigInt(myBalance?.netPaise || 0) >= 0n;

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
      const participants = members.map(({ id }) => ({ userId: id, ...(splitType === "exact" ? { weight: parseRupees(participantWeights[id] || "0") } : splitType === "percentage" ? { weight: parsePercent(participantWeights[id] || "0") } : {}) }));
      const body = { description: expenseDescription, amountPaise, splitType, participants, ...(templateKey ? { templateKey } : {}) };
      await request(`/api/groups/${activeId}/expenses${editingExpense ? `/${editingExpense.id}` : ""}`, { token, method: editingExpense ? "PATCH" : "POST", body: JSON.stringify(body) });
      clearExpenseForm(); setNotice(editingExpense ? "Expense updated." : `Expense added${splitType === "equal" ? " and split evenly" : ""}.`); await refresh();
    } catch (reason) { setError(reason.message); }
    finally { setExpenseBusy(false); }
  }

  function clearExpenseForm() {
    setEditingExpense(null); setSplitType("equal"); setExpenseDescription(""); setExpenseAmount(""); setTemplateKey(""); setParticipantWeights({});
  }

  function beginEdit(expense) {
    setEditingExpense(expense); setSplitType(expense.split_type); setExpenseDescription(expense.description); setExpenseAmount(paiseToRupees(expense.amount_paise)); setTemplateKey(expense.template_key || "");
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

  if (authLoading) return <main className="session-loading"><p role="status">Restoring your session…</p></main>;
  if (!token || !user) return <AuthScreen onSubmit={authenticate} busy={busy} error={error} />;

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
      <section className="page-wrap">
        {error && <div className="banner error-banner" role="alert"><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error">×</button></div>}
        {notice && <div className="banner success-banner" role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}
        {!activeGroup ? <section className="welcome-card"><span className="eyebrow">MADE FOR SHARED LIVING</span><h1>Good together.<br /><em>Clear on money.</em></h1><p>Create a group for your flatmates, trip or mess. Add an expense and everyone can see their share.</p><div className="welcome-steps"><span><b>01</b> Make a group</span><span><b>02</b> Add your people</span><span><b>03</b> Split it simply</span></div></section> : <>
          <div className="heading-row"><div><div className="eyebrow">YOUR GROUP · {members.length} {members.length === 1 ? "MEMBER" : "MEMBERS"}</div><h1>{activeGroup.name}<span className="title-period">.</span></h1><p className="subheading">{activeGroup.description || "Shared expenses, all in one place."}</p></div><div className="group-stamp"><span>GROUP</span><b>{activeGroup.name.slice(0, 1).toUpperCase()}</b></div></div>
          <div className="summary-grid">
            <article className="summary-card balance-card"><span className="card-kicker">YOUR BALANCE</span><div className={`balance-value ${positive ? "good" : "due"}`}>{money(myBalance?.netPaise)}</div><p>{positive ? "You are owed in this group" : "Your share to settle"}</p><span className="card-spark" aria-hidden="true">↗</span></article>
            <article className="summary-card"><span className="card-kicker">GROUP MEMBERS</span><div className="summary-value">{members.length}<span className="summary-unit"> people</span></div><div className="avatar-stack">{members.slice(0, 5).map((member, index) => <span className={`stack-avatar stack-${index % 5}`} title={member.name} key={member.id}>{member.name.slice(0, 1).toUpperCase()}</span>)}{members.length > 5 && <span className="stack-more">+{members.length - 5}</span>}</div></article>
            <article className="summary-card"><span className="card-kicker">THIS GROUP</span><div className="summary-value">{expenses.length}<span className="summary-unit"> expenses</span></div><p className="summary-caption">{settlements.filter((item) => item.status === "pending").length} pending settle-ups</p></article>
          </div>

          <div className="content-grid">
              <section className="panel expense-panel"><div className="panel-heading"><div><span className="card-kicker">THE SHARED TAB</span><h2>Recent expenses</h2></div><span className="count-pill">{expenses.length}</span></div>
              <form className="expense-form" onSubmit={addExpense}>
                <label className="field"><span>WHAT WAS IT?</span><input name="description" value={expenseDescription} onChange={(event) => setExpenseDescription(event.target.value)} placeholder="Groceries, chai, Wi-Fi…" maxLength="255" required /></label>
                <label className="field amount-field"><span>AMOUNT (INR)</span><div className="amount-input"><span>₹</span><input name="amount" value={expenseAmount} onChange={(event) => setExpenseAmount(event.target.value)} placeholder="0.00" inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?" required /></div></label>
                <label className="field"><span>SPLIT TYPE</span><select name="splitType" value={splitType} onChange={(event) => setSplitType(event.target.value)}><option value="equal">Equal split</option><option value="exact">Exact amounts</option><option value="percentage">Percentages</option></select></label>
                <label className="field"><span>QUICK TEMPLATE</span><select aria-label="Expense template" value={templateKey} onChange={(event) => { const value = event.target.value; setTemplateKey(value); const selected = templates.find((item) => item.key === value); if (selected && (!expenseDescription || templates.some((item) => item.description === expenseDescription))) setExpenseDescription(selected.description); }}><option value="">No template</option>{templates.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
                <button className="button button-primary expense-submit" type="submit" disabled={expenseBusy}>{expenseBusy ? "Saving…" : editingExpense ? "Save changes" : "Add expense"} {!expenseBusy && <span>↗</span>}</button>
                {splitType !== "equal" && <fieldset className="participant-splits"><legend>{splitType === "exact" ? "Share amount for each member" : "Share percentage for each member"}</legend>{members.map((member) => <label className="participant-share" key={member.id}><span>{member.name}{member.id === user.id ? " (you)" : ""}</span><span className="share-input-wrap"><input aria-label={`${member.name} ${splitType === "exact" ? "share amount in rupees" : "share percentage"}`} inputMode="decimal" value={participantWeights[member.id] ?? (splitType === "exact" ? "0.00" : "0.00")} onChange={(event) => setParticipantWeights((current) => ({ ...current, [member.id]: event.target.value }))} /><small>{splitType === "exact" ? "₹" : "%"}</small></span></label>)}</fieldset>}
                {editingExpense && <button className="text-button cancel-edit" type="button" onClick={clearExpenseForm}>Cancel edit</button>}
              </form>
              <div className="expense-list">{expenses.length === 0 ? <div className="empty-state"><div className="empty-icon">↗</div><b>Nothing on the tab yet.</b><span>Add your first shared expense above.</span></div> : expenses.slice(0, 8).map((expense) => <article className="expense-row" key={expense.id}><div className="expense-icon">{expense.description.slice(0, 1).toUpperCase()}</div><div className="expense-description"><b>{expense.description}</b><small>Paid by {members.find((member) => member.id === expense.paid_by)?.name || "a member"} · {expense.split_type} split</small><small>{expense.splits.map((split) => `${members.find((member) => member.id === split.userId)?.name || "Member"}: ${money(split.sharePaise)}`).join(" · ")}</small></div><time>{new Date(expense.expense_date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</time><strong>{money(expense.amount_paise)}</strong>{(expense.created_by === user.id || activeGroup.role === "admin") && <div className="expense-actions"><button className="text-button" onClick={() => beginEdit(expense)}>Edit</button><button className="text-button danger-action" onClick={() => deleteExpense(expense)}>Remove</button></div>}</article>)}</div>
            </section>

              <aside className="right-column"><section className="panel people-panel"><div className="panel-heading"><div><span className="card-kicker">THE CREW</span><h2>People</h2></div></div><div className="people-list">{members.map((member, i) => <div className="person-row" key={member.id}><span className={`person-avatar person-${i % 5}`}>{member.name.slice(0, 1).toUpperCase()}</span><span className="person-copy"><b>{member.name}{member.id === user.id && <i>you</i>}</b><small>{member.role === "admin" ? "Group admin" : member.email}</small></span><strong className={BigInt(balances.find((row) => row.userId === member.id)?.netPaise || 0) >= 0n ? "text-positive" : "text-negative"}>{money(balances.find((row) => row.userId === member.id)?.netPaise)}</strong></div>)}</div><ProfileSettings token={token} user={user} onSaved={(profile) => setUser({ ...profile, id: String(profile.id) })} onError={(message) => setError(message)} />{activeGroup.role === "admin" && <AddMember token={token} groupId={activeId} onAdded={async () => { setNotice("Member added to the group."); await refresh(); }} onError={(message) => setError(message)} />}</section>
              <section className="panel settle-panel"><div className="panel-heading"><div><span className="card-kicker">KEEP IT SIMPLE</span><h2>Settle up</h2></div><span className="settle-icon">↗</span></div>{payments.length === 0 ? <p className="settled-note">All square. No payments needed right now.</p> : <div className="payment-list">{payments.slice(0, 3).map((payment, i) => <div className="payment-row" key={`${payment.fromUser}-${payment.toUser}-${i}`}><span>{members.find((m) => m.id === payment.fromUser)?.name || "Member"} <span className="arrow">→</span> {members.find((m) => m.id === payment.toUser)?.name || "Member"}</span><b>{money(payment.amountPaise)}</b>{payment.fromUser === user.id && <button className="text-button" disabled={settlementBusy} onClick={() => createSettlement(payment)}>{settlementBusy ? "Sending…" : "Request settle-up"}</button>}</div>)}</div>}{settlements.filter((item) => item.status === "pending" && item.to_user === user.id).map((item) => <div className="confirm-row" key={item.id}><span>Confirm {money(item.amount_paise)} received</span><button className="button button-small" onClick={() => confirmSettlement(item.id)}>Confirm</button></div>)}{settlements.filter((item) => item.status === "pending" && item.from_user === user.id).map((item) => <div className="payment-qr-row" key={`pay-${item.id}`}><div className="confirm-row"><span>{money(item.amount_paise)} requested</span>{paymentIntents[item.id] ? <a className="text-button" href={paymentIntents[item.id]}>Open UPI app ↗</a> : <button className="text-button" onClick={() => loadPaymentIntent(item.id)}>Show payment QR</button>}</div>{paymentIntents[item.id] && <div className="payment-qr"><QRCodeSVG value={paymentIntents[item.id]} size={132} level="M" title="UPI payment QR code" /><small>Scan with your UPI app. Confirm the payment here after it completes.</small></div>}<button className="text-button danger-action" onClick={() => cancelSettlement(item.id)}>Cancel request</button></div>)}</section>
              <section className="panel activity-panel"><div className="panel-heading"><div><span className="card-kicker">LITTLE UPDATES</span><h2>Activity</h2></div></div>{activity.length === 0 ? <p className="settled-note">Group updates will show up here.</p> : activity.slice(0, 5).map((item) => <div className="activity-row" key={item.id}><span className="activity-dot" /><span><b>{item.action.replaceAll(".", " ")}</b><small>{new Date(item.created_at).toLocaleDateString()}</small></span></div>)}</section>
            </aside>
          </div>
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

function ProfileSettings({ token, user, onSaved, onError }) {
  async function submit(event) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    try {
      const data = await request("/api/auth/me", { token, method: "PATCH", body: JSON.stringify({ name: form.get("name"), upiId: form.get("upiId") || null }) });
      onSaved(data.user);
    } catch (reason) { onError(reason.message); }
  }
  return <details className="profile-settings"><summary>Profile and UPI details</summary><form onSubmit={submit}><label><span>DISPLAY NAME</span><input aria-label="Display name" name="name" defaultValue={user.name} maxLength="100" required /></label><label><span>UPI ID</span><input aria-label="UPI ID" name="upiId" defaultValue={user.upi_id || ""} placeholder="yourname@bank" maxLength="100" /></label><button type="submit">Save</button></form><small>Used to prepare payment links when you receive a settle-up.</small></details>;
}

function AuthScreen({ onSubmit, busy, error }) {
  const [mode, setMode] = useState("login");
  function submit(event) { event.preventDefault(); const form = new FormData(event.currentTarget); const payload = { email: form.get("email"), password: form.get("password") }; if (mode === "register") payload.name = form.get("name"); onSubmit(payload, mode); }
  return <main className="auth-page"><section className="auth-story"><a className="brand brand-light" href="#home"><span className="brand-mark">e</span><span>expensesplitter<span className="brand-dot">.</span></span></a><div className="auth-story-copy"><span className="eyebrow">A LITTLE MORE PEACE OF MIND</span><h1>Good together.<br /><em>Clear on money.</em></h1><p>Shared living comes with shared costs. Keep the numbers easy, so the good stuff stays the focus.</p><div className="story-note"><span>“</span><div><b>One less thing to keep track of.</b><small>Made for flatmates, friends and everyone in between.</small></div></div></div><div className="story-foot">SHARED EXPENSES, SETTLED SIMPLY <span>·</span> INDIA</div></section><section className="auth-side"><div className="auth-form-wrap"><div className="eyebrow">YOUR SHARED SPACE AWAITS</div><h2>{mode === "login" ? "Welcome back." : "Let's get started."}</h2><p className="auth-sub">{mode === "login" ? "Sign in to see where things stand." : "Create an account to start splitting."}</p>{error && <div className="banner error-banner" role="alert">{error}</div>}<form onSubmit={submit} className="auth-form">{mode === "register" && <label className="field"><span>YOUR NAME</span><input name="name" autoComplete="name" minLength="1" maxLength="100" required /></label>}<label className="field"><span>EMAIL ADDRESS</span><input name="email" type="email" autoComplete="email" required /></label><label className="field"><span>PASSWORD</span><input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? undefined : "10"} required /></label><button className="button button-primary auth-submit" disabled={busy}>{busy ? "One moment…" : mode === "login" ? "Sign in" : "Create account"}<span>↗</span></button></form><p className="auth-switch">{mode === "login" ? "New around here?" : "Already have an account?"} <button onClick={() => setMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "Create an account" : "Sign in"}</button></p><p className="auth-privacy">Your account stays yours. Shared group details are visible to group members only.</p></div></section></main>;
}

createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);
