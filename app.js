const DB_NAME = "memory_v1";
const STORE = "cards";
let db;

const el = {
  file: document.getElementById("fileInput"),
  importBtn: document.getElementById("importBtn"),
  msg: document.getElementById("msg"),
  q: document.getElementById("q"),
  searchBtn: document.getElementById("searchBtn"),
  resetBtn: document.getElementById("resetBtn"),
  lists: {
    event: document.getElementById("eventList"),
    rule: document.getElementById("ruleList"),
    preference: document.getElementById("preferenceList"),
    project: document.getElementById("projectList"),
  },
};

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains(STORE)) {
        d.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function pickArray(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.messages)) return payload.messages;
  if (Array.isArray(payload.data)) return payload.data;
  if (Array.isArray(payload.items)) return payload.items;
  return [];
}

function inferType(text) {
  const t = (text || "").toLowerCase();
  if (/规则|必须|禁止|rule/.test(t)) return "rule";
  if (/喜欢|偏好|不吃|preference/.test(t)) return "preference";
  if (/项目|进度|里程碑|project/.test(t)) return "project";
  return "event";
}

function normalize(item) {
  const content = String(item?.content ?? item?.text ?? item?.message ?? "").trim();
  if (!content) return null;
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    type: ["event", "rule", "preference", "project"].includes(item.type)
      ? item.type
      : inferType(content),
    content,
    entities: Array.isArray(item.entities) ? item.entities : [],
    createdAt: Date.now(),
  };
}

function saveAll(cards) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const st = tx.objectStore(STORE);
    cards.forEach(c => st.put(c));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function getAll() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const st = tx.objectStore(STORE);
    const req = st.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function render(cards) {
  Object.values(el.lists).forEach(ul => ul.innerHTML = "");
  cards.forEach(c => {
    const li = document.createElement("li");
    li.className = "item";
    li.textContent = c.content;
    el.lists[c.type].appendChild(li);
  });
}

async function refresh(keyword = "") {
  const all = await getAll();
  const q = keyword.trim().toLowerCase();
  const filtered = q
    ? all.filter(c => (c.content + " " + (c.entities || []).join(" ")).toLowerCase().includes(q))
    : all;
  render(filtered);
}

el.importBtn.addEventListener("click", async () => {
  try {
    const f = el.file.files[0];
    if (!f) {
      el.msg.textContent = "请先选一个 JSON 文件";
      return;
    }
    const text = await f.text();
    const payload = JSON.parse(text);
    const arr = pickArray(payload);
    const cards = arr.map(normalize).filter(Boolean);
    await saveAll(cards);
    el.msg.textContent = `导入成功：${cards.length} 条`;
    await refresh(el.q.value);
  } catch (e) {
    el.msg.textContent = "导入失败：" + e.message;
  }
});

el.searchBtn.addEventListener("click", () => refresh(el.q.value));
el.resetBtn.addEventListener("click", () => {
  el.q.value = "";
  refresh("");
});

(async function init() {
  db = await openDB();
  refresh("");
})();