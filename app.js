
const config = window.LIBRARY_CONFIG || {};

const hasConfig =
  config.supabaseUrl &&
  config.supabaseAnonKey &&
  !config.supabaseUrl.startsWith("YOUR_") &&
  !config.supabaseAnonKey.startsWith("YOUR_");

const supabaseClient = hasConfig
  ? window.supabase.createClient(
      config.supabaseUrl,
      config.supabaseAnonKey
    )
  : null;

let resources = [];
let activeCategory = "all";

const $ = (id) => document.getElementById(id);

function showMessage(message, isError = false) {
  const box = $("formMessage");
  if (!box) return;

  box.textContent = message;
  box.style.color = isError ? "#c0392b" : "#16794b";
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function categoryName(category) {
  const names = {
    stl: "نموذج ثلاثي الأبعاد",
    books: "كتاب",
    research: "بحث علمي",
    design: "تصميم ميكانيكي",
    manufacturing: "تصنيع"
  };

  return names[category] || "ملف هندسي";
}

async function loadResources() {
  const grid = $("resourceGrid");
  if (!grid) return;

  if (!supabaseClient) {
    grid.innerHTML = `
      <div class="loading-message">
        المكتبة بانتظار ربط قاعدة البيانات Supabase.
      </div>
    `;
    return;
  }

  grid.innerHTML = `
    <div class="loading-message">جاري تحميل الملفات...</div>
  `;

  const { data, error } = await supabaseClient
    .from("resources")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    grid.innerHTML = `
      <div class="loading-message">
        تعذر تحميل الملفات. تحقق من إعدادات قاعدة البيانات.
      </div>
    `;
    return;
  }

  resources = data || [];
  renderResources();
}

function renderResources() {
  const grid = $("resourceGrid");
  if (!grid) return;

  const search = ($("searchInput")?.value || "").toLowerCase();

  const filtered = resources.filter((item) => {
    const matchesCategory =
      activeCategory === "all" ||
      item.category === activeCategory;

    const matchesSearch =
      (item.title || "").toLowerCase().includes(search) ||
      (item.author || "").toLowerCase().includes(search) ||
      (item.description || "").toLowerCase().includes(search);

    return matchesCategory && matchesSearch;
  });

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="loading-message">
        لا توجد ملفات مطابقة حالياً.
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map((item) => `
    <article class="resource-card"
      style="background:white;border:1px solid #e2ebe5;border-radius:14px;padding:20px;box-shadow:0 5px 20px rgba(20,70,43,.05)">

      <div style="font-size:30px;margin-bottom:10px">
        ${item.category === "stl" ? "🧊" : "📄"}
      </div>

      <span style="color:#16794b;font-size:12px;font-weight:bold">
        ${escapeHTML(categoryName(item.category))}
      </span>

      <h3 style="margin:8px 0">
        ${escapeHTML(item.title)}
      </h3>

      <p style="color:#718078;font-size:13px">
        ${escapeHTML(item.description || "لا يوجد وصف")}
      </p>

      <p style="color:#718078;font-size:12px;margin:8px 0">
        ${escapeHTML(item.author || "")}
      </p>

      <button class="primary-button"
        style="width:100%;margin-top:12px"
        data-open="${escapeHTML(item.id)}">
        ${item.category === "stl" ? "عرض المجسم" : "عرض وتحميل"}
      </button>

    </article>
  `).join("");

  grid.querySelectorAll("[data-open]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = resources.find(
        (resource) => String(resource.id) === button.dataset.open
      );

      if (item) openResource(item);
    });
  });
}

