const db = window.supabase.createClient(
  "https://olhhrmwgocjjrusvchmt.supabase.co",
  "sb_publishable_qd-LyzYLH6UOXmJjjhyzcg_-8JVq1rL"
);

const STATUSES = ["Applied", "Interview", "Offer", "Rejected"];
const $ = (id) => document.getElementById(id);
const table = () => db.from("applications");
const showMessage = (text) => ($("message").textContent = text);
let jobs = [];
let editingId = null;

/* ---------- Login ---------- */
const credentials = () => ({
  email: $("email").value,
  password: $("password").value,
});

$("auth-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { error } = await db.auth.signInWithPassword(credentials());
  showMessage(error ? error.message : "");
});

$("signup").addEventListener("click", async () => {
  if (!$("auth-form").reportValidity()) return;
  const username = $("username").value.trim();
  if (!username) return showMessage("Please enter your name.");
  const { error } = await db.auth.signUp({
    ...credentials(),
    options: { data: { username } },
  });
  showMessage(error ? error.message : "Account created.");
});

$("rename").addEventListener("click", async () => {
  const username = prompt("Enter your name")?.trim().slice(0, 30);
  if (!username) return;
  const { error } = await db.auth.updateUser({ data: { username } });
  showMessage(error ? error.message : "Name updated.");
});

$("logout").addEventListener("click", () => db.auth.signOut());

db.auth.onAuthStateChange((event, session) => {
  $("auth-form").hidden = !!session;
  $("app").hidden = !session;
  $("user-name").textContent = session
  ? `Hi, ${session.user.user_metadata.username || session.user.email}`
  : "";
  if (session) return setTimeout(loadJobs, 0);
  jobs = [];
  render();
  $("job-form").reset();
});

/* ---------- Display ---------- */
function el(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

function button(label, onClick, className) {
  const b = el("button", label, className);
  b.addEventListener("click", onClick);
  return b;
}

function jobItem(job) {
  const info = el("div");
  info.append(
    el("strong", job.role),
    el("span", job.status, `badge ${job.status}`),
    el("small", `${job.company} · ${job.applied_on}`)
  );

  const actions = el("div", "", "actions");
  actions.append(
    button("Edit", () => editJob(job), "secondary"),
    button("Delete", () => deleteJob(job.id), "danger")
  );

  const li = el("li");
  li.append(info, actions);
  return li;
}

function render() {
  const filter = $("filter").value;
  const shown = jobs.filter((j) => filter === "All" || j.status === filter);
  $("list").replaceChildren(...shown.map(jobItem));

  $("counts").replaceChildren(
    ...STATUSES.map((s) => {
      const tile = el("div", "", "stat");
      const count = jobs.filter((j) => j.status === s).length;
      tile.append(el("strong", count), el("span", s));
      return tile;
    })
  );
}

/* ---------- Database ---------- */
async function loadJobs() {
  const { data, error } = await table()
    .select("*")
    .order("applied_on", { ascending: false });
  if (error) return showMessage(error.message);
  jobs = data;
  render();
}

function editJob(job) {
  editingId = job.id;
  for (const field of ["company", "role", "status", "applied_on"]) {
    $(field).value = job[field];
  }
  $("job-form").scrollIntoView({ behavior: "smooth" });
}

async function deleteJob(id) {
  if (!confirm("Delete this application?")) return;
  const { error } = await table().delete().eq("id", id);
  if (error) return showMessage(error.message);
  $("job-form").reset();
  loadJobs();
}

$("job-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const job = {
    company: $("company").value.trim(),
    role: $("role").value.trim(),
    status: $("status").value,
    applied_on: $("applied_on").value,
  };
  const { error } = editingId
    ? await table().update(job).eq("id", editingId)
    : await table().insert(job);
  if (error) return showMessage(error.message);
  showMessage("Saved.");
  $("job-form").reset();
  loadJobs();
});

$("job-form").addEventListener("reset", () => (editingId = null));
$("filter").addEventListener("change", render);