async function openResource(item) {
  if (!supabaseClient) return;

  const { data, error } = await supabaseClient
    .storage
    .from("library-files")
    .createSignedUrl(item.file_path, 3600);

  if (error || !data?.signedUrl) {
    alert("تعذر فتح الملف.");
    console.error(error);
    return;
  }

  const url = data.signedUrl;

  if (item.category === "stl") {
    $("viewerTitle").textContent = item.title;
    $("viewerDownload").href = url;
    $("viewerDownload").download = item.title + ".stl";
    $("viewerModal").classList.add("show");

    if (window.showSTL) {
      window.showSTL(url);
    } else {
      alert("عارض STL لم يجهز بعد. أعد تحميل الصفحة.");
    }
  } else {
    window.open(url, "_blank", "noopener");
  }
}

function setupCategories() {
  document.querySelectorAll(".filter-button").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".filter-button")
        .forEach((item) => item.classList.remove("active"));

      button.classList.add("active");
      activeCategory = button.dataset.category;

      renderResources();
    });
  });
}

function setupModals() {
  $("adminOpen")?.addEventListener("click", () => {
    if ($("loginForm")) $("loginForm").hidden = true;
    if ($("adminPanel")) $("adminPanel").hidden = false;

    $("adminModal").classList.add("show");
  });

  $("adminClose")?.addEventListener("click", () => {
    $("adminModal").classList.remove("show");
  });

  $("viewerClose")?.addEventListener("click", () => {
    $("viewerModal").classList.remove("show");
  });

  ["adminModal", "viewerModal"].forEach((id) => {
    $(id)?.addEventListener("click", (event) => {
      if (event.target === $(id)) {
        $(id).classList.remove("show");
      }
    });
  });
}

async function uploadResource(event) {
  event.preventDefault();

  if (!supabaseClient) {
    showMessage("قاعدة البيانات غير مربوطة.", true);
    return;
  }

  const title = $("docTitle").value.trim();
  const author = $("docAuthor").value.trim();
  const category = $("docCategory").value;
  const description = $("docDescription").value.trim();
  const file = $("docFile").files[0];

  if (!title) {
    showMessage("اكتب اسم الملف أولاً.", true);
    return;
  }

  if (!file) {
    showMessage("اختر ملفاً أولاً.", true);
    return;
  }

  const extension = file.name.split(".").pop().toLowerCase();

  if (
    (category === "stl" && extension !== "stl") ||
    (category !== "stl" && extension !== "pdf")
  ) {
    showMessage("نوع الملف لا يتوافق مع التصنيف المختار.", true);
    return;
  }

  if (file.size > 50 * 1024 * 1024) {
    showMessage("حجم الملف يجب ألا يتجاوز 50 ميغابايت.", true);
    return;
  }

  const button = $("uploadForm").querySelector("button[type=submit]");
  button.disabled = true;
  showMessage("جاري رفع الملف...");

  let filePath = null;

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    filePath = `${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabaseClient
      .storage
      .from("library-files")
      .upload(filePath, file);

    if (uploadError) throw uploadError;

    const { error: insertError } = await supabaseClient
      .from("resources")
      .insert({
        title,
        author,
        category,
        description,
        file_path: filePath
      });

    if (insertError) throw insertError;

    $("uploadForm").reset();
    showMessage("تم رفع الملف وإضافته إلى المكتبة بنجاح.");

    await loadResources();

  } catch (error) {
    console.error(error);

    if (filePath) {
      await supabaseClient.storage
        .from("library-files")
        .remove([filePath]);
    }

    showMessage("تعذر رفع الملف: " + error.message, true);

  } finally {
    button.disabled = false;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  setupCategories();
  setupModals();

  // إظهار نموذج رفع الملفات دون تسجيل دخول
  if ($("loginForm")) $("loginForm").hidden = true;
  if ($("adminPanel")) $("adminPanel").hidden = false;

  $("adminOpen")?.addEventListener("click", () => {
    const button = $("adminOpen");
    if (button) button.textContent = "إضافة ملف";
  });

  $("searchInput")?.addEventListener("input", renderResources);

  $("uploadForm")?.addEventListener("submit", uploadResource);

  loadResources();
});
